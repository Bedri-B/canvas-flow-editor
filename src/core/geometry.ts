// Coordinate transforms and geometric primitives. Pure functions, no DOM.
// This is the module that has to be correct for pan/zoom + hit-testing to
// agree with what's actually drawn on screen.

import type { Point, Viewport } from './types';

/** Convert a point in screen (CSS pixel) space to world space. */
export function screenToWorld(screenX: number, screenY: number, viewport: Viewport): Point {
  return {
    x: (screenX - viewport.panX) / viewport.zoom,
    y: (screenY - viewport.panY) / viewport.zoom,
  };
}

/** Convert a point in world space to screen (CSS pixel) space. */
export function worldToScreen(worldX: number, worldY: number, viewport: Viewport): Point {
  return {
    x: worldX * viewport.zoom + viewport.panX,
    y: worldY * viewport.zoom + viewport.panY,
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

/**
 * Zoom the viewport by `zoomFactor`, keeping the world point currently under
 * (screenX, screenY) fixed on screen — the standard "zoom toward cursor"
 * behavior. Returns a new viewport; does not mutate the input.
 */
export function zoomAtPoint(
  viewport: Viewport,
  screenX: number,
  screenY: number,
  zoomFactor: number,
  minZoom = MIN_ZOOM,
  maxZoom = MAX_ZOOM
): Viewport {
  const newZoom = clamp(viewport.zoom * zoomFactor, minZoom, maxZoom);
  if (newZoom === viewport.zoom) return viewport;
  const worldPoint = screenToWorld(screenX, screenY, viewport);
  return {
    zoom: newZoom,
    panX: screenX - worldPoint.x * newZoom,
    panY: screenY - worldPoint.y * newZoom,
  };
}

export function distance(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

/** Shortest distance from point (px,py) to the line segment (x1,y1)-(x2,y2). */
export function distanceToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return distance(px, py, x1, y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lengthSq;
  t = clamp(t, 0, 1);
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return distance(px, py, projX, projY);
}

/** Point at parameter t (0..1) along a cubic bezier defined by 4 control points. */
export function bezierPoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const mt = 1 - t;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * t;
  const c = 3 * mt * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

/**
 * Approximate shortest distance from a point to a cubic bezier curve by
 * sampling the curve into segments and taking the minimum point-to-segment
 * distance. Good enough for hit-testing at typical node scales.
 */
export function distanceToBezier(
  px: number,
  py: number,
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  samples = 24
): number {
  let minDist = Infinity;
  let prev = p0;
  for (let i = 1; i <= samples; i++) {
    const t = i / samples;
    const pt = bezierPoint(p0, p1, p2, p3, t);
    const d = distanceToSegment(px, py, prev.x, prev.y, pt.x, pt.y);
    if (d < minDist) minDist = d;
    prev = pt;
  }
  return minDist;
}
