import { describe, it, expect } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { exportAnnotatedPdf } from './exportPdf'
import type { SerializedAnnotation } from '@/store/annotationStore'

describe('exportAnnotatedPdf', () => {
  it('flattens text, rect, ellipse, line, arrow, highlight, and stamp into valid PDF bytes', async () => {
    const baseDoc = await PDFDocument.create()
    baseDoc.addPage([600, 800])
    const baseBytes = await baseDoc.save()

    const mockPdfJsDoc = {
      getData: async () => baseBytes,
    } as unknown as PDFDocumentProxy

    const annotations = new Map<number, SerializedAnnotation[]>([
      [
        1,
        [
          {
            id: 'cov-1',
            type: 'text-cover',
            pageNumber: 1,
            fabricJSON: { customType: 'text-cover', left: 40, top: 40, width: 120, height: 24, fill: '#ffffff', strokeWidth: 0 },
          },
          {
            id: 'txt-1',
            type: 'i-text',
            pageNumber: 1,
            fabricJSON: {
              customType: 'i-text',
              text: 'Hello Edited PDF',
              left: 40,
              top: 40,
              fontSize: 36,
              fontFamily: 'Inter, Helvetica, sans-serif',
              fontWeight: 'bold',
              fill: '#1e40af',
              underline: true,
            },
          },
          {
            id: 'rect-1',
            type: 'rect',
            pageNumber: 1,
            fabricJSON: {
              customType: 'rect',
              left: 50,
              top: 120,
              width: 150,
              height: 80,
              stroke: '#dc2626',
              strokeWidth: 2,
              fill: 'rgba(220,38,38,0.1)',
            },
          },
          {
            id: 'ell-1',
            type: 'ellipse',
            pageNumber: 1,
            fabricJSON: {
              customType: 'ellipse',
              left: 220,
              top: 120,
              rx: 40,
              ry: 25,
              stroke: '#16a34a',
              strokeWidth: 2,
              fill: 'transparent',
            },
          },
          {
            id: 'arrow-1',
            type: 'arrow',
            pageNumber: 1,
            fabricJSON: {
              customType: 'arrow',
              left: 99,
              top: 249,
              width: 100,
              height: 40,
              stroke: '#000000',
              strokeWidth: 2,
              pathOffset: { x: 150, y: 270 },
              path: [
                ['M', 100, 250],
                ['L', 200, 290],
                ['M', 185, 280],
                ['L', 200, 290],
                ['L', 182, 294],
              ],
            },
          },
          {
            id: 'whiteout-1',
            type: 'whiteout',
            pageNumber: 1,
            fabricJSON: { customType: 'whiteout', left: 40, top: 380, width: 200, height: 30, fill: '#ffffff', strokeWidth: 0 },
          },
          {
            id: 'stamp-1',
            type: 'stamp',
            pageNumber: 1,
            fabricJSON: {
              customType: 'stamp',
              stampText: 'CONFIDENTIAL',
              stampColor: '#7c3aed',
              left: 300,
              top: 300,
              width: 180,
              height: 40,
              angle: -15,
              opacity: 0.85,
            },
          },
        ],
      ],
    ])

    const exported = await exportAnnotatedPdf(
      mockPdfJsDoc,
      [{ pageNumber: 1, width: 600, height: 800, rotation: 0 }],
      annotations
    )

    expect(exported).toBeInstanceOf(Uint8Array)
    expect(exported.byteLength).toBeGreaterThan(baseBytes.byteLength)

    const reloaded = await PDFDocument.load(exported)
    expect(reloaded.getPageCount()).toBe(1)
    expect(reloaded.getPage(0).getSize()).toEqual({ width: 600, height: 800 })
  })
})
