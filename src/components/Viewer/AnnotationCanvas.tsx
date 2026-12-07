import { useEffect, useRef, useCallback } from 'react'
import {
  Canvas,
  IText,
  Rect,
  Ellipse,
  Line,
  Path,
  Group,
  PencilBrush,
  FabricImage,
  type FabricObject,
  type TPointerEvent,
  type TPointerEventInfo,
} from 'fabric'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useToolStore } from '@/store/toolStore'
import { useHistoryStore } from '@/store/historyStore'
import { useAnnotationStore, type ReplaceTextPayload } from '@/store/annotationStore'
import { extractPageTextRuns, type PdfTextRun } from '@/core/pdfDocument'

interface AnnotationCanvasProps {
  pageNumber: number
  width: number
  height: number
  zoom: number
  rotation: number
  pdfDocument: PDFDocumentProxy
  pdfCanvasRef: React.RefObject<HTMLCanvasElement | null>
}

type DrawingShape =
  | 'rect' | 'ellipse' | 'line' | 'arrow'
  | 'highlight' | 'underline' | 'strikeout' | 'redact' | 'whiteout'
  | null

type CustomFabricObject = FabricObject & {
  annotId?: string
  customType?: string
  stampText?: string
  stampColor?: string
}

const CUSTOM_SERIALIZE_PROPS = ['annotId', 'customType', 'stampText', 'stampColor']

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex
  const r = parseInt(clean.slice(0, 2), 16) || 0
  const g = parseInt(clean.slice(2, 4), 16) || 0
  const b = parseInt(clean.slice(4, 6), 16) || 0
  return `rgba(${r},${g},${b},${alpha})`
}

function buildArrowPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy)
  const angle = Math.atan2(dy, dx)
  const headLen = Math.max(8, Math.min(20, len * 0.28))
  const p1x = x2 - headLen * Math.cos(angle - Math.PI / 6)
  const p1y = y2 - headLen * Math.sin(angle - Math.PI / 6)
  const p2x = x2 - headLen * Math.cos(angle + Math.PI / 6)
  const p2y = y2 - headLen * Math.sin(angle + Math.PI / 6)
  return `M ${x1} ${y1} L ${x2} ${y2} M ${p1x} ${p1y} L ${x2} ${y2} L ${p2x} ${p2y}`
}

function sampleCanvasBgColor(
  pdfCanvas: HTMLCanvasElement | null,
  sceneX: number,
  sceneY: number,
  zoom: number
): { bg: string; isDark: boolean } {
  if (!pdfCanvas) return { bg: '#ffffff', isDark: false }
  try {
    const ctx = pdfCanvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return { bg: '#ffffff', isDark: false }
    const dpr = window.devicePixelRatio || 1
    const px = Math.max(0, Math.min(pdfCanvas.width - 1, Math.round(sceneX * zoom * dpr)))
    const py = Math.max(0, Math.min(pdfCanvas.height - 1, Math.round(sceneY * zoom * dpr)))
    const data = ctx.getImageData(px, py, 1, 1).data
    if (data[3] < 200) return { bg: '#ffffff', isDark: false }
    const [r, g, b] = data
    const brightness = (r * 299 + g * 587 + b * 114) / 1000
    const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`
    return { bg: hex, isDark: brightness < 128 }
  } catch {
    return { bg: '#ffffff', isDark: false }
  }
}

export default function AnnotationCanvas({
  pageNumber,
  width,
  height,
  zoom,
  rotation,
  pdfDocument,
  pdfCanvasRef,
}: AnnotationCanvasProps) {
  const canvasElRef = useRef<HTMLCanvasElement>(null)
  const fabricRef = useRef<Canvas | null>(null)
  const textRunsRef = useRef<PdfTextRun[] | null>(null)
  const pendingAddTextRef = useRef<IText | null>(null)
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom

  const drawingRef = useRef<{
    isDown: boolean
    startX: number
    startY: number
    shape: DrawingShape
    obj: FabricObject | null
  }>({ isDown: false, startX: 0, startY: 0, shape: null, obj: null })

  const eraserDragRef = useRef<{
    isDown: boolean
    erased: CustomFabricObject[]
  }>({ isDown: false, erased: [] })

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  /* ── stores ─────────────────────────────────────────────── */
  const { addAnnotation, removeAnnotation, updateAnnotation, registerPageController } = useAnnotationStore()
  const push = useHistoryStore((s) => s.push)
  const activeTool = useToolStore((s) => s.activeTool)
  const setSelectedObjs = useToolStore((s) => s.setSelectedObjects)
  const setActiveTool = useToolStore((s) => s.setActiveTool)
  const setActiveProps = useToolStore((s) => s.setActiveObjectProps)
  const registerApply = useToolStore((s) => s.registerApplyToActive)
  const drawingColor = useToolStore((s) => s.drawingColor)
  const drawingWidth = useToolStore((s) => s.drawingWidth)
  const drawingOpacity = useToolStore((s) => s.drawingOpacity)

  /* ── annotation persistence helpers ─────────────────────── */
  const serializeObj = useCallback((obj: CustomFabricObject) => {
    return obj.toObject(CUSTOM_SERIALIZE_PROPS) as Record<string, unknown>
  }, [])

  const stamp = useCallback((obj: CustomFabricObject, type: string) => {
    obj.customType = obj.customType ?? type
    const existingId = obj.annotId
    const json = serializeObj(obj)
    const annotId = addAnnotation(pageNumber, { type, fabricJSON: json }, existingId)
    obj.annotId = annotId
    // Update stored JSON with assigned annotId
    updateAnnotation(pageNumber, annotId, serializeObj(obj))
  }, [pageNumber, addAnnotation, updateAnnotation, serializeObj])

  const unstamp = useCallback((obj: CustomFabricObject) => {
    if (obj.annotId) removeAnnotation(pageNumber, obj.annotId)
  }, [pageNumber, removeAnnotation])

  const syncStoredObject = useCallback((obj: CustomFabricObject) => {
    if (obj.annotId) {
      updateAnnotation(pageNumber, obj.annotId, serializeObj(obj))
    }
  }, [pageNumber, updateAnnotation, serializeObj])

  /* ── sync selection → property panel ────────────────────── */
  const syncSelectionProps = useCallback((fc: Canvas, selected: FabricObject[]) => {
    if (selected.length === 0) {
      setActiveProps(null)
      registerApply(null)
      return
    }
    const obj = selected[0] as CustomFabricObject
    setSelectedObjs(selected.map((s) => (s as CustomFabricObject).annotId ?? '').filter(Boolean))
    setActiveProps({
      type: obj.customType || obj.type,
      fill: (obj as IText).fill as string | undefined,
      fontFamily: (obj as IText).fontFamily,
      fontSize: (obj as IText).fontSize,
      fontWeight: (obj as IText).fontWeight as string | undefined,
      fontStyle: (obj as IText).fontStyle as string | undefined,
      underline: (obj as IText).underline,
      stroke: obj.stroke as string | undefined,
      strokeWidth: obj.strokeWidth,
      opacity: obj.opacity,
    })
    registerApply((props) => {
      const targets = fc.getActiveObjects() as CustomFabricObject[]
      if (targets.length === 0) return
      targets.forEach((active) => {
        if (props.fill !== undefined) active.set('fill', props.fill)
        if (props.fontFamily !== undefined) (active as IText).set('fontFamily', props.fontFamily)
        if (props.fontSize !== undefined) (active as IText).set('fontSize', props.fontSize)
        if (props.fontWeight !== undefined) (active as IText).set('fontWeight', props.fontWeight)
        if (props.fontStyle !== undefined) (active as IText).set('fontStyle', props.fontStyle)
        if (props.underline !== undefined) (active as IText).set('underline', props.underline)
        if (props.stroke !== undefined) active.set('stroke', props.stroke)
        if (props.strokeWidth !== undefined) active.set('strokeWidth', props.strokeWidth)
        if (props.opacity !== undefined) active.set('opacity', props.opacity)
        active.setCoords()
        syncStoredObject(active)
      })
      fc.renderAll()
      syncSelectionProps(fc, targets)
    })
  }, [setActiveProps, registerApply, setSelectedObjs, syncStoredObject])

  /* ── mount Fabric canvas ─────────────────────────────────── */
  useEffect(() => {
    if (!canvasElRef.current) return

    const fc = new Canvas(canvasElRef.current, {
      width,
      height,
      selection: true,
      preserveObjectStacking: true,
    })
    fc.setZoom(zoom)
    fabricRef.current = fc

    fc.on('selection:created', (e) => syncSelectionProps(fc, e.selected ?? []))
    fc.on('selection:updated', (e) => syncSelectionProps(fc, e.selected ?? []))
    fc.on('selection:cleared', () => {
      setSelectedObjs([])
      setActiveProps(null)
      registerApply(null)
    })

    fc.on('object:modified', (e) => {
      const target = e.target as CustomFabricObject | undefined
      if (!target) return
      // Handle ActiveSelection (multiple objects moved/scaled together)
      const objects = (target as { getObjects?: () => CustomFabricObject[] }).getObjects
      if (target.type === 'activeSelection' && typeof objects === 'function') {
        objects.call(target).forEach((child) => syncStoredObject(child))
      } else {
        syncStoredObject(target)
      }
      syncSelectionProps(fc, fc.getActiveObjects())
    })

    fc.on('text:changed', (e) => {
      const target = e.target as CustomFabricObject | undefined
      if (target) syncStoredObject(target)
    })

    fc.on('text:editing:exited', (e) => {
      const target = e.target as CustomFabricObject | undefined
      if (target) syncStoredObject(target)
    })

    /* Delete / Backspace removes selected objects when not typing */
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return
      const targetEl = document.activeElement as HTMLElement | null
      const tag = targetEl?.tagName ?? ''
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const active = fc.getActiveObjects() as CustomFabricObject[]
      if (active.length === 0) return
      if (active.some((o) => (o as IText).isEditing)) return

      e.preventDefault()
      const removed = [...active]
      removed.forEach((o) => {
        fc.remove(o)
        unstamp(o)
      })
      fc.discardActiveObject()
      fc.renderAll()
      push({
        id: crypto.randomUUID(),
        description: 'Delete objects',
        undo: () => {
          removed.forEach((o) => {
            fc.add(o)
            stamp(o, o.customType ?? o.type ?? 'unknown')
          })
          fc.renderAll()
        },
        redo: () => {
          removed.forEach((o) => {
            fc.remove(o)
            unstamp(o)
          })
          fc.discardActiveObject()
          fc.renderAll()
        },
      })
    }
    window.addEventListener('keydown', onKey)

    return () => {
      window.removeEventListener('keydown', onKey)
      registerApply(null)
      fc.dispose()
      fabricRef.current = null
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /* ── register Find & Replace controller for this page ─────── */
  useEffect(() => {
    const handler = (payload: ReplaceTextPayload) => {
      const fc = fabricRef.current
      if (!fc) return
      const { bg, isDark } = sampleCanvasBgColor(
        pdfCanvasRef.current,
        payload.left + 1,
        payload.top + 1,
        zoomRef.current
      )
      const cover = new Rect({
        left: payload.left - 3,
        top: payload.top - 2,
        width: payload.width + 8,
        height: payload.height + 4,
        fill: bg,
        strokeWidth: 0,
        selectable: false,
        evented: false,
      }) as CustomFabricObject
      cover.customType = 'text-cover'

      const replacement = new IText(payload.newText, {
        left: payload.left,
        top: payload.top,
        fontSize: payload.fontSize,
        fontFamily: payload.fontFamily,
        fill: isDark ? '#ffffff' : '#000000',
        editable: true,
        selectable: true,
        evented: true,
      }) as CustomFabricObject
      replacement.customType = 'i-text'

      fc.add(cover)
      fc.add(replacement)
      stamp(cover, 'text-cover')
      stamp(replacement, 'i-text')
      fc.renderAll()

      push({
        id: crypto.randomUUID(),
        description: `Replace "${payload.oldText}"`,
        undo: () => {
          fc.remove(replacement)
          fc.remove(cover)
          unstamp(replacement)
          unstamp(cover)
          fc.renderAll()
        },
        redo: () => {
          fc.add(cover)
          fc.add(replacement)
          stamp(cover, 'text-cover')
          stamp(replacement, 'i-text')
          fc.renderAll()
        },
      })
    }
    registerPageController(pageNumber, handler)
    return () => registerPageController(pageNumber, null)
  }, [pageNumber, pdfCanvasRef, registerPageController, stamp, unstamp, push])

  /* ── invalidate text-run cache when doc or rotation changes ─ */
  useEffect(() => {
    textRunsRef.current = null
  }, [pdfDocument, pageNumber, rotation])

  /* ── resize + zoom Fabric canvas cleanly ─────────────────── */
  useEffect(() => {
    const fc = fabricRef.current
    if (!fc) return
    fc.setDimensions({ width, height })
    fc.setZoom(zoom)
    fc.renderAll()
  }, [width, height, zoom])

  /* ── update live drawing brush ───────────────────────────── */
  useEffect(() => {
    const fc = fabricRef.current
    if (!fc || activeTool !== 'drawing' || !fc.freeDrawingBrush) return
    fc.freeDrawingBrush.color = drawingColor
    fc.freeDrawingBrush.width = drawingWidth
  }, [activeTool, drawingColor, drawingWidth])

  /* ── tool-mode switching ─────────────────────────────────── */
  useEffect(() => {
    const fc = fabricRef.current
    if (!fc) return

    fc.isDrawingMode = false
    fc.selection = false
    fc.getObjects().forEach((o) => {
      o.selectable = false
      o.evented = false
    })
    fc.defaultCursor = 'default'
    fc.hoverCursor = 'default'

    if (drawingRef.current.obj) {
      fc.remove(drawingRef.current.obj)
      drawingRef.current = { isDown: false, startX: 0, startY: 0, shape: null, obj: null }
    }

    switch (activeTool) {
      case 'pointer':
        fc.selection = true
        fc.getObjects().forEach((o) => {
          const isCover = (o as CustomFabricObject).customType === 'text-cover'
          o.selectable = !isCover
          o.evented = !isCover
        })
        fc.defaultCursor = 'default'
        fc.hoverCursor = 'move'
        break

      case 'edit-text':
        fc.selection = false
        fc.getObjects().forEach((o) => {
          const isText = o.type === 'i-text' || o.type === 'textbox'
          o.selectable = isText
          o.evented = isText
          o.hoverCursor = isText ? 'text' : 'default'
        })
        fc.defaultCursor = 'text'
        fc.hoverCursor = 'text'
        // Preload PDF text runs for instant click-to-edit
        if (!textRunsRef.current) {
          pdfDocument
            .getPage(pageNumber)
            .then((page) => extractPageTextRuns(page, rotation).then((runs) => {
              textRunsRef.current = runs
              page.cleanup()
            }))
            .catch(() => {
              textRunsRef.current = []
            })
        }
        break

      case 'drawing':
        fc.isDrawingMode = true
        fc.freeDrawingBrush = new PencilBrush(fc)
        fc.freeDrawingBrush.color = useToolStore.getState().drawingColor
        fc.freeDrawingBrush.width = useToolStore.getState().drawingWidth
        fc.defaultCursor = 'crosshair'
        break

      case 'add-text':
        fc.defaultCursor = 'text'
        break

      case 'shapes':
      case 'highlight':
      case 'underline':
      case 'strikeout':
      case 'redact':
      case 'whiteout':
      case 'stamp':
        fc.defaultCursor = 'crosshair'
        break

      case 'eraser':
        fc.getObjects().forEach((o) => {
          o.selectable = true
          o.evented = true
        })
        fc.defaultCursor = 'crosshair'
        fc.hoverCursor = 'crosshair'
        break

      case 'add-image':
        fc.defaultCursor = 'copy'
        break
    }

    fc.renderAll()
  }, [activeTool, pdfDocument, pageNumber, rotation])

  /* ── pointer helper in unscaled scene coords ─────────────── */
  const getPtr = (e: TPointerEventInfo<TPointerEvent>) =>
    fabricRef.current!.getScenePoint(e.e)

  /* ── MOUSE DOWN ──────────────────────────────────────────── */
  const onMouseDown = useCallback(async (e: TPointerEventInfo<TPointerEvent>) => {
    const fc = fabricRef.current
    if (!fc) return
    const ptr = getPtr(e)
    const st = useToolStore.getState()
    const tool = st.activeTool

    switch (tool) {
      /* ── edit-text (existing PDF text OR placed IText) ── */
      case 'edit-text': {
        const target = fc.findTarget(e.e) as CustomFabricObject | undefined
        if (target && (target.type === 'i-text' || target.type === 'textbox')) {
          fc.setActiveObject(target)
          pendingAddTextRef.current = target as IText
          fc.renderAll()
          break
        }

        // Load text runs if not cached yet
        if (!textRunsRef.current) {
          try {
            const page = await pdfDocument.getPage(pageNumber)
            textRunsRef.current = await extractPageTextRuns(page, rotation)
            page.cleanup()
          } catch {
            textRunsRef.current = []
          }
        }

        const runs = textRunsRef.current ?? []
        const pad = 4
        const hit = runs.find(
          (r) =>
            ptr.x >= r.left - pad &&
            ptr.x <= r.left + r.width + pad &&
            ptr.y >= r.top - pad &&
            ptr.y <= r.top + r.height + pad
        )
        if (!hit) break

        const { bg, isDark } = sampleCanvasBgColor(
          pdfCanvasRef.current,
          hit.left + 1,
          hit.top + 1,
          zoomRef.current
        )
        const cover = new Rect({
          left: hit.left - 2,
          top: hit.top - 2,
          width: hit.width + 8,
          height: hit.height + 4,
          fill: bg,
          strokeWidth: 0,
          selectable: false,
          evented: false,
        }) as CustomFabricObject
        cover.customType = 'text-cover'

        const text = new IText(hit.str, {
          left: hit.left,
          top: hit.top,
          fontSize: hit.fontSize,
          fontFamily: hit.fontFamily,
          fill: isDark ? '#ffffff' : '#000000',
          editable: true,
          selectable: true,
          evented: true,
        }) as CustomFabricObject
        text.customType = 'i-text'

        fc.add(cover)
        fc.add(text)
        stamp(cover, 'text-cover')
        stamp(text, 'i-text')
        fc.setActiveObject(text)
        pendingAddTextRef.current = text as IText
        fc.renderAll()

        push({
          id: crypto.randomUUID(),
          description: 'Edit PDF text',
          undo: () => {
            fc.remove(text)
            fc.remove(cover)
            unstamp(text)
            unstamp(cover)
            fc.discardActiveObject()
            fc.renderAll()
          },
          redo: () => {
            fc.add(cover)
            fc.add(text)
            stamp(cover, 'text-cover')
            stamp(text, 'i-text')
            fc.renderAll()
          },
        })
        break
      }

      /* ── add-text ── */
      case 'add-text': {
        const text = new IText('Type here', {
          left: ptr.x,
          top: ptr.y,
          fontSize: st.textFontSize,
          fill: st.textColor,
          fontFamily: st.textFontFamily,
          fontWeight: st.textBold ? 'bold' : 'normal',
          fontStyle: st.textItalic ? 'italic' : 'normal',
          underline: st.textUnderline,
          editable: true,
          selectable: true,
          evented: true,
        }) as CustomFabricObject
        text.customType = 'i-text'

        fc.add(text)
        stamp(text, 'i-text')
        fc.setActiveObject(text)
        pendingAddTextRef.current = text as IText
        fc.renderAll()

        push({
          id: crypto.randomUUID(),
          description: 'Add text',
          undo: () => {
            fc.remove(text)
            unstamp(text)
            fc.discardActiveObject()
            fc.renderAll()
          },
          redo: () => {
            fc.add(text)
            stamp(text, 'i-text')
            fc.renderAll()
          },
        })
        break
      }

      /* ── shapes / highlights / lines / redact ── */
      case 'shapes':
        drawingRef.current = {
          isDown: true,
          startX: ptr.x,
          startY: ptr.y,
          shape: st.shapeType as DrawingShape,
          obj: null,
        }
        break
      case 'highlight':
        drawingRef.current = { isDown: true, startX: ptr.x, startY: ptr.y, shape: 'highlight', obj: null }
        break
      case 'underline':
        drawingRef.current = { isDown: true, startX: ptr.x, startY: ptr.y, shape: 'underline', obj: null }
        break
      case 'strikeout':
        drawingRef.current = { isDown: true, startX: ptr.x, startY: ptr.y, shape: 'strikeout', obj: null }
        break
      case 'redact':
        drawingRef.current = { isDown: true, startX: ptr.x, startY: ptr.y, shape: 'redact', obj: null }
        break
      case 'whiteout':
        drawingRef.current = { isDown: true, startX: ptr.x, startY: ptr.y, shape: 'whiteout', obj: null }
        break

      /* ── eraser (click or drag) ── */
      case 'eraser': {
        eraserDragRef.current = { isDown: true, erased: [] }
        const target = fc.findTarget(e.e) as CustomFabricObject | undefined
        if (target) {
          fc.remove(target)
          unstamp(target)
          eraserDragRef.current.erased.push(target)
          fc.renderAll()
        }
        break
      }

      /* ── stamp (grouped rect + label) ── */
      case 'stamp': {
        const COLORS: Record<string, string> = {
          APPROVED: '#16a34a',
          REJECTED: '#dc2626',
          CONFIDENTIAL: '#7c3aed',
          DRAFT: '#d97706',
          REVIEWED: '#0284c7',
          PAID: '#059669',
          RECEIVED: '#0891b2',
          COPY: '#475569',
        }
        const color = COLORS[st.stampText] ?? '#dc2626'
        const label = new IText(st.stampText, {
          left: 12,
          top: 6,
          fontSize: 24,
          fill: color,
          fontFamily: 'Inter, Helvetica, sans-serif',
          fontWeight: 'bold',
          editable: false,
        })
        const bw = (label.width ?? 100) + 24
        const bh = (label.height ?? 28) + 12
        const box = new Rect({
          left: 0,
          top: 0,
          width: bw,
          height: bh,
          stroke: color,
          strokeWidth: 2.5,
          fill: hexToRgba(color, 0.08),
          rx: 4,
          ry: 4,
        })
        const stampGroup = new Group([box, label], {
          left: ptr.x,
          top: ptr.y,
          angle: -15,
          opacity: 0.85,
          selectable: true,
          evented: true,
        }) as CustomFabricObject
        stampGroup.customType = 'stamp'
        stampGroup.stampText = st.stampText
        stampGroup.stampColor = color

        fc.add(stampGroup)
        stamp(stampGroup, 'stamp')
        fc.setActiveObject(stampGroup)
        setActiveTool('pointer')
        fc.renderAll()

        push({
          id: crypto.randomUUID(),
          description: 'Add stamp',
          undo: () => {
            fc.remove(stampGroup)
            unstamp(stampGroup)
            fc.discardActiveObject()
            fc.renderAll()
          },
          redo: () => {
            fc.add(stampGroup)
            stamp(stampGroup, 'stamp')
            fc.renderAll()
          },
        })
        break
      }

      /* ── add-image (stored as base64 DataURL so export always works) ── */
      case 'add-image': {
        if (!fileInputRef.current) {
          const inp = document.createElement('input')
          inp.type = 'file'
          inp.accept = 'image/*'
          inp.style.display = 'none'
          document.body.appendChild(inp)
          fileInputRef.current = inp
        }
        const inp = fileInputRef.current
        const clickX = ptr.x
        const clickY = ptr.y
        inp.onchange = () => {
          const file = inp.files?.[0]
          if (!file) return
          const reader = new FileReader()
          reader.onload = async () => {
            const dataUrl = reader.result as string
            if (!dataUrl) return
            const img = (await FabricImage.fromURL(dataUrl)) as CustomFabricObject
            const scale = Math.min(1, 280 / Math.max(img.width ?? 100, img.height ?? 100))
            img.set({
              left: clickX,
              top: clickY,
              scaleX: scale,
              scaleY: scale,
              selectable: true,
              evented: true,
            })
            img.customType = 'image'
            fc.add(img)
            stamp(img, 'image')
            fc.setActiveObject(img)
            setActiveTool('pointer')
            fc.renderAll()
            push({
              id: crypto.randomUUID(),
              description: 'Add image',
              undo: () => {
                fc.remove(img)
                unstamp(img)
                fc.discardActiveObject()
                fc.renderAll()
              },
              redo: () => {
                fc.add(img)
                stamp(img, 'image')
                fc.renderAll()
              },
            })
          }
          reader.readAsDataURL(file)
          inp.value = ''
        }
        inp.click()
        break
      }
    }
  }, [pdfDocument, pageNumber, rotation, pdfCanvasRef, push, stamp, unstamp, setActiveTool])

  /* ── MOUSE MOVE (draw preview or drag-erase) ─────────────── */
  const onMouseMove = useCallback((e: TPointerEventInfo<TPointerEvent>) => {
    const fc = fabricRef.current
    if (!fc) return

    if (eraserDragRef.current.isDown) {
      const target = fc.findTarget(e.e) as CustomFabricObject | undefined
      if (target && !eraserDragRef.current.erased.includes(target)) {
        fc.remove(target)
        unstamp(target)
        eraserDragRef.current.erased.push(target)
        fc.renderAll()
      }
      return
    }

    if (!drawingRef.current.isDown) return
    const ptr = getPtr(e)
    const { startX, startY, shape, obj } = drawingRef.current
    if (!shape) return

    if (obj) fc.remove(obj)

    const left = Math.min(ptr.x, startX)
    const top = Math.min(ptr.y, startY)
    const w = Math.abs(ptr.x - startX)
    const h = Math.abs(ptr.y - startY)
    const st = useToolStore.getState()
    let newObj: CustomFabricObject | null = null

    if (shape === 'rect') {
      newObj = new Rect({
        left,
        top,
        width: w,
        height: h,
        rx: 4,
        ry: 4,
        stroke: st.drawingColor,
        strokeWidth: 2,
        fill: hexToRgba(st.drawingColor, 0.1),
        selectable: false,
        evented: false,
      }) as CustomFabricObject
      newObj.customType = 'rect'
    } else if (shape === 'ellipse') {
      newObj = new Ellipse({
        left,
        top,
        rx: Math.max(1, w / 2),
        ry: Math.max(1, h / 2),
        stroke: st.drawingColor,
        strokeWidth: 2,
        fill: hexToRgba(st.drawingColor, 0.1),
        selectable: false,
        evented: false,
      }) as CustomFabricObject
      newObj.customType = 'ellipse'
    } else if (shape === 'line') {
      newObj = new Line([startX, startY, ptr.x, ptr.y], {
        stroke: st.drawingColor,
        strokeWidth: 2,
        selectable: false,
        evented: false,
      }) as CustomFabricObject
      newObj.customType = 'line'
    } else if (shape === 'arrow') {
      const d = buildArrowPath(startX, startY, ptr.x, ptr.y)
      newObj = new Path(d, {
        stroke: st.drawingColor,
        strokeWidth: 2,
        fill: 'transparent',
        strokeLineCap: 'round',
        strokeLineJoin: 'round',
        selectable: false,
        evented: false,
      }) as CustomFabricObject
      newObj.customType = 'arrow'
    } else if (shape === 'highlight') {
      newObj = new Rect({
        left,
        top,
        width: w,
        height: h,
        fill: hexToRgba(st.highlightColor, st.highlightOpacity),
        strokeWidth: 0,
        selectable: false,
        evented: false,
      }) as CustomFabricObject
      newObj.customType = 'highlight'
    } else if (shape === 'underline') {
      newObj = new Line([startX, startY, ptr.x, startY], {
        stroke: st.underlineColor,
        strokeWidth: 2,
        selectable: false,
        evented: false,
      }) as CustomFabricObject
      newObj.customType = 'underline'
    } else if (shape === 'strikeout') {
      newObj = new Line([startX, startY, ptr.x, startY], {
        stroke: st.strikeoutColor,
        strokeWidth: 2,
        selectable: false,
        evented: false,
      }) as CustomFabricObject
      newObj.customType = 'strikeout'
    } else if (shape === 'redact') {
      newObj = new Rect({
        left,
        top,
        width: w,
        height: h,
        fill: '#000000',
        strokeWidth: 0,
        selectable: false,
        evented: false,
      }) as CustomFabricObject
      newObj.customType = 'redact'
    } else if (shape === 'whiteout') {
      newObj = new Rect({
        left,
        top,
        width: w,
        height: h,
        fill: st.whiteoutColor,
        strokeWidth: 0,
        selectable: false,
        evented: false,
      }) as CustomFabricObject
      newObj.customType = 'whiteout'
    }

    if (newObj) {
      fc.add(newObj)
      drawingRef.current.obj = newObj
    }
    fc.renderAll()
  }, [unstamp])

  /* ── MOUSE UP (finalise shape, text edit focus, or eraser) ─ */
  const onMouseUp = useCallback(() => {
    const fc = fabricRef.current
    if (!fc) return

    // Enter editing cleanly AFTER Fabric finishes mouse:up cycle
    if (pendingAddTextRef.current) {
      const targetText = pendingAddTextRef.current
      pendingAddTextRef.current = null
      const wasAddText = useToolStore.getState().activeTool === 'add-text'
      setTimeout(() => {
        if (wasAddText) {
          setActiveTool('pointer')
        }
        fc.setActiveObject(targetText)
        targetText.enterEditing()
        if (targetText.text === 'Type here') {
          targetText.selectAll()
        }
        fc.renderAll()
      }, 20)
    }

    if (eraserDragRef.current.isDown) {
      const erased = [...eraserDragRef.current.erased]
      eraserDragRef.current = { isDown: false, erased: [] }
      if (erased.length > 0) {
        push({
          id: crypto.randomUUID(),
          description: `Erase ${erased.length} item(s)`,
          undo: () => {
            erased.forEach((o) => {
              fc.add(o)
              stamp(o, o.customType ?? o.type ?? 'unknown')
            })
            fc.renderAll()
          },
          redo: () => {
            erased.forEach((o) => {
              fc.remove(o)
              unstamp(o)
            })
            fc.discardActiveObject()
            fc.renderAll()
          },
        })
      }
      return
    }

    if (!drawingRef.current.isDown) return
    const { shape, obj } = drawingRef.current
    drawingRef.current.isDown = false
    drawingRef.current.obj = null

    if (!obj || !shape) return

    // Ignore accidental zero-size clicks
    const bw = obj.width ?? 0
    const bh = obj.height ?? 0
    if (bw < 3 && bh < 3) {
      fc.remove(obj)
      fc.renderAll()
      return
    }

    obj.set({ selectable: true, evented: true })
    obj.setCoords()
    fc.renderAll()

    const placed = obj as CustomFabricObject
    const type = placed.customType ?? shape
    stamp(placed, type)

    const st = useToolStore.getState()
    if (type === 'whiteout' && st.whiteoutAutoText) {
      const boxLeft = (placed.left ?? 0) + 3
      const boxTop = (placed.top ?? 0) + 2
      const boxHeight = (placed.height ?? 20) * (placed.scaleY ?? 1)
      const text = new IText('Type here', {
        left: boxLeft,
        top: boxTop,
        fontSize: Math.min(st.textFontSize, Math.max(10, Math.round(boxHeight * 0.72))),
        fill: st.textColor,
        fontFamily: st.textFontFamily,
        fontWeight: st.textBold ? 'bold' : 'normal',
        fontStyle: st.textItalic ? 'italic' : 'normal',
        underline: st.textUnderline,
        editable: true,
        selectable: true,
        evented: true,
      }) as CustomFabricObject
      text.customType = 'i-text'
      fc.add(text)
      stamp(text, 'i-text')
      fc.setActiveObject(text)
      syncSelectionProps(fc, [text])
      setActiveTool('pointer')
      setTimeout(() => {
        (text as IText).enterEditing()
        ;(text as IText).selectAll()
        fc.renderAll()
      }, 20)

      push({
        id: crypto.randomUUID(),
        description: 'Whiteout and add text',
        undo: () => {
          fc.remove(text)
          fc.remove(placed)
          unstamp(text)
          unstamp(placed)
          fc.discardActiveObject()
          fc.renderAll()
        },
        redo: () => {
          fc.add(placed)
          fc.add(text)
          stamp(placed, type)
          stamp(text, 'i-text')
          fc.renderAll()
        },
      })
      return
    }

    setActiveTool('pointer')
    fc.setActiveObject(placed)

    push({
      id: crypto.randomUUID(),
      description: `Add ${shape}`,
      undo: () => {
        fc.remove(placed)
        unstamp(placed)
        fc.discardActiveObject()
        fc.renderAll()
      },
      redo: () => {
        fc.add(placed)
        stamp(placed, type)
        fc.renderAll()
      },
    })
  }, [push, stamp, unstamp, setActiveTool, syncSelectionProps])

  /* ── PATH CREATED (freehand) ─────────────────────────────── */
  const onPathCreated = useCallback((e: { path: FabricObject }) => {
    const fc = fabricRef.current
    if (!fc) return
    const path = e.path as CustomFabricObject
    path.set({
      selectable: true,
      evented: true,
      opacity: drawingOpacity,
    })
    path.customType = 'path'
    stamp(path, 'path')
    push({
      id: crypto.randomUUID(),
      description: 'Freehand draw',
      undo: () => {
        fc.remove(path)
        unstamp(path)
        fc.discardActiveObject()
        fc.renderAll()
      },
      redo: () => {
        fc.add(path)
        stamp(path, 'path')
        fc.renderAll()
      },
    })
  }, [push, stamp, unstamp, drawingOpacity])

  /* ── attach events ───────────────────────────────────────── */
  useEffect(() => {
    const fc = fabricRef.current
    if (!fc) return
    fc.on('mouse:down', onMouseDown)
    fc.on('mouse:move', onMouseMove)
    fc.on('mouse:up', onMouseUp)
    fc.on('path:created', onPathCreated as (e: unknown) => void)
    return () => {
      fc.off('mouse:down', onMouseDown)
      fc.off('mouse:move', onMouseMove)
      fc.off('mouse:up', onMouseUp)
      fc.off('path:created', onPathCreated as (e: unknown) => void)
    }
  }, [onMouseDown, onMouseMove, onMouseUp, onPathCreated])

  /* ── cleanup file input ──────────────────────────────────── */
  useEffect(() => () => {
    if (fileInputRef.current) {
      document.body.removeChild(fileInputRef.current)
      fileInputRef.current = null
    }
  }, [])

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 10 }}>
      <canvas
        ref={canvasElRef}
        style={{ display: 'block' }}
      />
    </div>
  )
}
