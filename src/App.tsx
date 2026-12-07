import { useCallback, useEffect } from 'react'
import TopBar from './components/TopBar/TopBar'
import Toolbar from './components/Toolbar/Toolbar'
import ThumbnailPanel from './components/Sidebar/ThumbnailPanel'
import PageViewer from './components/Viewer/PageViewer'
import PropertiesPanel from './components/Panels/PropertiesPanel'
import DropZone from './components/common/DropZone'
import FindReplacePanel from './components/Panels/FindReplacePanel'
import { useDocumentStore } from './store/documentStore'
import { useToolStore } from './store/toolStore'
import { useHistoryStore } from './store/historyStore'
import { useAnnotationStore } from './store/annotationStore'
import { loadPdfDocument } from './core/pdfDocument'

export default function App() {
  const { pdfDocument, setDocument, setLoading, setLoadError, isLoading } = useDocumentStore()
  const { activeTool, setActiveTool, findReplaceOpen } = useToolStore()
  const { undo, redo, canUndo, canRedo } = useHistoryStore()

  const openFile = useCallback(async (file: File, password?: string) => {
    setLoading(true)
    try {
      const buffer = await file.arrayBuffer()
      const result = await loadPdfDocument(buffer, password)
      useAnnotationStore.getState().clearAll()
      useHistoryStore.getState().clear()
      setDocument(result.document, file.name, file.size, result.pages)
    } catch (err: unknown) {
      const error = err as { name?: string; message?: string }
      if (error?.name === 'PasswordException' || error?.message?.includes('password')) {
        const pwd = window.prompt('This PDF is password-protected. Enter the password:')
        if (pwd !== null) {
          openFile(file, pwd)
        } else {
          setLoadError('Password required to open this file.')
        }
      } else {
        setLoadError(`Failed to open PDF: ${error?.message || 'Unknown error'}`)
      }
    }
  }, [setDocument, setLoading, setLoadError])

  // Handle drag & drop on the whole window
  useEffect(() => {
    const handleDrop = (e: DragEvent) => {
      e.preventDefault()
      const file = e.dataTransfer?.files[0]
      if (file?.type === 'application/pdf') {
        openFile(file)
      }
    }
    const handleDragOver = (e: DragEvent) => e.preventDefault()
    window.addEventListener('drop', handleDrop)
    window.addEventListener('dragover', handleDragOver)
    return () => {
      window.removeEventListener('drop', handleDrop)
      window.removeEventListener('dragover', handleDragOver)
    }
  }, [openFile])

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey
      const targetEl = e.target as HTMLElement | null
      const tag = targetEl?.tagName ?? ''
      const isFabricTextarea = targetEl?.dataset?.fabric === 'hiddentextarea' || !!targetEl?.closest('.canvas-container')
      const isUiInput = !isFabricTextarea && (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || targetEl?.isContentEditable)

      if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey && !isUiInput && !isFabricTextarea) {
        e.preventDefault()
        if (canUndo) undo()
        return
      }
      if (ctrl && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) && !isUiInput && !isFabricTextarea) {
        e.preventDefault()
        if (canRedo) redo()
        return
      }
      if (ctrl && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        useToolStore.getState().setFindReplaceOpen(true)
        return
      }

      // Tool shortcuts (no ctrl)
      if (!ctrl && !e.altKey && !e.shiftKey && !isUiInput && !isFabricTextarea) {
        const key = e.key.toLowerCase()
        const shortcuts: Record<string, typeof activeTool> = {
          'v': 'pointer', 'e': 'edit-text', 't': 'add-text', 'w': 'whiteout', 'r': 'redact',
          'h': 'highlight', 'u': 'underline', 's': 'strikeout', 'm': 'stamp',
          'i': 'add-image', 'o': 'shapes', 'd': 'drawing', 'x': 'eraser',
          'c': 'spell-checker', 'f': 'find-replace'
        }
        if (shortcuts[key]) {
          e.preventDefault()
          setActiveTool(shortcuts[key])
          if (key === 'f') useToolStore.getState().setFindReplaceOpen(true)
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [canUndo, canRedo, undo, redo, activeTool, setActiveTool])

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-surface-950">
      {/* Top Bar */}
      <TopBar onOpenFile={openFile} />

      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar: Thumbnails */}
        {pdfDocument && (
          <ThumbnailPanel />
        )}

        {/* Center: Toolbar + Viewer */}
        <div className="flex flex-col flex-1 overflow-hidden">
          {/* Toolbar */}
          {pdfDocument && <Toolbar />}

          {/* Page Viewer / Drop Zone */}
          <div className="flex-1 overflow-hidden relative">
            {pdfDocument ? (
              <PageViewer />
            ) : (
              <DropZone onOpenFile={openFile} isLoading={isLoading} />
            )}
          </div>
        </div>

        {/* Right: Properties Panel */}
        {pdfDocument && (
          <PropertiesPanel />
        )}
      </div>

      {/* Find & Replace Overlay */}
      {findReplaceOpen && <FindReplacePanel />}
    </div>
  )
}
