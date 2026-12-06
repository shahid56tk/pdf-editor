import { create } from 'zustand'
import { subscribeWithSelector } from 'zustand/middleware'
import type { PDFDocumentProxy } from 'pdfjs-dist'

export interface PageInfo {
  pageNumber: number
  width: number
  height: number
  rotation: number
}

export interface DocumentState {
  // Document
  pdfDocument: PDFDocumentProxy | null
  fileName: string
  fileSize: number
  isPasswordProtected: boolean
  isLoading: boolean
  loadError: string | null

  // Pages
  pageCount: number
  pages: PageInfo[]
  currentPage: number

  // View
  zoom: number
  fitMode: 'none' | 'width' | 'page'

  // Actions
  setDocument: (doc: PDFDocumentProxy, fileName: string, fileSize: number, pages: PageInfo[]) => void
  clearDocument: () => void
  setLoading: (loading: boolean) => void
  setLoadError: (error: string | null) => void
  setCurrentPage: (page: number) => void
  setZoom: (zoom: number, keepFitMode?: boolean) => void
  setFitMode: (mode: 'none' | 'width' | 'page') => void
  updatePageRotation: (pageNumber: number, rotation: number) => void
}

export const useDocumentStore = create<DocumentState>()(
  subscribeWithSelector((set) => ({
    pdfDocument: null,
    fileName: '',
    fileSize: 0,
    isPasswordProtected: false,
    isLoading: false,
    loadError: null,

    pageCount: 0,
    pages: [],
    currentPage: 1,

    zoom: 1.0,
    fitMode: 'width',

    setDocument: (doc, fileName, fileSize, pages) =>
      set({
        pdfDocument: doc,
        fileName,
        fileSize,
        pages,
        pageCount: pages.length,
        currentPage: 1,
        loadError: null,
        isLoading: false,
      }),

    clearDocument: () =>
      set({
        pdfDocument: null,
        fileName: '',
        fileSize: 0,
        pages: [],
        pageCount: 0,
        currentPage: 1,
        zoom: 1.0,
        fitMode: 'width',
        loadError: null,
      }),

    setLoading: (loading) => set({ isLoading: loading }),
    setLoadError: (error) => set({ loadError: error, isLoading: false }),
    setCurrentPage: (page) => set({ currentPage: page }),
    setZoom: (zoom, keepFitMode = false) =>
      set((state) => ({
        zoom: Math.max(0.25, Math.min(4.0, zoom)),
        fitMode: keepFitMode ? state.fitMode : 'none',
      })),
    setFitMode: (mode) => set({ fitMode: mode }),

    updatePageRotation: (pageNumber, rotation) =>
      set((state) => ({
        pages: state.pages.map((p) =>
          p.pageNumber === pageNumber ? { ...p, rotation: rotation % 360 } : p
        ),
      })),
  }))
)
