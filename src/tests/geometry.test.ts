import { describe, expect, it } from 'vitest';
import {
  bezierPoint,
  distanceToBezier,
  distanceToSegment,
  screenToWorld,
  worldToScreen,
  zoomAtPoint,
} from '../core/geometry';
import type { Viewport } from '../core/types';

describe('screenToWorld / worldToScreen', () => {
  it('are exact inverses of each other under an arbitrary pan + zoom', () => {
    const viewport: Viewport = { panX: 120, panY: -40, zoom: 1.75 };
    const worldPoint = { x: 333, y: -87 };

    const screenPoint = worldToScreen(worldPoint.x, worldPoint.y, viewport);
    const back = screenToWorld(screenPoint.x, screenPoint.y, viewport);

    expect(back.x).toBeCloseTo(worldPoint.x, 9);
    expect(back.y).toBeCloseTo(worldPoint.y, 9);
  });

  it('is the identity transform when pan is zero and zoom is 1', () => {
    const viewport: Viewport = { panX: 0, panY: 0, zoom: 1 };
    expect(screenToWorld(50, 75, viewport)).toEqual({ x: 50, y: 75 });
    expect(worldToScreen(50, 75, viewport)).toEqual({ x: 50, y: 75 });
  });
});

describe('zoomAtPoint', () => {
  it('keeps the world point under the cursor fixed on screen after zooming', () => {
    const viewport: Viewport = { panX: 10, panY: 20, zoom: 1 };
    const cursor = { x: 300, y: 200 };
    const worldUnderCursorBefore = screenToWorld(cursor.x, cursor.y, viewport);

    const zoomedIn = zoomAtPoint(viewport, cursor.x, cursor.y, 1.5);
    const worldUnderCursorAfter = screenToWorld(cursor.x, cursor.y, zoomedIn);

    expect(zoomedIn.zoom).toBeCloseTo(1.5, 9);
    expect(worldUnderCursorAfter.x).toBeCloseTo(worldUnderCursorBefore.x, 9);
    expect(worldUnderCursorAfter.y).toBeCloseTo(worldUnderCursorBefore.y, 9);
  });

  it('clamps zoom to the configured min/max range', () => {
    const viewport: Viewport = { panX: 0, panY: 0, zoom: 1 };
    const zoomedOutFar = zoomAtPoint(viewport, 0, 0, 0.0001, 0.1, 4);
    const zoomedInFar = zoomAtPoint(viewport, 0, 0, 10000, 0.1, 4);

    expect(zoomedOutFar.zoom).toBe(0.1);
    expect(zoomedInFar.zoom).toBe(4);
  });
});

describe('distanceToSegment', () => {
  it('returns the perpendicular distance when the projection falls on the segment', () => {
    // horizontal segment from (0,0) to (10,0); point directly above its midpoint
    const d = distanceToSegment(5, 4, 0, 0, 10, 0);
    expect(d).toBeCloseTo(4, 9);
  });

  it('clamps to the nearest endpoint distance when the projection falls outside the segment', () => {
    const d = distanceToSegment(20, 0, 0, 0, 10, 0);
    expect(d).toBeCloseTo(10, 9); // distance to the (10,0) endpoint, not an extrapolated projection
  });
});

describe('bezier math', () => {
  it('bezierPoint returns p0 at t=0 and p3 at t=1', () => {
    const p0 = { x: 0, y: 0 };
    const p1 = { x: 10, y: 50 };
    const p2 = { x: 40, y: 50 };
    const p3 = { x: 50, y: 0 };

    expect(bezierPoint(p0, p1, p2, p3, 0)).toEqual(p0);
    expect(bezierPoint(p0, p1, p2, p3, 1)).toEqual(p3);
  });

  it('distanceToBezier is ~0 for a point sampled on the curve and large for a distant point', () => {
    const p0 = { x: 0, y: 0 };
    const p1 = { x: 0, y: 60 };
    const p2 = { x: 100, y: 60 };
    const p3 = { x: 100, y: 0 };

    const onCurve = bezierPoint(p0, p1, p2, p3, 0.42);
    const dOnCurve = distanceToBezier(onCurve.x, onCurve.y, p0, p1, p2, p3);
    const dFar = distanceToBezier(-500, 500, p0, p1, p2, p3);

    expect(dOnCurve).toBeLessThan(0.5);
    expect(dFar).toBeGreaterThan(400);
  });
});
