import { useRef, useCallback, useState } from 'react'
import { FileText, Upload, Download, ZoomIn, ZoomOut, ChevronLeft, ChevronRight, Undo2, Redo2, Shield, Info } from 'lucide-react'
import { useDocumentStore } from '@/store/documentStore'
import { useHistoryStore } from '@/store/historyStore'
import { useAnnotationStore } from '@/store/annotationStore'
import { exportAnnotatedPdf } from '@/core/exportPdf'
import { calcFitWidthZoom, calcFitPageZoom } from '@/utils/coordinates'
import ContactModal from '@/components/common/ContactModal'

interface TopBarProps {
  onOpenFile: (file: File) => void
}

export default function TopBar({ onOpenFile }: TopBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [contactOpen, setContactOpen] = useState(false)
  const {
    pdfDocument, fileName, pageCount, currentPage,
    zoom, setZoom, setFitMode, fitMode,
    setCurrentPage, pages,
  } = useDocumentStore()
  const { canUndo, canRedo, undo, redo } = useHistoryStore()

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) onOpenFile(file)
    e.target.value = ''
  }, [onOpenFile])

  const handleZoomIn = () => setZoom(zoom * 1.25)
  const handleZoomOut = () => setZoom(zoom * 0.8)

  const handleFitWidth = () => {
    if (!pages[0]) return
    const container = document.getElementById('page-viewer-container')
    if (!container) return
    const page = pages[currentPage - 1] || pages[0]
    const z = calcFitWidthZoom(page.width, page.height, page.rotation, container.clientWidth)
    setZoom(z)
    setFitMode('width')
  }

  const handleFitPage = () => {
    if (!pages[0]) return
    const container = document.getElementById('page-viewer-container')
    if (!container) return
    const page = pages[currentPage - 1] || pages[0]
    const z = calcFitPageZoom(
      page.width, page.height, page.rotation,
      container.clientWidth, container.clientHeight
    )
    setZoom(z)
    setFitMode('page')
  }

  const handlePageInput = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const val = parseInt((e.target as HTMLInputElement).value)
      if (!isNaN(val) && val >= 1 && val <= pageCount) {
        setCurrentPage(val)
        // Scroll to page
        const el = document.getElementById(`page-${val}`)
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }
  }

  const handleSave = async () => {
    if (!pdfDocument || isSaving) return
    setIsSaving(true)
    try {
      const annotations = useAnnotationStore.getState().annotations
      const data = await exportAnnotatedPdf(pdfDocument, pages, annotations)
      const safeBytes = new Uint8Array(data.byteLength)
      safeBytes.set(data)
      const blob = new Blob([safeBytes], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const base = (fileName || 'document.pdf').replace(/\.pdf$/i, '')
      a.download = `${base}-edited.pdf`
      a.click()
      URL.revokeObjectURL(url)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="h-12 bg-surface-900 border-b border-white/5 flex items-center px-2.5 gap-1.5 flex-shrink-0 z-20 overflow-x-auto">
      {/* Logo */}
      <div className="flex items-center gap-2 mr-1 flex-shrink-0">
        <div className="w-7 h-7 bg-gradient-to-br from-navy-500 to-blue-600 rounded-lg flex items-center justify-center">
          <FileText className="w-4 h-4 text-white" />
        </div>
        <span className="text-sm font-semibold text-white hidden lg:block">PDF Editor</span>
      </div>

      <div className="w-px h-5 bg-white/10 mx-1" />

      {/* Open */}
      <button
        className="btn-ghost text-xs"
        onClick={() => fileInputRef.current?.click()}
        title="Open PDF (Ctrl+O)"
      >
        <Upload className="w-3.5 h-3.5" />
        Open
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={handleFileSelect}
      />

      {/* Save */}
      {pdfDocument && (
        <button
          className="btn-ghost text-xs disabled:opacity-50"
          onClick={handleSave}
          disabled={isSaving}
          title="Export & Download Edited PDF"
        >
          <Download className="w-3.5 h-3.5" />
          {isSaving ? 'Saving...' : 'Save'}
        </button>
      )}

      {pdfDocument && (
        <>
          <div className="w-px h-5 bg-white/10 mx-1" />

          {/* Zoom controls */}
          <button
            className="btn-ghost p-1.5"
            onClick={handleZoomOut}
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center bg-surface-800 border border-white/10 rounded px-2 h-6">
            <span className="text-xs text-slate-300 font-mono w-10 text-center">
              {Math.round(zoom * 100)}%
            </span>
          </div>

          <button
            className="btn-ghost p-1.5"
            onClick={handleZoomIn}
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <button
            className={`btn-ghost text-xs ${fitMode === 'width' ? 'text-blue-400' : ''}`}
            onClick={handleFitWidth}
            title="Fit Width"
          >
            Width
          </button>
          <button
            className={`btn-ghost text-xs ${fitMode === 'page' ? 'text-blue-400' : ''}`}
            onClick={handleFitPage}
            title="Fit Page"
          >
            Page
          </button>

          <div className="w-px h-5 bg-white/10 mx-1" />

          {/* Page navigation */}
          <button
            className="btn-ghost p-1.5"
            disabled={currentPage <= 1}
            onClick={() => {
              const p = Math.max(1, currentPage - 1)
              setCurrentPage(p)
              document.getElementById(`page-${p}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }}
            title="Previous Page"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-1">
            <input
              type="number"
              min={1}
              max={pageCount}
              defaultValue={currentPage}
              key={currentPage}
              className="w-10 text-center bg-surface-800 border border-white/10 rounded px-1 h-6 text-xs text-white focus:outline-none focus:border-navy-500"
              onKeyDown={handlePageInput}
            />
            <span className="text-xs text-slate-500">/ {pageCount}</span>
          </div>

          <button
            className="btn-ghost p-1.5"
            disabled={currentPage >= pageCount}
            onClick={() => {
              const p = Math.min(pageCount, currentPage + 1)
              setCurrentPage(p)
              document.getElementById(`page-${p}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }}
            title="Next Page"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </>
      )}

      {/* Filename */}
      {fileName && (
        <span className="text-xs text-slate-500 truncate max-w-36 hidden xl:block ml-1">
          {fileName}
        </span>
      )}

      <div className="flex-1 min-w-2" />

      {/* Undo / Redo */}
      {pdfDocument && (
        <div className="flex items-center gap-0.5 flex-shrink-0">
          <button
            className={`btn-ghost p-1.5 ${!canUndo ? 'opacity-30 cursor-not-allowed' : ''}`}
            disabled={!canUndo}
            onClick={undo}
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            className={`btn-ghost p-1.5 ${!canRedo ? 'opacity-30 cursor-not-allowed' : ''}`}
            disabled={!canRedo}
            onClick={redo}
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="w-px h-5 bg-white/10 mx-1 hidden lg:block flex-shrink-0" />

      {/* Privacy badge */}
      <div className="privacy-badge hidden lg:flex flex-shrink-0">
        <Shield className="w-3 h-3" />
        <span>Files stay private</span>
      </div>

      {/* Contact / About */}
      <button
        className="btn-ghost text-xs px-2 py-1 flex-shrink-0"
        onClick={() => setContactOpen(true)}
        title="Developer & Contact Information"
      >
        <Info className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Contact</span>
      </button>

      <ContactModal open={contactOpen} onClose={() => setContactOpen(false)} />
    </div>
  )
}
