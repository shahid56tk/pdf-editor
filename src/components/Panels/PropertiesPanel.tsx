import { useToolStore, type ActiveObjectProps, type ShapeType } from '@/store/toolStore'

const FONTS = [
  'Inter, Helvetica, sans-serif',
  'Times New Roman, serif',
  'Courier New, monospace',
  'Georgia, serif',
  'Arial, sans-serif',
  'Verdana, sans-serif',
]

const FONT_LABELS: Record<string, string> = {
  'Inter, Helvetica, sans-serif': 'Inter',
  'Times New Roman, serif': 'Times New Roman',
  'Courier New, monospace': 'Courier New',
  'Georgia, serif': 'Georgia',
  'Arial, sans-serif': 'Arial',
  'Verdana, sans-serif': 'Verdana',
}

const SIZE_PRESETS = [8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 64, 72, 96]

const STAMPS = [
  { label: 'Approved',     text: 'APPROVED',     color: '#16a34a' },
  { label: 'Rejected',     text: 'REJECTED',     color: '#dc2626' },
  { label: 'Confidential', text: 'CONFIDENTIAL', color: '#7c3aed' },
  { label: 'Draft',        text: 'DRAFT',        color: '#d97706' },
  { label: 'Reviewed',     text: 'REVIEWED',     color: '#0284c7' },
  { label: 'Paid',         text: 'PAID',         color: '#059669' },
  { label: 'Received',     text: 'RECEIVED',     color: '#0891b2' },
  { label: 'Copy',         text: 'COPY',         color: '#475569' },
]

export default function PropertiesPanel() {
  const activeTool = useToolStore((s) => s.activeTool)
  const activeObjectProps = useToolStore((s) => s.activeObjectProps)
  const applyToActive = useToolStore((s) => s.applyToActive)

  const apply = (props: ActiveObjectProps) => {
    applyToActive?.(props)
  }

  const panelContent: Record<string, React.ReactNode> = {
    'pointer':      <PointerProperties activeProps={activeObjectProps} onApply={apply} />,
    'edit-text':    <EditTextInfo />,
    'add-text':     <TextProperties onApply={apply} activeProps={activeObjectProps} />,
    'whiteout':     <WhiteoutProperties />,
    'shapes':       <ShapeProperties />,
    'drawing':      <DrawingProperties />,
    'highlight':    <HighlightProperties />,
    'underline':    <UnderlineProperties />,
    'strikeout':    <StrikeoutProperties />,
    'eraser':       <EraserProperties />,
    'redact':       <RedactProperties />,
    'stamp':        <StampProperties />,
    'add-image':    <ImageProperties />,
    'spell-checker':<SpellInfo />,
    'find-replace': <FindInfo />,
  }

  return (
    <div
      className="bg-surface-900 border-l border-white/5 flex flex-col overflow-hidden flex-shrink-0"
      style={{ width: 220 }}
    >
      <div className="px-3 py-2 border-b border-white/5 flex-shrink-0">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
          Properties
        </span>
      </div>
      <div className="flex-1 overflow-y-auto">
        {panelContent[activeTool] ?? (
          <div className="panel-section">
            <p className="text-xs text-slate-500 italic">Select a tool to see its properties</p>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Shared styles ────────────────────────────────────────────────────────────
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-2">
      <div className="panel-label">{label}</div>
      {children}
    </div>
  )
}

function ToggleBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`w-8 h-8 rounded border text-sm font-medium transition-colors ${
        active ? 'bg-navy-600 border-navy-500 text-white' : 'bg-surface-800 border-white/10 text-slate-400 hover:bg-navy-700 hover:text-white'
      }`}
    >
      {children}
    </button>
  )
}

// ─── Pointer ──────────────────────────────────────────────────────────────────
function PointerProperties({ activeProps, onApply }: { activeProps: ActiveObjectProps | null; onApply: (p: ActiveObjectProps) => void }) {
  if (!activeProps) {
    return (
      <div className="panel-section">
        <div className="panel-label">Selection</div>
        <p className="text-xs text-slate-500">Click to select · Shift+click for multi · Drag to marquee</p>
        <div className="mt-3 space-y-1">
          {[['←↑↓→', 'Nudge'], ['Del', 'Delete'], ['Ctrl+C/V', 'Copy/Paste']].map(([key, desc]) => (
            <div key={key} className="flex gap-2 items-center">
              <kbd className="bg-white/10 text-slate-400 text-[9px] px-1.5 py-0.5 rounded">{key}</kbd>
              <span className="text-[10px] text-slate-500">{desc}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="panel-section">
        <div className="panel-label text-navy-400 mb-2">Selected: {activeProps.type}</div>

        {/* Text object properties */}
        {(activeProps.type === 'i-text' || activeProps.type === 'textbox') && (
          <>
            <Row label="Font">
              <select
                className="panel-input mb-2"
                value={activeProps.fontFamily ?? FONTS[0]}
                onChange={(e) => onApply({ fontFamily: e.target.value })}
              >
                {FONTS.map((f) => <option key={f} value={f}>{FONT_LABELS[f]}</option>)}
              </select>
            </Row>
            <Row label="Size & Color">
              <div className="flex gap-2 items-center">
                <select
                  className="panel-input w-16"
                  value={SIZE_PRESETS.includes(activeProps.fontSize ?? 20) ? activeProps.fontSize : 'custom'}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    if (!isNaN(v) && v > 0) onApply({ fontSize: v })
                  }}
                >
                  {SIZE_PRESETS.map((s) => <option key={s} value={s}>{s}</option>)}
                  {!SIZE_PRESETS.includes(activeProps.fontSize ?? 20) && (
                    <option value="custom">{activeProps.fontSize}</option>
                  )}
                </select>
                <input
                  type="number" min={4} step={1}
                  defaultValue={activeProps.fontSize ?? 20}
                  key={activeProps.fontSize}
                  onBlur={(e) => { const v = Number(e.target.value); if (v > 0) onApply({ fontSize: v }) }}
                  onKeyDown={(e) => { if (e.key === 'Enter') { const v = Number((e.target as HTMLInputElement).value); if (v > 0) onApply({ fontSize: v }) } }}
                  className="panel-input w-14"
                  placeholder="px"
                />
                <input type="color"
                  value={activeProps.fill ?? '#000000'}
                  onChange={(e) => onApply({ fill: e.target.value })}
                  className="h-8 w-10 rounded border border-white/10 bg-transparent cursor-pointer p-0.5" />
              </div>
            </Row>
            <Row label="Style">
              <div className="flex gap-1">
                <ToggleBtn active={activeProps.fontWeight === 'bold'} onClick={() => onApply({ fontWeight: activeProps.fontWeight === 'bold' ? 'normal' : 'bold' })}>B</ToggleBtn>
                <ToggleBtn active={activeProps.fontStyle === 'italic'} onClick={() => onApply({ fontStyle: activeProps.fontStyle === 'italic' ? 'normal' : 'italic' })}>I</ToggleBtn>
                <ToggleBtn active={!!activeProps.underline} onClick={() => onApply({ underline: !activeProps.underline })}>U</ToggleBtn>
              </div>
            </Row>
          </>
        )}

        {/* Whiteout object fill */}
        {activeProps.type === 'whiteout' && (
          <Row label="Fill Color">
            <input type="color"
              value={activeProps.fill ?? '#ffffff'}
              onChange={(e) => onApply({ fill: e.target.value })}
              className="h-8 w-10 rounded border border-white/10 bg-transparent cursor-pointer p-0.5" />
          </Row>
        )}

        {/* Shape/rect/ellipse/line/arrow/path */}
        {['rect', 'ellipse', 'line', 'arrow', 'path'].includes(activeProps.type ?? '') && (
          <>
            <Row label="Stroke Color">
              <input type="color"
                value={activeProps.stroke ?? '#1e40af'}
                onChange={(e) => onApply({ stroke: e.target.value })}
                className="h-8 w-10 rounded border border-white/10 bg-transparent cursor-pointer p-0.5" />
            </Row>
            <Row label="Stroke Width">
              <input type="range" min={1} max={20}
                value={activeProps.strokeWidth ?? 2}
                onChange={(e) => onApply({ strokeWidth: Number(e.target.value) })}
                className="w-full accent-navy-500" />
            </Row>
          </>
        )}

        <Row label="Opacity">
          <input type="range" min={5} max={100}
            value={Math.round((activeProps.opacity ?? 1) * 100)}
            onChange={(e) => onApply({ opacity: Number(e.target.value) / 100 })}
            className="w-full accent-navy-500" />
        </Row>
      </div>
    </div>
  )
}

// ─── Edit Text ────────────────────────────────────────────────────────────────
function EditTextInfo() {
  return (
    <div className="panel-section">
      <div className="panel-label">Edit Text Mode</div>
      <p className="text-xs text-slate-400 leading-relaxed">
        Click any existing PDF text or placed text box to edit it inline.
      </p>
      <div className="mt-3 p-2 bg-navy-900/50 rounded-lg border border-navy-800">
        <p className="text-[10px] text-navy-300">
          Use the Pointer tool (<kbd className="bg-white/10 px-1 rounded">V</kbd>) afterwards to change font, size, color, or position.
        </p>
      </div>
    </div>
  )
}

// ─── Add Text ─────────────────────────────────────────────────────────────────
function TextProperties({ onApply, activeProps }: { onApply: (p: ActiveObjectProps) => void; activeProps: ActiveObjectProps | null }) {
  const {
    textFontFamily, setTextFontFamily,
    textFontSize, setTextFontSize,
    textColor, setTextColor,
    textBold, setTextBold,
    textItalic, setTextItalic,
    textUnderline, setTextUnderline,
  } = useToolStore()

  const handleFont = (v: string) => { setTextFontFamily(v); if (activeProps) onApply({ fontFamily: v }) }
  const handleSize = (v: number) => { setTextFontSize(v); if (activeProps) onApply({ fontSize: v }) }
  const handleColor = (v: string) => { setTextColor(v); if (activeProps) onApply({ fill: v }) }
  const handleBold = () => { setTextBold(!textBold); if (activeProps) onApply({ fontWeight: textBold ? 'normal' : 'bold' }) }
  const handleItalic = () => { setTextItalic(!textItalic); if (activeProps) onApply({ fontStyle: textItalic ? 'normal' : 'italic' }) }
  const handleUnderline = () => { setTextUnderline(!textUnderline); if (activeProps) onApply({ underline: !textUnderline }) }

  return (
    <div>
      <div className="panel-section">
        <Row label="Font Family">
          <select className="panel-input" value={textFontFamily} onChange={(e) => handleFont(e.target.value)}>
            {FONTS.map((f) => <option key={f} value={f}>{FONT_LABELS[f]}</option>)}
          </select>
        </Row>
        <Row label="Font Size">
          <div className="flex gap-2 items-center">
            <select
              className="panel-input w-16"
              value={SIZE_PRESETS.includes(textFontSize) ? textFontSize : 'custom'}
              onChange={(e) => handleSize(Number(e.target.value))}
            >
              {SIZE_PRESETS.map((s) => <option key={s} value={s}>{s}</option>)}
              {!SIZE_PRESETS.includes(textFontSize) && (
                <option value="custom">{textFontSize}</option>
              )}
            </select>
            <input
              type="number" min={4} step={1}
              defaultValue={textFontSize}
              key={textFontSize}
              onBlur={(e) => { const v = Number(e.target.value); if (v > 0) handleSize(v) }}
              onKeyDown={(e) => { if (e.key === 'Enter') { const v = Number((e.target as HTMLInputElement).value); if (v > 0) handleSize(v) } }}
              className="panel-input w-14"
              placeholder="px"
            />
            <input type="color" value={textColor}
              onChange={(e) => handleColor(e.target.value)}
              className="h-8 w-10 rounded border border-white/10 bg-transparent cursor-pointer p-0.5" />
          </div>
        </Row>
        <Row label="Style">
          <div className="flex gap-1">
            <ToggleBtn active={textBold} onClick={handleBold}>B</ToggleBtn>
            <ToggleBtn active={textItalic} onClick={handleItalic}>I</ToggleBtn>
            <ToggleBtn active={textUnderline} onClick={handleUnderline}>U</ToggleBtn>
          </div>
        </Row>
      </div>
    </div>
  )
}

// ─── Whiteout ─────────────────────────────────────────────────────────────────
function WhiteoutProperties() {
  const {
    whiteoutColor, setWhiteoutColor,
    whiteoutAutoText, setWhiteoutAutoText,
    setActiveTool,
  } = useToolStore()
  const presets = ['#ffffff', '#f8fafc', '#fefce8', '#f1f5f9', '#e5e7eb']

  return (
    <div>
      <div className="panel-section">
        <div className="panel-label">Whiteout</div>
        <p className="text-xs text-slate-400 leading-relaxed mb-3">
          Drag over existing text or graphics to cover them, then add new text on top.
        </p>

        <Row label="Cover Color">
          <div className="flex gap-1.5 flex-wrap mb-2">
            {presets.map((c) => (
              <button
                key={c}
                onClick={() => setWhiteoutColor(c)}
                className={`w-6 h-6 rounded-full border-2 transition-all ${
                  whiteoutColor.toLowerCase() === c ? 'border-navy-400 scale-110' : 'border-white/20'
                }`}
                style={{ background: c }}
                title={c}
              />
            ))}
          </div>
          <input
            type="color"
            value={whiteoutColor}
            onChange={(e) => setWhiteoutColor(e.target.value)}
            className="h-8 w-10 rounded border border-white/10 bg-transparent cursor-pointer p-0.5"
          />
        </Row>

        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer mt-3 select-none">
          <input
            type="checkbox"
            checked={whiteoutAutoText}
            onChange={(e) => setWhiteoutAutoText(e.target.checked)}
            className="accent-navy-500 rounded"
          />
          <span>Auto-add text box after whiteout</span>
        </label>

        <button
          onClick={() => setActiveTool('add-text')}
          className="btn-primary text-xs py-1.5 px-3 w-full justify-center mt-3"
        >
          Add New Text (T)
        </button>
      </div>
    </div>
  )
}

// ─── Shapes ───────────────────────────────────────────────────────────────────
function ShapeProperties() {
  const { shapeType, setShapeType, drawingColor, setDrawingColor } = useToolStore()
  const shapes: { id: ShapeType; label: string }[] = [
    { id: 'rect', label: 'Rectangle' },
    { id: 'ellipse', label: 'Ellipse' },
    { id: 'line', label: 'Line' },
    { id: 'arrow', label: 'Arrow' },
  ]
  return (
    <div>
      <div className="panel-section">
        <Row label="Shape Type">
          <div className="grid grid-cols-2 gap-1">
            {shapes.map((s) => (
              <button key={s.id}
                onClick={() => setShapeType(s.id)}
                className={`text-[11px] py-1.5 px-1 rounded border transition-colors ${
                  shapeType === s.id
                    ? 'bg-navy-600 border-navy-500 text-white'
                    : 'bg-surface-800 border-white/10 text-slate-400 hover:bg-navy-700 hover:text-white'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </Row>
        <Row label="Color">
          <input type="color" value={drawingColor}
            onChange={(e) => setDrawingColor(e.target.value)}
            className="h-8 w-10 rounded border border-white/10 bg-transparent cursor-pointer p-0.5" />
        </Row>
      </div>
    </div>
  )
}

// ─── Drawing ──────────────────────────────────────────────────────────────────
function DrawingProperties() {
  const { drawingColor, setDrawingColor, drawingWidth, setDrawingWidth, drawingOpacity, setDrawingOpacity } = useToolStore()
  return (
    <div>
      <div className="panel-section">
        <Row label="Pen Color">
          <input type="color" value={drawingColor}
            onChange={(e) => setDrawingColor(e.target.value)}
            className="h-8 w-10 rounded border border-white/10 bg-transparent cursor-pointer p-0.5" />
        </Row>
        <Row label="Width">
          <div className="flex items-center gap-2">
            <input type="range" min={1} max={30} value={drawingWidth}
              onChange={(e) => setDrawingWidth(Number(e.target.value))}
              className="flex-1 accent-navy-500" />
            <span className="text-[10px] text-slate-400 w-5">{drawingWidth}</span>
          </div>
        </Row>
        <Row label="Opacity">
          <input type="range" min={10} max={100} value={Math.round(drawingOpacity * 100)}
            onChange={(e) => setDrawingOpacity(Number(e.target.value) / 100)}
            className="w-full accent-navy-500" />
        </Row>
        <Row label="Preset">
          <div className="flex gap-1.5">
            {[{ label: 'Pen', size: 2 }, { label: 'Marker', size: 8 }, { label: 'Brush', size: 15 }].map((p) => (
              <button key={p.label}
                onClick={() => setDrawingWidth(p.size)}
                className={`flex-1 py-1 text-[10px] rounded border transition-colors ${
                  drawingWidth === p.size
                    ? 'bg-navy-600 border-navy-500 text-white'
                    : 'bg-surface-800 border-white/10 text-slate-400 hover:bg-navy-700 hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </Row>
      </div>
    </div>
  )
}

// ─── Highlight ────────────────────────────────────────────────────────────────
function HighlightProperties() {
  const { highlightColor, setHighlightColor, highlightOpacity, setHighlightOpacity } = useToolStore()
  const presets = ['#facc15', '#86efac', '#93c5fd', '#f9a8d4', '#fda4af', '#c4b5fd']
  return (
    <div className="panel-section">
      <Row label="Color">
        <div className="flex gap-1.5 flex-wrap mb-2">
          {presets.map((c) => (
            <button key={c}
              onClick={() => setHighlightColor(c)}
              className={`w-6 h-6 rounded-full border-2 transition-all ${highlightColor === c ? 'border-white scale-110' : 'border-transparent'}`}
              style={{ background: c }}
            />
          ))}
        </div>
        <input type="color" value={highlightColor}
          onChange={(e) => setHighlightColor(e.target.value)}
          className="h-8 w-10 rounded border border-white/10 bg-transparent cursor-pointer p-0.5" />
      </Row>
      <Row label="Opacity">
        <input type="range" min={10} max={90} value={Math.round(highlightOpacity * 100)}
          onChange={(e) => setHighlightOpacity(Number(e.target.value) / 100)}
          className="w-full accent-navy-500" />
      </Row>
    </div>
  )
}

// ─── Underline ────────────────────────────────────────────────────────────────
function UnderlineProperties() {
  const { underlineColor, setUnderlineColor } = useToolStore()
  const presets = ['#1e40af', '#000000', '#dc2626', '#16a34a', '#7c3aed']
  return (
    <div className="panel-section">
      <Row label="Color">
        <div className="flex gap-1.5 flex-wrap mb-2">
          {presets.map((c) => (
            <button key={c}
              onClick={() => setUnderlineColor(c)}
              className={`w-6 h-6 rounded-full border-2 transition-all ${underlineColor === c ? 'border-white scale-110' : 'border-transparent'}`}
              style={{ background: c }}
            />
          ))}
        </div>
        <input type="color" value={underlineColor}
          onChange={(e) => setUnderlineColor(e.target.value)}
          className="h-8 w-10 rounded border border-white/10 bg-transparent cursor-pointer p-0.5" />
      </Row>
    </div>
  )
}

// ─── Strikeout ────────────────────────────────────────────────────────────────
function StrikeoutProperties() {
  const { strikeoutColor, setStrikeoutColor } = useToolStore()
  const presets = ['#ef4444', '#000000', '#1e40af', '#16a34a', '#7c3aed']
  return (
    <div className="panel-section">
      <Row label="Color">
        <div className="flex gap-1.5 flex-wrap mb-2">
          {presets.map((c) => (
            <button key={c}
              onClick={() => setStrikeoutColor(c)}
              className={`w-6 h-6 rounded-full border-2 transition-all ${strikeoutColor === c ? 'border-white scale-110' : 'border-transparent'}`}
              style={{ background: c }}
            />
          ))}
        </div>
        <input type="color" value={strikeoutColor}
          onChange={(e) => setStrikeoutColor(e.target.value)}
          className="h-8 w-10 rounded border border-white/10 bg-transparent cursor-pointer p-0.5" />
      </Row>
    </div>
  )
}

// ─── Eraser ───────────────────────────────────────────────────────────────────
function EraserProperties() {
  return (
    <div className="panel-section">
      <div className="panel-label">Eraser</div>
      <p className="text-xs text-slate-500">Click or drag across any annotation to remove it.</p>
    </div>
  )
}

// ─── Redact ───────────────────────────────────────────────────────────────────
function RedactProperties() {
  return (
    <div>
      <div className="panel-section">
        <div className="panel-label">Redact</div>
        <p className="text-xs text-slate-500 leading-relaxed">Drag to draw a solid black box over content.</p>
        <div className="mt-3 p-2 bg-red-950/30 rounded-lg border border-red-800/40">
          <p className="text-[10px] text-red-400">⚠ Redactions are permanent after export.</p>
        </div>
      </div>
    </div>
  )
}

// ─── Stamp ────────────────────────────────────────────────────────────────────
function StampProperties() {
  const { stampText, setStampText } = useToolStore()
  return (
    <div>
      <div className="panel-section">
        <Row label="Stamp Type">
          <div className="grid grid-cols-2 gap-1">
            {STAMPS.map((s) => (
              <button key={s.text}
                onClick={() => setStampText(s.text)}
                className={`text-[10px] py-1.5 px-1 rounded border transition-colors truncate ${
                  stampText === s.text
                    ? 'border-current font-semibold'
                    : 'bg-surface-800 border-white/10 text-slate-400 hover:bg-navy-700 hover:text-white'
                }`}
                style={stampText === s.text ? { color: s.color, borderColor: s.color, background: `${s.color}18` } : {}}
              >
                {s.label}
              </button>
            ))}
          </div>
        </Row>
        <div className="mt-2 p-2 rounded border" style={{ borderColor: STAMPS.find(s => s.text === stampText)?.color ?? '#dc2626' }}>
          <p className="text-center text-sm font-bold" style={{ color: STAMPS.find(s => s.text === stampText)?.color ?? '#dc2626' }}>
            {stampText}
          </p>
        </div>
        <p className="text-[10px] text-slate-500 mt-2">Click on the PDF to place the stamp.</p>
      </div>
    </div>
  )
}

// ─── Image ────────────────────────────────────────────────────────────────────
function ImageProperties() {
  return (
    <div className="panel-section">
      <div className="panel-label">Add Image</div>
      <p className="text-xs text-slate-500">Click on the PDF to open the file picker and place an image.</p>
    </div>
  )
}

// ─── Spell Checker ────────────────────────────────────────────────────────────
function SpellInfo() {
  return (
    <div className="panel-section">
      <div className="panel-label">Spell Checker</div>
      <p className="text-xs text-slate-500">Spell checking runs in a background worker. Coming in Phase 8.</p>
    </div>
  )
}

// ─── Find & Replace ───────────────────────────────────────────────────────────
function FindInfo() {
  const setFindReplaceOpen = useToolStore((s) => s.setFindReplaceOpen)
  return (
    <div className="panel-section">
      <div className="panel-label">Find & Replace</div>
      <p className="text-xs text-slate-400 mb-3">Search and replace text across all pages.</p>
      <button
        onClick={() => setFindReplaceOpen(true)}
        className="btn-primary text-xs py-1.5 px-3 w-full justify-center"
      >
        Open Find & Replace (Ctrl+F)
      </button>
    </div>
  )
}
