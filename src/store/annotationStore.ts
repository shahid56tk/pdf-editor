import { create } from 'zustand'
import { subscribeWithSelector } from 'zustand/middleware'

export interface SerializedAnnotation {
  id: string
  type: string
  pageNumber: number
  fabricJSON: Record<string, unknown>
}

export interface ReplaceTextPayload {
  left: number
  top: number
  width: number
  height: number
  oldText: string
  newText: string
  fontSize: number
  fontFamily: string
}

export type PageReplaceHandler = (payload: ReplaceTextPayload) => void

export interface AnnotationState {
  annotations: Map<number, SerializedAnnotation[]>
  pageControllers: Map<number, PageReplaceHandler>
  addAnnotation: (pageNumber: number, annotation: Omit<SerializedAnnotation, 'id' | 'pageNumber'>, existingId?: string) => string
  removeAnnotation: (pageNumber: number, annotationId: string) => void
  updateAnnotation: (pageNumber: number, annotationId: string, fabricJSON: Record<string, unknown>) => void
  getAnnotationsForPage: (pageNumber: number) => SerializedAnnotation[]
  registerPageController: (pageNumber: number, handler: PageReplaceHandler | null) => void
  replaceTextOnPage: (pageNumber: number, payload: ReplaceTextPayload) => boolean
  clearPage: (pageNumber: number) => void
  clearAll: () => void
}

export const useAnnotationStore = create<AnnotationState>()(
  subscribeWithSelector((set, get) => ({
    annotations: new Map(),
    pageControllers: new Map(),

    addAnnotation: (pageNumber, annotation, existingId) => {
      const id = existingId || crypto.randomUUID()
      const full: SerializedAnnotation = { ...annotation, id, pageNumber }
      set((state) => {
        const next = new Map(state.annotations)
        const existing = next.get(pageNumber) ?? []
        if (existing.some((a) => a.id === id)) {
          next.set(pageNumber, existing.map((a) => (a.id === id ? full : a)))
        } else {
          next.set(pageNumber, [...existing, full])
        }
        return { annotations: next }
      })
      return id
    },

    removeAnnotation: (pageNumber, annotationId) => {
      set((state) => {
        const next = new Map(state.annotations)
        const existing = next.get(pageNumber) ?? []
        next.set(pageNumber, existing.filter((a) => a.id !== annotationId))
        return { annotations: next }
      })
    },

    updateAnnotation: (pageNumber, annotationId, fabricJSON) => {
      set((state) => {
        const next = new Map(state.annotations)
        const existing = next.get(pageNumber) ?? []
        next.set(pageNumber, existing.map((a) => (a.id === annotationId ? { ...a, fabricJSON } : a)))
        return { annotations: next }
      })
    },

    getAnnotationsForPage: (pageNumber) => {
      return get().annotations.get(pageNumber) ?? []
    },

    registerPageController: (pageNumber, handler) => {
      const next = new Map(get().pageControllers)
      if (handler) next.set(pageNumber, handler)
      else next.delete(pageNumber)
      set({ pageControllers: next })
    },

    replaceTextOnPage: (pageNumber, payload) => {
      const handler = get().pageControllers.get(pageNumber)
      if (handler) {
        handler(payload)
        return true
      }
      return false
    },

    clearPage: (pageNumber) => {
      set((state) => {
        const next = new Map(state.annotations)
        next.delete(pageNumber)
        return { annotations: next }
      })
    },

    clearAll: () => set({ annotations: new Map(), pageControllers: new Map() }),
  }))
)
