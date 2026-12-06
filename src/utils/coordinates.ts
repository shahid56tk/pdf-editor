/**
 * Coordinate conversion utilities between screen space and PDF user space.
 *
 * PDF coordinate system: origin at bottom-left, Y increases upward, 72 DPI units.
 * Screen coordinate system: origin at top-left, Y increases downward, CSS pixels.
 *
 * We must account for:
 *   - Page scale (zoom)
 *   - Device pixel ratio (DPR) for canvas rendering
 *   - Page rotation (0, 90, 180, 270 degrees)
 *   - CropBox offset
 */

export interface Point {
  x: number
  y: number
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface PdfRect {
  left: number
  bottom: number
  right: number
  top: number
}

export interface PageTransform {
  /** Width of the page in PDF user units (before rotation) */
  pdfWidth: number
  /** Height of the page in PDF user units (before rotation) */
  pdfHeight: number
  /** Current rotation in degrees (0, 90, 180, 270) */
  rotation: number
  /** Current zoom scale */
  scale: number
  /** Device pixel ratio */
  dpr: number
}

/**
 * Convert screen (CSS pixel) coordinates to PDF user space coordinates.
 * screenPoint is relative to the top-left of the rendered page container.
 */
export function screenToPdf(screenPoint: Point, transform: PageTransform): Point {
  const { pdfWidth, pdfHeight, rotation, scale } = transform

  // Normalize to [0,1] range based on rendered size
  const renderedWidth = rotation % 180 === 0 ? pdfWidth * scale : pdfHeight * scale
  const renderedHeight = rotation % 180 === 0 ? pdfHeight * scale : pdfWidth * scale

  const nx = screenPoint.x / renderedWidth
  const ny = screenPoint.y / renderedHeight

  let pdfX: number
  let pdfY: number

  switch (rotation) {
    case 0:
      pdfX = nx * pdfWidth
      pdfY = (1 - ny) * pdfHeight
      break
    case 90:
      pdfX = ny * pdfWidth
      pdfY = nx * pdfHeight
      break
    case 180:
      pdfX = (1 - nx) * pdfWidth
      pdfY = ny * pdfHeight
      break
    case 270:
      pdfX = (1 - ny) * pdfWidth
      pdfY = (1 - nx) * pdfHeight
      break
    default:
      pdfX = nx * pdfWidth
      pdfY = (1 - ny) * pdfHeight
  }

  return { x: pdfX, y: pdfY }
}

/**
 * Convert PDF user space coordinates to screen (CSS pixel) coordinates.
 * Result is relative to the top-left of the rendered page container.
 */
export function pdfToScreen(pdfPoint: Point, transform: PageTransform): Point {
  const { pdfWidth, pdfHeight, rotation, scale } = transform

  const nx = pdfPoint.x / pdfWidth
  const ny = pdfPoint.y / pdfHeight

  let screenX: number
  let screenY: number

  const renderedWidth = rotation % 180 === 0 ? pdfWidth * scale : pdfHeight * scale
  const renderedHeight = rotation % 180 === 0 ? pdfHeight * scale : pdfWidth * scale

  switch (rotation) {
    case 0:
      screenX = nx * renderedWidth
      screenY = (1 - ny) * renderedHeight
      break
    case 90:
      screenX = ny * renderedWidth
      screenY = nx * renderedHeight
      break
    case 180:
      screenX = (1 - nx) * renderedWidth
      screenY = ny * renderedHeight
      break
    case 270:
      screenX = (1 - ny) * renderedWidth
      screenY = (1 - nx) * renderedHeight
      break
    default:
      screenX = nx * renderedWidth
      screenY = (1 - ny) * renderedHeight
  }

  return { x: screenX, y: screenY }
}

/**
 * Convert a screen-space rect to a PDF user-space rect (bottom-left origin).
 */
export function screenRectToPdf(screenRect: Rect, transform: PageTransform): PdfRect {
  const topLeft = screenToPdf({ x: screenRect.x, y: screenRect.y }, transform)
  const bottomRight = screenToPdf(
    { x: screenRect.x + screenRect.width, y: screenRect.y + screenRect.height },
    transform
  )
  return {
    left: Math.min(topLeft.x, bottomRight.x),
    bottom: Math.min(topLeft.y, bottomRight.y),
    right: Math.max(topLeft.x, bottomRight.x),
    top: Math.max(topLeft.y, bottomRight.y),
  }
}

/**
 * Convert a PDF user-space rect to a screen-space rect (top-left origin).
 */
export function pdfRectToScreen(pdfRect: PdfRect, transform: PageTransform): Rect {
  const topLeft = pdfToScreen({ x: pdfRect.left, y: pdfRect.top }, transform)
  const bottomRight = pdfToScreen({ x: pdfRect.right, y: pdfRect.bottom }, transform)
  return {
    x: Math.min(topLeft.x, bottomRight.x),
    y: Math.min(topLeft.y, bottomRight.y),
    width: Math.abs(bottomRight.x - topLeft.x),
    height: Math.abs(bottomRight.y - topLeft.y),
  }
}

/**
 * Get the rendered page dimensions in CSS pixels (accounting for rotation).
 */
export function getRenderedPageSize(
  pdfWidth: number,
  pdfHeight: number,
  rotation: number,
  scale: number
): { width: number; height: number } {
  if (rotation % 180 === 0) {
    return { width: pdfWidth * scale, height: pdfHeight * scale }
  } else {
    return { width: pdfHeight * scale, height: pdfWidth * scale }
  }
}

/**
 * Clamp zoom between min and max.
 */
export function clampZoom(zoom: number, min = 0.25, max = 4.0): number {
  return Math.max(min, Math.min(max, zoom))
}

/**
 * Calculate fit-width zoom for a page given the available container width.
 */
export function calcFitWidthZoom(
  pdfWidth: number,
  pdfHeight: number,
  rotation: number,
  containerWidth: number,
  padding = 32
): number {
  const effectiveWidth = rotation % 180 === 0 ? pdfWidth : pdfHeight
  return (containerWidth - padding * 2) / effectiveWidth
}

/**
 * Calculate fit-page zoom for a page given the available container dimensions.
 */
export function calcFitPageZoom(
  pdfWidth: number,
  pdfHeight: number,
  rotation: number,
  containerWidth: number,
  containerHeight: number,
  padding = 32
): number {
  const effectiveWidth = rotation % 180 === 0 ? pdfWidth : pdfHeight
  const effectiveHeight = rotation % 180 === 0 ? pdfHeight : pdfWidth
  const scaleW = (containerWidth - padding * 2) / effectiveWidth
  const scaleH = (containerHeight - padding * 2) / effectiveHeight
  return Math.min(scaleW, scaleH)
}
