import {
  MousePointer2, Type, ALargeSmall, Square, Highlighter,
  Underline, Strikethrough, Stamp, Image, Pentagon,
  PenLine, Eraser, SpellCheck2, Search, PaintBucket
} from 'lucide-react'
import { useToolStore, type ToolId } from '@/store/toolStore'
import type { LucideIcon } from 'lucide-react'

interface ToolDef {
  id: ToolId
  label: string
  icon: LucideIcon
  shortcut: string
  description: string
}

const TOOLS: ToolDef[] = [
  { id: 'pointer',       label: 'Pointer',      icon: MousePointer2,  shortcut: 'V', description: 'Select, move, resize, rotate objects' },
  { id: 'edit-text',    label: 'Edit Text',     icon: Type,            shortcut: 'E', description: 'Edit existing PDF text' },
  { id: 'add-text',     label: 'Add Text',      icon: ALargeSmall,     shortcut: 'T', description: 'Add a new text box' },
  { id: 'whiteout',     label: 'Whiteout',      icon: PaintBucket,     shortcut: 'W', description: 'Cover existing text with whiteout' },
  { id: 'redact',       label: 'Redact',        icon: Square,          shortcut: 'R', description: 'Permanently redact content' },
  { id: 'highlight',    label: 'Highlight',     icon: Highlighter,     shortcut: 'H', description: 'Highlight selected text' },
  { id: 'underline',    label: 'Underline',     icon: Underline,       shortcut: 'U', description: 'Underline selected text' },
  { id: 'strikeout',    label: 'Strikeout',     icon: Strikethrough,   shortcut: 'S', description: 'Strikethrough selected text' },
  { id: 'stamp',        label: 'Stamp',         icon: Stamp,           shortcut: 'M', description: 'Apply a stamp or watermark' },
  { id: 'add-image',    label: 'Add Images',    icon: Image,           shortcut: 'I', description: 'Insert images or signatures' },
  { id: 'shapes',       label: 'Shapes',        icon: Pentagon,        shortcut: 'O', description: 'Draw rectangles, circles, arrows' },
  { id: 'drawing',      label: 'Drawing',       icon: PenLine,         shortcut: 'D', description: 'Freehand pen drawing' },
  { id: 'eraser',       label: 'True Eraser',   icon: Eraser,          shortcut: 'X', description: 'Erase markups or page content' },
  { id: 'spell-checker',label: 'Spell Checker', icon: SpellCheck2,     shortcut: 'C', description: 'Check spelling across the document' },
  { id: 'find-replace', label: 'Find & Replace',icon: Search,          shortcut: 'F', description: 'Find and replace text (Ctrl+F)' },
]

export default function Toolbar() {
  const { activeTool, setActiveTool, setFindReplaceOpen } = useToolStore()

  const handleToolClick = (tool: ToolDef) => {
    setActiveTool(tool.id)
    if (tool.id === 'find-replace') {
      setFindReplaceOpen(true)
    }
  }

  return (
    <div className="bg-surface-900 border-b border-white/5 flex items-center px-2 gap-0.5 overflow-x-auto flex-shrink-0 z-10"
         style={{ height: '52px' }}>
      {TOOLS.map((tool) => {
        const Icon = tool.icon
        const isActive = activeTool === tool.id
        return (
          <div key={tool.id} className="relative group">
            <button
              id={`tool-${tool.id}`}
              className={`toolbar-btn ${isActive ? 'active' : ''}`}
              onClick={() => handleToolClick(tool)}
              aria-label={`${tool.label} (${tool.shortcut})`}
            >
              <Icon className="w-4 h-4" strokeWidth={isActive ? 2.5 : 2} />
              <span className="toolbar-btn-label">{tool.label}</span>
            </button>

            {/* Tooltip */}
            <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 opacity-0 group-hover:opacity-100
                            transition-opacity duration-150 pointer-events-none z-50">
              <div className="tooltip text-center">
                <div className="font-medium">{tool.label}</div>
                <div className="text-slate-400 text-[10px]">{tool.description}</div>
                <div className="mt-0.5">
                  <kbd className="bg-white/10 px-1 rounded text-[10px]">{tool.shortcut}</kbd>
                </div>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
