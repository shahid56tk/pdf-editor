import { create } from 'zustand'

export type ToolId =
  | 'pointer'
  | 'edit-text'
  | 'add-text'
  | 'whiteout'
  | 'redact'
  | 'highlight'
  | 'underline'
  | 'strikeout'
  | 'stamp'
  | 'add-image'
  | 'shapes'
  | 'drawing'
  | 'eraser'
  | 'spell-checker'
  | 'find-replace'

export type ShapeType = 'rect' | 'ellipse' | 'line' | 'arrow'

export interface ActiveObjectProps {
  fontFamily?: string
  fontSize?: number
  fill?: string
  fontWeight?: string
  fontStyle?: string
  underline?: boolean
  stroke?: string
  strokeWidth?: number
  opacity?: number
  type?: string
}

export interface SearchMatch {
  id: string
  pageNumber: number
  left: number
  top: number
  width: number
  height: number
  fontSize: number
  fontFamily: string
  fullRunText: string
  matchText: string
  startIndex: number
  endIndex: number
}

export interface ToolState {
  activeTool: ToolId
  setActiveTool: (tool: ToolId) => void

  // Pointer tool selection
  selectedObjectIds: string[]
  setSelectedObjects: (ids: string[]) => void
  clearSelection: () => void

  // Find & Replace panel visibility & highlights
  findReplaceOpen: boolean
  setFindReplaceOpen: (open: boolean) => void
  searchMatches: SearchMatch[]
  currentMatchIndex: number
  setSearchMatches: (matches: SearchMatch[], currentIndex?: number) => void
  setCurrentMatchIndex: (index: number) => void

  // Shape tool settings
  shapeType: ShapeType
  setShapeType: (s: ShapeType) => void

  // Stamp tool settings
  stampText: string
  setStampText: (s: string) => void

  // Text tool defaults
  textFontFamily: string
  textFontSize: number
  textColor: string
  textBold: boolean
  textItalic: boolean
  textUnderline: boolean
  setTextFontFamily: (v: string) => void
  setTextFontSize: (v: number) => void
  setTextColor: (v: string) => void
  setTextBold: (v: boolean) => void
  setTextItalic: (v: boolean) => void
  setTextUnderline: (v: boolean) => void

  // Drawing tool settings
  drawingColor: string
  drawingWidth: number
  drawingOpacity: number
  setDrawingColor: (v: string) => void
  setDrawingWidth: (v: number) => void
  setDrawingOpacity: (v: number) => void

  // Annotation colors (highlight/underline/strikeout/whiteout)
  highlightColor: string
  highlightOpacity: number
  underlineColor: string
  strikeoutColor: string
  whiteoutColor: string
  whiteoutAutoText: boolean
  setHighlightColor: (v: string) => void
  setHighlightOpacity: (v: number) => void
  setUnderlineColor: (v: string) => void
  setStrikeoutColor: (v: string) => void
  setWhiteoutColor: (v: string) => void
  setWhiteoutAutoText: (v: boolean) => void

  // Active object props (read from selected canvas object)
  activeObjectProps: ActiveObjectProps | null
  setActiveObjectProps: (p: ActiveObjectProps | null) => void

  // Callback to apply property changes to the active canvas object
  applyToActive: ((props: ActiveObjectProps) => void) | null
  registerApplyToActive: (fn: ((props: ActiveObjectProps) => void) | null) => void
}

export const useToolStore = create<ToolState>()((set) => ({
  activeTool: 'pointer',
  setActiveTool: (tool) => set({ activeTool: tool }),

  selectedObjectIds: [],
  setSelectedObjects: (ids) => set({ selectedObjectIds: ids }),
  clearSelection: () => set({ selectedObjectIds: [] }),

  findReplaceOpen: false,
  setFindReplaceOpen: (open) => set({ findReplaceOpen: open }),
  searchMatches: [],
  currentMatchIndex: 0,
  setSearchMatches: (matches, currentIndex = 0) =>
    set({ searchMatches: matches, currentMatchIndex: matches.length > 0 ? Math.min(currentIndex, matches.length - 1) : 0 }),
  setCurrentMatchIndex: (index) => set({ currentMatchIndex: index }),

  shapeType: 'rect',
  setShapeType: (s) => set({ shapeType: s }),

  stampText: 'APPROVED',
  setStampText: (s) => set({ stampText: s }),

  textFontFamily: 'Inter, Helvetica, sans-serif',
  textFontSize: 20,
  textColor: '#000000',
  textBold: false,
  textItalic: false,
  textUnderline: false,
  setTextFontFamily: (v) => set({ textFontFamily: v }),
  setTextFontSize: (v) => set({ textFontSize: v }),
  setTextColor: (v) => set({ textColor: v }),
  setTextBold: (v) => set({ textBold: v }),
  setTextItalic: (v) => set({ textItalic: v }),
  setTextUnderline: (v) => set({ textUnderline: v }),

  drawingColor: '#1e40af',
  drawingWidth: 3,
  drawingOpacity: 1,
  setDrawingColor: (v) => set({ drawingColor: v }),
  setDrawingWidth: (v) => set({ drawingWidth: v }),
  setDrawingOpacity: (v) => set({ drawingOpacity: v }),

  highlightColor: '#facc15',
  highlightOpacity: 0.45,
  underlineColor: '#1e40af',
  strikeoutColor: '#ef4444',
  whiteoutColor: '#ffffff',
  whiteoutAutoText: false,
  setHighlightColor: (v) => set({ highlightColor: v }),
  setHighlightOpacity: (v) => set({ highlightOpacity: v }),
  setUnderlineColor: (v) => set({ underlineColor: v }),
  setStrikeoutColor: (v) => set({ strikeoutColor: v }),
  setWhiteoutColor: (v) => set({ whiteoutColor: v }),
  setWhiteoutAutoText: (v) => set({ whiteoutAutoText: v }),

  activeObjectProps: null,
  setActiveObjectProps: (p) => set({ activeObjectProps: p }),

  applyToActive: null,
  registerApplyToActive: (fn) => set({ applyToActive: fn }),
}))
