import { useEffect, useRef, useCallback } from 'react'
import { useDocumentStore } from '@/store/documentStore'
import { renderThumbnail } from '@/core/pdfDocument'

export default function ThumbnailPanel() {
  const { pdfDocument, pages, currentPage, setCurrentPage } = useDocumentStore()

  if (!pdfDocument) return null

  return (
    <div
      className="bg-surface-900 border-r border-white/5 flex flex-col overflow-hidden flex-shrink-0"
      style={{ width: 160 }}
    >
      {/* Header */}
      <div className="px-3 py-2 border-b border-white/5 flex items-center justify-between flex-shrink-0">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
          Pages
        </span>
        <span className="text-[10px] text-slate-600">{pages.length}</span>
      </div>

      {/* Thumbnails */}
      <div className="flex-1 overflow-y-auto py-2 px-2 flex flex-col gap-2">
        {pages.map((page) => (
          <ThumbnailItem
            key={page.pageNumber}
            pageNumber={page.pageNumber}
            isActive={page.pageNumber === currentPage}
            pdfDocument={pdfDocument}
            rotation={page.rotation}
            onSelect={() => {
              setCurrentPage(page.pageNumber)
              document.getElementById(`page-${page.pageNumber}`)?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              })
            }}
          />
        ))}
      </div>
    </div>
  )
}

interface ThumbnailItemProps {
  pageNumber: number
  isActive: boolean
  pdfDocument: NonNullable<ReturnType<typeof useDocumentStore.getState>['pdfDocument']>
  rotation: number
  onSelect: () => void
}

function ThumbnailItem({ pageNumber, isActive, pdfDocument, rotation, onSelect }: ThumbnailItemProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hasRenderedRef = useRef(false)

  const renderThumb = useCallback(async () => {
    if (hasRenderedRef.current || !canvasRef.current) return
    hasRenderedRef.current = true
    try {
      const page = await pdfDocument.getPage(pageNumber)
      await renderThumbnail(page, canvasRef.current, 130, rotation)
      page.cleanup()
    } catch {
      // ignore
    }
  }, [pdfDocument, pageNumber, rotation])

  // Lazy render via intersection observer
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          renderThumb()
          observer.disconnect()
        }
      },
      { rootMargin: '100px' }
    )
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [renderThumb])

  return (
    <button
      className={`thumbnail-item w-full text-left group ${isActive ? 'active' : ''}`}
      onClick={onSelect}
      title={`Page ${pageNumber}`}
    >
      <div className="relative bg-white rounded overflow-hidden">
        <canvas
          ref={canvasRef}
          className="w-full h-auto block"
          style={{ maxWidth: '100%' }}
        />
        {/* Page number overlay */}
        <div className={`absolute bottom-0 left-0 right-0 py-0.5 text-center text-[9px] font-medium
                         transition-colors ${isActive ? 'bg-navy-600 text-white' : 'bg-black/40 text-white/80 group-hover:bg-navy-600/60'}`}>
          {pageNumber}
        </div>
      </div>
    </button>
  )
}
