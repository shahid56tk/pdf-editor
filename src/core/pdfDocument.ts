import * as pdfjsLib from 'pdfjs-dist'
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import type { PageInfo } from '@/store/documentStore'

// Set up the worker
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString()

export interface LoadDocumentResult {
  document: PDFDocumentProxy
  pages: PageInfo[]
}

/**
 * Load a PDF document from an ArrayBuffer.
 * Throws if password is required (caller should retry with password).
 */
export async function loadPdfDocument(
  data: ArrayBuffer,
  password?: string
): Promise<LoadDocumentResult> {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(data),
    password: password,
    enableXfa: false,
    isEvalSupported: false,
  })

  const document = await loadingTask.promise

  // Load page metadata (unrotated dimensions + page rotation)
  const pages: PageInfo[] = []
  for (let i = 1; i <= document.numPages; i++) {
    const page = await document.getPage(i)
    const viewport = page.getViewport({ scale: 1.0, rotation: 0 })
    pages.push({
      pageNumber: i,
      width: viewport.width,
      height: viewport.height,
      rotation: (page.rotate || 0) as number,
    })
    page.cleanup()
  }

  return { document, pages }
}

/**
 * Render a PDF page to a canvas element.
 */
export async function renderPage(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  scale: number,
  rotation?: number
): Promise<void> {
  const dpr = window.devicePixelRatio || 1
  const viewport = page.getViewport({ scale: scale * dpr, rotation })

  canvas.width = viewport.width
  canvas.height = viewport.height
  canvas.style.width = `${viewport.width / dpr}px`
  canvas.style.height = `${viewport.height / dpr}px`

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not get 2D canvas context')

  const renderContext = {
    canvasContext: ctx,
    viewport,
  }

  await page.render(renderContext).promise
}

/**
 * Render a page to a small thumbnail canvas.
 */
export async function renderThumbnail(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  maxSize = 150,
  rotation?: number
): Promise<void> {
  const viewport = page.getViewport({ scale: 1.0, rotation })
  const scale = maxSize / Math.max(viewport.width, viewport.height)
  await renderPage(page, canvas, scale, rotation)
}

export interface PdfTextRun {
  str: string
  left: number
  top: number
  width: number
  height: number
  fontSize: number
  fontFamily: string
}

function mapPdfFontFamily(pdfFontFamily?: string): string {
  const lower = (pdfFontFamily ?? '').toLowerCase()
  if (lower.includes('mono') || lower.includes('courier')) return 'Courier New, monospace'
  if (lower.includes('serif') && !lower.includes('sans')) return 'Times New Roman, serif'
  return 'Inter, Helvetica, sans-serif'
}

/**
 * Extract positioned text runs in unscaled (scale=1.0) display coordinates
 * matching the Fabric AnnotationCanvas scene coordinate space.
 * Adjacent text items on the same baseline are merged into logical phrases.
 */
export async function extractPageTextRuns(
  page: PDFPageProxy,
  rotation?: number
): Promise<PdfTextRun[]> {
  const viewport = page.getViewport({ scale: 1.0, rotation })
  const content = await page.getTextContent()
  const raw: PdfTextRun[] = []

  for (const item of content.items) {
    if (!('str' in item) || !item.str.trim()) continue
    const tx = pdfjsLib.Util.transform(viewport.transform, item.transform as number[])
    const fontSize = Math.max(6, Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || item.height || 12)
    const style = content.styles[item.fontName]
    const ascent = style?.ascent && style.ascent > 0 ? style.ascent : 0.85
    const descent = style?.descent && style.descent < 0 ? style.descent : -0.2
    const left = tx[4]
    const baselineY = tx[5]
    const top = baselineY - fontSize * ascent
    const height = Math.max(item.height || fontSize, fontSize * (ascent - descent))
    const width = Math.max(item.width, fontSize * 0.4)

    raw.push({
      str: item.str,
      left,
      top,
      width,
      height,
      fontSize: Math.round(fontSize * 10) / 10,
      fontFamily: mapPdfFontFamily(style?.fontFamily),
    })
  }

  // Merge adjacent runs on the same horizontal line into editable lines/phrases
  const merged: PdfTextRun[] = []
  for (const run of raw) {
    const prev = merged[merged.length - 1]
    if (
      prev &&
      Math.abs(prev.top - run.top) <= Math.max(prev.fontSize, run.fontSize) * 0.45 &&
      Math.abs(prev.fontSize - run.fontSize) <= 2 &&
      run.left >= prev.left &&
      run.left - (prev.left + prev.width) <= Math.max(prev.fontSize, run.fontSize) * 1.2
    ) {
      const gap = run.left - (prev.left + prev.width)
      const needsSpace = gap > prev.fontSize * 0.18 && !prev.str.endsWith(' ') && !run.str.startsWith(' ')
      prev.str += (needsSpace ? ' ' : '') + run.str
      const right = Math.max(prev.left + prev.width, run.left + run.width)
      const bottom = Math.max(prev.top + prev.height, run.top + run.height)
      prev.top = Math.min(prev.top, run.top)
      prev.width = right - prev.left
      prev.height = bottom - prev.top
    } else {
      merged.push({ ...run })
    }
  }

  return merged
}

/**
 * Extract text content from a PDF page with positions.
 */
export async function getPageTextContent(page: PDFPageProxy) {
  return page.getTextContent()
}
