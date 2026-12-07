import { PDFDocument, StandardFonts, rgb, degrees, type PDFFont, type PDFPage } from 'pdf-lib'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { SerializedAnnotation } from '@/store/annotationStore'
import type { PageInfo } from '@/store/documentStore'
import { screenToPdf, screenRectToPdf, type PageTransform } from '@/utils/coordinates'

interface RGBColor {
  r: number
  g: number
  b: number
  a: number
}

function parseCssColor(colorStr: unknown, fallback = '#000000'): RGBColor {
  if (typeof colorStr !== 'string' || !colorStr || colorStr === 'transparent') {
    if (colorStr === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
    colorStr = fallback
  }
  const s = (colorStr as string).trim()
  if (s.startsWith('#')) {
    let hex = s.slice(1)
    if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('')
    const r = parseInt(hex.slice(0, 2), 16) || 0
    const g = parseInt(hex.slice(2, 4), 16) || 0
    const b = parseInt(hex.slice(4, 6), 16) || 0
    return { r: r / 255, g: g / 255, b: b / 255, a: 1 }
  }
  const rgbaMatch = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i)
  if (rgbaMatch) {
    return {
      r: Math.min(255, Number(rgbaMatch[1])) / 255,
      g: Math.min(255, Number(rgbaMatch[2])) / 255,
      b: Math.min(255, Number(rgbaMatch[3])) / 255,
      a: rgbaMatch[4] !== undefined ? Number(rgbaMatch[4]) : 1,
    }
  }
  return parseCssColor(fallback, '#000000')
}

function rotatePoint(dx: number, dy: number, angleDeg: number): { x: number; y: number } {
  if (!angleDeg) return { x: dx, y: dy }
  const rad = (angleDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return {
    x: dx * cos - dy * sin,
    y: dx * sin + dy * cos,
  }
}

async function pickStandardFont(
  pdfDoc: PDFDocument,
  cache: Map<string, PDFFont>,
  fontFamily?: string,
  fontWeight?: string,
  fontStyle?: string
): Promise<PDFFont> {
  const family = (fontFamily ?? '').toLowerCase()
  const bold = fontWeight === 'bold' || fontWeight === '700'
  const italic = fontStyle === 'italic' || fontStyle === 'oblique'

  let key: StandardFonts
  if (family.includes('courier') || family.includes('mono')) {
    if (bold && italic) key = StandardFonts.CourierBoldOblique
    else if (bold) key = StandardFonts.CourierBold
    else if (italic) key = StandardFonts.CourierOblique
    else key = StandardFonts.Courier
  } else if (family.includes('times') || family.includes('georgia') || family.includes('serif')) {
    if (bold && italic) key = StandardFonts.TimesRomanBoldItalic
    else if (bold) key = StandardFonts.TimesRomanBold
    else if (italic) key = StandardFonts.TimesRomanItalic
    else key = StandardFonts.TimesRoman
  } else {
    if (bold && italic) key = StandardFonts.HelveticaBoldOblique
    else if (bold) key = StandardFonts.HelveticaBold
    else if (italic) key = StandardFonts.HelveticaOblique
    else key = StandardFonts.Helvetica
  }

  let font = cache.get(key)
  if (!font) {
    font = await pdfDoc.embedFont(key)
    cache.set(key, font)
  }
  return font
}

function dataUrlToUint8Array(dataUrl: string): { bytes: Uint8Array; isPng: boolean; isJpg: boolean } {
  const [header, base64] = dataUrl.split(',')
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  const mime = header.toLowerCase()
  return {
    bytes,
    isPng: mime.includes('image/png'),
    isJpg: mime.includes('image/jpeg') || mime.includes('image/jpg'),
  }
}

async function rasterizeImageToPng(src: string): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth || img.width
      canvas.height = img.naturalHeight || img.height
      const ctx = canvas.getContext('2d')
      if (!ctx) return reject(new Error('No 2d context'))
      ctx.drawImage(img, 0, 0)
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error('Failed to encode PNG'))
        blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)))
      }, 'image/png')
    }
    img.onerror = () => reject(new Error('Failed to load image for export'))
    img.src = src
  })
}

/**
 * Permanently burns redaction boxes into a 2.5x rasterized page image and replaces
 * the underlying PDF page content stream so redacted content cannot be recovered.
 */
async function redactPageViaRasterization(
  pdfDocument: PDFDocumentProxy,
  pdfDoc: PDFDocument,
  pageIndex: number,
  pageInfo: PageInfo,
  redacts: SerializedAnnotation[]
): Promise<PDFPage> {
  const pdfJsPage = await pdfDocument.getPage(pageInfo.pageNumber)
  const renderScale = 2.5
  const viewport = pdfJsPage.getViewport({ scale: renderScale, rotation: pageInfo.rotation })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(viewport.height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not create offscreen redaction canvas')

  await pdfJsPage.render({ canvasContext: ctx, viewport }).promise
  pdfJsPage.cleanup()

  // Paint solid black rectangles into pixel buffer
  ctx.fillStyle = '#000000'
  for (const r of redacts) {
    const j = r.fabricJSON
    const left = Number(j.left ?? 0) * renderScale
    const top = Number(j.top ?? 0) * renderScale
    const width = Number(j.width ?? 0) * Number(j.scaleX ?? 1) * renderScale
    const height = Number(j.height ?? 0) * Number(j.scaleY ?? 1) * renderScale
    const angle = Number(j.angle ?? 0)
    ctx.save()
    ctx.translate(left, top)
    if (angle) ctx.rotate((angle * Math.PI) / 180)
    ctx.fillRect(0, 0, width, height)
    ctx.restore()
  }

  const pngBlob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Redaction PNG failed'))), 'image/png')
  )
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer())
  const embedded = await pdfDoc.embedPng(pngBytes)

  // Replace the PDF page with a fresh page containing only the rasterized image
  const dispW = pageInfo.rotation % 180 === 0 ? pageInfo.width : pageInfo.height
  const dispH = pageInfo.rotation % 180 === 0 ? pageInfo.height : pageInfo.width
  pdfDoc.removePage(pageIndex)
  const freshPage = pdfDoc.insertPage(pageIndex, [dispW, dispH])
  freshPage.drawImage(embedded, { x: 0, y: 0, width: dispW, height: dispH })
  return freshPage
}

function drawSvgCommandsToPdf(
  page: PDFPage,
  commands: unknown[],
  transform: PageTransform,
  left: number,
  top: number,
  width: number,
  height: number,
  scaleX: number,
  scaleY: number,
  angle: number,
  pathOffset: { x?: number; y?: number },
  strokeWidth: number,
  strokeColor: RGBColor,
  opacity: number
) {
  const ox = Number(pathOffset?.x ?? 0)
  const oy = Number(pathOffset?.y ?? 0)
  const cx = left + ((width + strokeWidth) * scaleX) / 2
  const cy = top + ((height + strokeWidth) * scaleY) / 2

  const toPdfPt = (px: number, py: number) => {
    const r = rotatePoint((px - ox) * scaleX, (py - oy) * scaleY, angle)
    return screenToPdf({ x: cx + r.x, y: cy + r.y }, transform)
  }

  let currX = 0
  let currY = 0
  const thickness = Math.max(0.5, strokeWidth * ((scaleX + scaleY) / 2))
  const lineColor = rgb(strokeColor.r, strokeColor.g, strokeColor.b)
  const lineOpacity = Math.max(0, Math.min(1, opacity * strokeColor.a))

  for (const rawCmd of commands) {
    if (!Array.isArray(rawCmd) || rawCmd.length === 0) continue
    const op = String(rawCmd[0]).toUpperCase()
    if (op === 'M' && rawCmd.length >= 3) {
      currX = Number(rawCmd[1])
      currY = Number(rawCmd[2])
    } else if (op === 'L' && rawCmd.length >= 3) {
      const nx = Number(rawCmd[1])
      const ny = Number(rawCmd[2])
      const start = toPdfPt(currX, currY)
      const end = toPdfPt(nx, ny)
      page.drawLine({ start, end, thickness, color: lineColor, opacity: lineOpacity })
      currX = nx
      currY = ny
    } else if (op === 'Q' && rawCmd.length >= 5) {
      // Quadratic Bezier subdivided into smooth segments
      const cpx = Number(rawCmd[1])
      const cpy = Number(rawCmd[2])
      const nx = Number(rawCmd[3])
      const ny = Number(rawCmd[4])
      const steps = 6
      let prevPt = toPdfPt(currX, currY)
      for (let i = 1; i <= steps; i++) {
        const t = i / steps
        const mt = 1 - t
        const sx = mt * mt * currX + 2 * mt * t * cpx + t * t * nx
        const sy = mt * mt * currY + 2 * mt * t * cpy + t * t * ny
        const nextPt = toPdfPt(sx, sy)
        page.drawLine({ start: prevPt, end: nextPt, thickness, color: lineColor, opacity: lineOpacity })
        prevPt = nextPt
      }
      currX = nx
      currY = ny
    } else if (op === 'C' && rawCmd.length >= 7) {
      const cp1x = Number(rawCmd[1])
      const cp1y = Number(rawCmd[2])
      const cp2x = Number(rawCmd[3])
      const cp2y = Number(rawCmd[4])
      const nx = Number(rawCmd[5])
      const ny = Number(rawCmd[6])
      const steps = 8
      let prevPt = toPdfPt(currX, currY)
      for (let i = 1; i <= steps; i++) {
        const t = i / steps
        const mt = 1 - t
        const sx =
          mt * mt * mt * currX +
          3 * mt * mt * t * cp1x +
          3 * mt * t * t * cp2x +
          t * t * t * nx
        const sy =
          mt * mt * mt * currY +
          3 * mt * mt * t * cp1y +
          3 * mt * t * t * cp2y +
          t * t * t * ny
        const nextPt = toPdfPt(sx, sy)
        page.drawLine({ start: prevPt, end: nextPt, thickness, color: lineColor, opacity: lineOpacity })
        prevPt = nextPt
      }
      currX = nx
      currY = ny
    }
  }
}

/**
 * Export the current PDF document with all annotations, text edits, shapes, stamps,
 * images, and permanent rasterized redactions flattened into a downloadable PDF Uint8Array.
 */
export async function exportAnnotatedPdf(
  pdfDocument: PDFDocumentProxy,
  pages: PageInfo[],
  annotationsByPage: Map<number, SerializedAnnotation[]>
): Promise<Uint8Array> {
  const originalBytes = await pdfDocument.getData()
  const pdfDoc = await PDFDocument.load(originalBytes, { ignoreEncryption: true })
  const fontCache = new Map<string, PDFFont>()

  for (let idx = 0; idx < pages.length; idx++) {
    const pageInfo = pages[idx]
    const list = annotationsByPage.get(pageInfo.pageNumber) ?? []
    if (list.length === 0) continue

    const redacts = list.filter((a) => a.type === 'redact' || a.fabricJSON.customType === 'redact')
    const others = list.filter((a) => a.type !== 'redact' && a.fabricJSON.customType !== 'redact')

    let page: PDFPage
    let effectiveTransform: PageTransform

    if (redacts.length > 0) {
      page = await redactPageViaRasterization(pdfDocument, pdfDoc, idx, pageInfo, redacts)
      // Fresh page is already oriented in display coordinates (rotation = 0)
      const dispW = pageInfo.rotation % 180 === 0 ? pageInfo.width : pageInfo.height
      const dispH = pageInfo.rotation % 180 === 0 ? pageInfo.height : pageInfo.width
      effectiveTransform = {
        pdfWidth: dispW,
        pdfHeight: dispH,
        rotation: 0,
        scale: 1,
        dpr: 1,
      }
    } else {
      page = pdfDoc.getPage(idx)
      effectiveTransform = {
        pdfWidth: pageInfo.width,
        pdfHeight: pageInfo.height,
        rotation: pageInfo.rotation,
        scale: 1,
        dpr: 1,
      }
    }

    // Draw cover rects before everything else so text edits sit cleanly on top
    const ordered = [
      ...others.filter((a) => a.type === 'text-cover' || a.fabricJSON.customType === 'text-cover'),
      ...others.filter((a) => a.type !== 'text-cover' && a.fabricJSON.customType !== 'text-cover'),
    ]

    for (const annot of ordered) {
      const j = annot.fabricJSON
      const cType = String(j.customType || annot.type || j.type || '').toLowerCase()
      const left = Number(j.left ?? 0)
      const top = Number(j.top ?? 0)
      const width = Number(j.width ?? 0)
      const height = Number(j.height ?? 0)
      const scaleX = Number(j.scaleX ?? 1)
      const scaleY = Number(j.scaleY ?? 1)
      const angle = Number(j.angle ?? 0)
      const opacity = Number(j.opacity ?? 1)

      if (cType === 'text-cover' || cType === 'whiteout' || cType === 'highlight' || cType === 'rect') {
        const w = width * scaleX
        const h = height * scaleY
        const rect = screenRectToPdf({ x: left, y: top, width: w, height: h }, effectiveTransform)
        const fill = parseCssColor(j.fill, 'transparent')
        const stroke = parseCssColor(j.stroke, 'transparent')
        const strokeWidth = Number(j.strokeWidth ?? 0)

        page.drawRectangle({
          x: rect.left,
          y: rect.bottom,
          width: rect.right - rect.left,
          height: rect.top - rect.bottom,
          color: fill.a > 0 ? rgb(fill.r, fill.g, fill.b) : undefined,
          opacity: fill.a > 0 ? Math.max(0, Math.min(1, opacity * fill.a)) : undefined,
          borderColor: strokeWidth > 0 && stroke.a > 0 ? rgb(stroke.r, stroke.g, stroke.b) : undefined,
          borderWidth: strokeWidth > 0 ? strokeWidth : undefined,
          borderOpacity: strokeWidth > 0 ? Math.max(0, Math.min(1, opacity * stroke.a)) : undefined,
          rotate: angle ? degrees(-angle) : undefined,
        })
      } else if (cType === 'ellipse') {
        const rx = Number(j.rx ?? width / 2) * scaleX
        const ry = Number(j.ry ?? height / 2) * scaleY
        const center = screenToPdf({ x: left + rx, y: top + ry }, effectiveTransform)
        const fill = parseCssColor(j.fill, 'transparent')
        const stroke = parseCssColor(j.stroke, '#1e40af')
        const strokeWidth = Number(j.strokeWidth ?? 2)

        page.drawEllipse({
          x: center.x,
          y: center.y,
          xScale: rx,
          yScale: ry,
          color: fill.a > 0 ? rgb(fill.r, fill.g, fill.b) : undefined,
          opacity: fill.a > 0 ? Math.max(0, Math.min(1, opacity * fill.a)) : undefined,
          borderColor: strokeWidth > 0 ? rgb(stroke.r, stroke.g, stroke.b) : undefined,
          borderWidth: strokeWidth > 0 ? strokeWidth : undefined,
          borderOpacity: strokeWidth > 0 ? Math.max(0, Math.min(1, opacity * stroke.a)) : undefined,
          rotate: angle ? degrees(-angle) : undefined,
        })
      } else if (cType === 'line' || cType === 'underline' || cType === 'strikeout') {
        const strokeWidth = Number(j.strokeWidth ?? 2)
        const cx = left + ((width + strokeWidth) * scaleX) / 2
        const cy = top + ((height + strokeWidth) * scaleY) / 2
        const x1 = Number(j.x1 ?? -width / 2) * scaleX
        const y1 = Number(j.y1 ?? -height / 2) * scaleY
        const x2 = Number(j.x2 ?? width / 2) * scaleX
        const y2 = Number(j.y2 ?? height / 2) * scaleY
        const r1 = rotatePoint(x1, y1, angle)
        const r2 = rotatePoint(x2, y2, angle)
        const start = screenToPdf({ x: cx + r1.x, y: cy + r1.y }, effectiveTransform)
        const end = screenToPdf({ x: cx + r2.x, y: cy + r2.y }, effectiveTransform)
        const stroke = parseCssColor(j.stroke ?? j.fill, '#1e40af')

        page.drawLine({
          start,
          end,
          thickness: Math.max(0.5, strokeWidth * ((scaleX + scaleY) / 2)),
          color: rgb(stroke.r, stroke.g, stroke.b),
          opacity: Math.max(0, Math.min(1, opacity * stroke.a)),
        })
      } else if (cType === 'arrow' || cType === 'path') {
        const commands = (j.path as unknown[]) ?? []
        const strokeWidth = Number(j.strokeWidth ?? 2)
        const stroke = parseCssColor(j.stroke, '#1e40af')
        const pathOffset = (j.pathOffset as { x?: number; y?: number }) ?? { x: 0, y: 0 }
        drawSvgCommandsToPdf(
          page,
          commands,
          effectiveTransform,
          left,
          top,
          width,
          height,
          scaleX,
          scaleY,
          angle,
          pathOffset,
          strokeWidth,
          stroke,
          opacity
        )
      } else if (cType === 'i-text' || cType === 'textbox' || cType === 'text') {
        const text = String(j.text ?? '')
        if (!text) continue
        const fontSize = Number(j.fontSize ?? 20) * scaleY
        const font = await pickStandardFont(
          pdfDoc,
          fontCache,
          j.fontFamily as string | undefined,
          j.fontWeight as string | undefined,
          j.fontStyle as string | undefined
        )
        const fill = parseCssColor(j.fill, '#000000')
        const lines = text.split('\n')
        const lineHeightFactor = Number(j.lineHeight ?? 1.16)
        const lineStep = fontSize * lineHeightFactor

        lines.forEach((line, lineIdx) => {
          // Position baseline roughly at top + 0.85 * fontSize
          const baselineOffset = fontSize * 0.85 + lineIdx * lineStep
          const rotatedOffset = rotatePoint(0, baselineOffset, angle)
          const pt = screenToPdf({ x: left + rotatedOffset.x, y: top + rotatedOffset.y }, effectiveTransform)
          page.drawText(line, {
            x: pt.x,
            y: pt.y,
            size: fontSize,
            font,
            color: rgb(fill.r, fill.g, fill.b),
            opacity: Math.max(0, Math.min(1, opacity * fill.a)),
            rotate: angle ? degrees(-angle) : undefined,
          })
          if (j.underline && line.length > 0) {
            const lineWidth = font.widthOfTextAtSize(line, fontSize)
            const uOffset = rotatePoint(0, baselineOffset + fontSize * 0.14, angle)
            const uEndOffset = rotatePoint(lineWidth, baselineOffset + fontSize * 0.14, angle)
            page.drawLine({
              start: screenToPdf({ x: left + uOffset.x, y: top + uOffset.y }, effectiveTransform),
              end: screenToPdf({ x: left + uEndOffset.x, y: top + uEndOffset.y }, effectiveTransform),
              thickness: Math.max(0.8, fontSize * 0.06),
              color: rgb(fill.r, fill.g, fill.b),
              opacity: Math.max(0, Math.min(1, opacity * fill.a)),
            })
          }
        })
      } else if (cType === 'stamp' || cType === 'group') {
        const stampText = String(j.stampText ?? 'STAMP')
        const stampColor = parseCssColor(j.stampColor, '#dc2626')
        const w = width * scaleX
        const h = height * scaleY
        const font = await pickStandardFont(pdfDoc, fontCache, 'Helvetica', 'bold', 'normal')
        const fontSize = Math.max(10, 24 * scaleY)

        // Draw rotated stamp rectangle + text anchored at top-left (left, top)
        const bottomLeftOffset = rotatePoint(0, h, angle)
        const rectOrigin = screenToPdf({ x: left + bottomLeftOffset.x, y: top + bottomLeftOffset.y }, effectiveTransform)
        page.drawRectangle({
          x: rectOrigin.x,
          y: rectOrigin.y,
          width: w,
          height: h,
          borderColor: rgb(stampColor.r, stampColor.g, stampColor.b),
          borderWidth: 2.5 * Math.min(scaleX, scaleY),
          borderOpacity: opacity,
          color: rgb(stampColor.r, stampColor.g, stampColor.b),
          opacity: opacity * 0.08,
          rotate: angle ? degrees(-angle) : undefined,
        })

        const textOffset = rotatePoint(12 * scaleX, 6 * scaleY + fontSize * 0.85, angle)
        const textOrigin = screenToPdf({ x: left + textOffset.x, y: top + textOffset.y }, effectiveTransform)
        page.drawText(stampText, {
          x: textOrigin.x,
          y: textOrigin.y,
          size: fontSize,
          font,
          color: rgb(stampColor.r, stampColor.g, stampColor.b),
          opacity,
          rotate: angle ? degrees(-angle) : undefined,
        })
      } else if (cType === 'image') {
        const src = typeof j.src === 'string' ? j.src : ''
        if (!src) continue
        try {
          let embedded
          if (src.startsWith('data:')) {
            const { bytes, isPng, isJpg } = dataUrlToUint8Array(src)
            if (isPng) embedded = await pdfDoc.embedPng(bytes)
            else if (isJpg) embedded = await pdfDoc.embedJpg(bytes)
            else embedded = await pdfDoc.embedPng(await rasterizeImageToPng(src))
          } else {
            embedded = await pdfDoc.embedPng(await rasterizeImageToPng(src))
          }

          const w = width * scaleX
          const h = height * scaleY
          const blOffset = rotatePoint(0, h, angle)
          const origin = screenToPdf({ x: left + blOffset.x, y: top + blOffset.y }, effectiveTransform)
          page.drawImage(embedded, {
            x: origin.x,
            y: origin.y,
            width: w,
            height: h,
            opacity,
            rotate: angle ? degrees(-angle) : undefined,
          })
        } catch {
          // Skip un-embeddable image safely
        }
      }
    }
  }

  return pdfDoc.save()
}
