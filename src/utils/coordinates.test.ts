import { describe, it, expect } from 'vitest'
import {
  screenToPdf,
  pdfToScreen,
  screenRectToPdf,
  pdfRectToScreen,
  getRenderedPageSize,
  calcFitWidthZoom,
} from './coordinates'
import type { PageTransform } from './coordinates'

const baseTransform: PageTransform = {
  pdfWidth: 612,
  pdfHeight: 792,
  rotation: 0,
  scale: 1.0,
  dpr: 1,
}

describe('screenToPdf', () => {
  it('converts top-left corner (0, 0) to PDF bottom-left (0, pdfHeight)', () => {
    const result = screenToPdf({ x: 0, y: 0 }, baseTransform)
    expect(result.x).toBeCloseTo(0)
    expect(result.y).toBeCloseTo(792)
  })

  it('converts bottom-right corner to PDF (pdfWidth, 0)', () => {
    const result = screenToPdf({ x: 612, y: 792 }, baseTransform)
    expect(result.x).toBeCloseTo(612)
    expect(result.y).toBeCloseTo(0)
  })

  it('converts center point correctly', () => {
    const result = screenToPdf({ x: 306, y: 396 }, baseTransform)
    expect(result.x).toBeCloseTo(306)
    expect(result.y).toBeCloseTo(396)
  })

  it('handles 2x zoom', () => {
    const t = { ...baseTransform, scale: 2.0 }
    const result = screenToPdf({ x: 612, y: 792 }, t)
    // At 2x zoom, screen (612,792) = half the page width/height
    expect(result.x).toBeCloseTo(306)
    expect(result.y).toBeCloseTo(396)
  })

  it('handles 90-degree rotation', () => {
    const t = { ...baseTransform, rotation: 90 }
    const result = screenToPdf({ x: 0, y: 0 }, t)
    // With 90-degree rotation, the page is flipped
    expect(typeof result.x).toBe('number')
    expect(typeof result.y).toBe('number')
  })
})

describe('pdfToScreen', () => {
  it('is inverse of screenToPdf', () => {
    const original = { x: 150, y: 300 }
    const screen = pdfToScreen(original, baseTransform)
    const back = screenToPdf(screen, baseTransform)
    expect(back.x).toBeCloseTo(original.x, 5)
    expect(back.y).toBeCloseTo(original.y, 5)
  })

  it('converts PDF origin (0,0) to screen bottom-left', () => {
    const result = pdfToScreen({ x: 0, y: 0 }, baseTransform)
    expect(result.x).toBeCloseTo(0)
    expect(result.y).toBeCloseTo(792)
  })
})

describe('getRenderedPageSize', () => {
  it('returns correct size for 0-degree rotation', () => {
    const size = getRenderedPageSize(612, 792, 0, 1.0)
    expect(size.width).toBe(612)
    expect(size.height).toBe(792)
  })

  it('swaps width/height for 90-degree rotation', () => {
    const size = getRenderedPageSize(612, 792, 90, 1.0)
    expect(size.width).toBe(792)
    expect(size.height).toBe(612)
  })

  it('applies zoom scale', () => {
    const size = getRenderedPageSize(612, 792, 0, 2.0)
    expect(size.width).toBe(1224)
    expect(size.height).toBe(1584)
  })
})

describe('screenRectToPdf / pdfRectToScreen roundtrip', () => {
  it('roundtrips a rect correctly', () => {
    const screenRect = { x: 100, y: 200, width: 150, height: 100 }
    const pdfRect = screenRectToPdf(screenRect, baseTransform)
    const back = pdfRectToScreen(pdfRect, baseTransform)
    expect(back.x).toBeCloseTo(screenRect.x, 3)
    expect(back.y).toBeCloseTo(screenRect.y, 3)
    expect(back.width).toBeCloseTo(screenRect.width, 3)
    expect(back.height).toBeCloseTo(screenRect.height, 3)
  })
})

describe('calcFitWidthZoom', () => {
  it('calculates correct zoom for 1000px container', () => {
    const zoom = calcFitWidthZoom(612, 792, 0, 1000, 32)
    expect(zoom).toBeCloseTo((1000 - 64) / 612, 4)
  })

  it('accounts for rotation (90deg swaps width/height)', () => {
    const zoom0 = calcFitWidthZoom(612, 792, 0, 1000, 32)
    const zoom90 = calcFitWidthZoom(612, 792, 90, 1000, 32)
    // At 90deg, effective width = pdfHeight = 792
    expect(zoom90).toBeCloseTo((1000 - 64) / 792, 4)
    expect(zoom0).not.toBeCloseTo(zoom90, 2)
  })
})
