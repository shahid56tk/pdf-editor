import { useEffect, useRef, useCallback, useState } from 'react'
import { useDocumentStore } from '@/store/documentStore'
import { useToolStore } from '@/store/toolStore'
import { renderPage } from '@/core/pdfDocument'
import { getRenderedPageSize, calcFitWidthZoom } from '@/utils/coordinates'
import AnnotationCanvas from './AnnotationCanvas'

export default function PageViewer() {
  const containerRef = useRef<HTMLDivElement>(null)
  const {
    pdfDocument, pages, zoom, setZoom, setFitMode, fitMode,
    setCurrentPage
  } = useDocumentStore()

  // Fit width when fitMode === 'width' (and on initial document load)
  useEffect(() => {
    if (!pages.length || !containerRef.current) return
    if (fitMode === 'width') {
      const container = containerRef.current
      const page = pages[0]
      const z = calcFitWidthZoom(page.width, page.height, page.rotation, container.clientWidth)
      setZoom(z, true)
    }
  }, [pages, fitMode, setZoom])

  // Intersection observer to track current page
  useEffect(() => {
    const container = containerRef.current
    if (!container || !pages.length) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter(e => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)
        if (visible.length > 0) {
          const id = visible[0].target.id
          const pageNum = parseInt(id.replace('page-', ''))
          if (!isNaN(pageNum)) setCurrentPage(pageNum)
        }
      },
      { root: container, threshold: 0.3 }
    )

    pages.forEach((_, i) => {
      const el = document.getElementById(`page-${i + 1}`)
      if (el) observer.observe(el)
    })

    return () => observer.disconnect()
  }, [pages, setCurrentPage])

  // Zoom with Ctrl+scroll
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()
        const delta = e.deltaY > 0 ? 0.9 : 1.1
        setZoom(useDocumentStore.getState().zoom * delta)
        setFitMode('none')
      }
    }
    container.addEventListener('wheel', handleWheel, { passive: false })
    return () => container.removeEventListener('wheel', handleWheel)
  }, [setZoom, setFitMode])

  if (!pdfDocument || !pages.length) return null

  return (
    <div
      id="page-viewer-container"
      ref={containerRef}
      className="h-full overflow-y-auto overflow-x-auto bg-surface-950 relative"
      style={{ scrollBehavior: 'smooth' }}
    >
      <div className="flex flex-col items-center py-6 gap-4 min-h-full">
        {pages.map((page) => (
          <PageCanvas
            key={page.pageNumber}
            pageNumber={page.pageNumber}
            pdfWidth={page.width}
            pdfHeight={page.height}
            rotation={page.rotation}
            zoom={zoom}
            pdfDocument={pdfDocument}
          />
        ))}
      </div>
    </div>
  )
}

interface PageCanvasProps {
  pageNumber: number
  pdfWidth: number
  pdfHeight: number
  rotation: number
  zoom: number
  pdfDocument: NonNullable<ReturnType<typeof useDocumentStore.getState>['pdfDocument']>
}

function PageCanvas({ pageNumber, pdfWidth, pdfHeight, rotation, zoom, pdfDocument }: PageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [isRendering, setIsRendering] = useState(true)
  const [isVisible, setIsVisible] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const searchMatches = useToolStore((s) => s.searchMatches)
  const currentMatchIndex = useToolStore((s) => s.currentMatchIndex)
  const pageMatches = searchMatches.filter((m) => m.pageNumber === pageNumber)

  const { width: renderedWidth, height: renderedHeight } = getRenderedPageSize(
    pdfWidth, pdfHeight, rotation, zoom
  )

  // Virtualization: only render when visible
  useEffect(() => {
    const wrapper = wrapperRef.current
    if (!wrapper) return
    const observer = new IntersectionObserver(
      ([entry]) => setIsVisible(entry.isIntersecting),
      { rootMargin: '300px' }
    )
    observer.observe(wrapper)
    return () => observer.disconnect()
  }, [])

  const renderPageContent = useCallback(async () => {
    if (!isVisible || !canvasRef.current) return

    setIsRendering(true)
    try {
      const page = await pdfDocument.getPage(pageNumber)
      await renderPage(page, canvasRef.current, zoom, rotation)
      page.cleanup()
    } catch {
      // Render was cancelled or failed
    } finally {
      setIsRendering(false)
    }
  }, [isVisible, pageNumber, zoom, rotation, pdfDocument])

  useEffect(() => {
    renderPageContent()
  }, [renderPageContent])

  return (
    <div
      id={`page-${pageNumber}`}
      ref={wrapperRef}
      className="page-wrapper flex-shrink-0 relative bg-white"
      style={{
        width: renderedWidth,
        height: renderedHeight,
      }}
    >
      {/* PDF render canvas */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
        style={{ imageRendering: 'auto', zIndex: 1 }}
      />

      {/* Loading spinner overlay */}
      {isRendering && (
        <div className="absolute inset-0 bg-white flex items-center justify-center" style={{ zIndex: 20 }}>
          <div className="spinner" />
        </div>
      )}

      {/* Search match highlights (always mounted container to keep DOM stable) */}
      <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 5 }}>
        {pageMatches.map((m) => {
          const globalIdx = searchMatches.findIndex((sm) => sm.id === m.id)
          const isCurrent = globalIdx === currentMatchIndex
          return (
            <div
              key={m.id}
              className={`find-highlight ${isCurrent ? 'current ring-2 ring-orange-400' : ''}`}
              style={{
                position: 'absolute',
                left: m.left * zoom,
                top: m.top * zoom,
                width: m.width * zoom,
                height: m.height * zoom,
              }}
            />
          )
        })}
      </div>

      {/* Annotation / editing overlay - always mounted so zoom/re-render never loses edits */}
      <AnnotationCanvas
        pageNumber={pageNumber}
        width={renderedWidth}
        height={renderedHeight}
        zoom={zoom}
        rotation={rotation}
        pdfDocument={pdfDocument}
        pdfCanvasRef={canvasRef}
      />

      {/* Page number badge */}
      <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 text-[10px] text-slate-500 whitespace-nowrap" style={{ zIndex: 30 }}>
        {pageNumber}
      </div>
    </div>
  )
}
