import { describe, expect, it } from 'vitest';
import {
  findEdgeAtPoint,
  findHandleAtPoint,
  findNodeAtPoint,
  getEdgeAnchors,
  getNodeHandles,
  intersectRectFromCenter,
  isPointInNode,
} from '../core/hitTest';
import type { FlowEdge, FlowNode } from '../core/types';

function node(id: string, x: number, y: number, width = 100, height = 50): FlowNode {
  return { id, x, y, width, height, label: id };
}

describe('isPointInNode / findNodeAtPoint', () => {
  it('reports points inside vs. outside the node rectangle, including the exact border', () => {
    const n = node('a', 0, 0, 100, 50);
    expect(isPointInNode(50, 25, n)).toBe(true); // center
    expect(isPointInNode(0, 0, n)).toBe(true); // top-left corner (inclusive)
    expect(isPointInNode(100, 50, n)).toBe(true); // bottom-right corner (inclusive)
    expect(isPointInNode(101, 25, n)).toBe(false);
    expect(isPointInNode(50, -1, n)).toBe(false);
  });

  it('returns the topmost (last in draw order) node when nodes overlap, and null when none match', () => {
    const bottom = node('bottom', 0, 0, 100, 100);
    const top = node('top', 20, 20, 100, 100);
    const found = findNodeAtPoint([bottom, top], 60, 60);
    expect(found?.id).toBe('top');

    expect(findNodeAtPoint([bottom, top], 500, 500)).toBeNull();
  });
});

describe('node connection handles', () => {
  it('places the four handles at the midpoints of each border', () => {
    const n = node('a', 0, 0, 100, 40);
    const handles = getNodeHandles(n);
    expect(handles).toEqual([
      { nodeId: 'a', side: 'top', x: 50, y: 0 },
      { nodeId: 'a', side: 'right', x: 100, y: 20 },
      { nodeId: 'a', side: 'bottom', x: 50, y: 40 },
      { nodeId: 'a', side: 'left', x: 0, y: 20 },
    ]);
  });

  it('finds a handle within the hit radius and returns null just outside it', () => {
    const n = node('a', 0, 0, 100, 40); // right handle at (100, 20)
    const nodes = [n];
    expect(findHandleAtPoint(nodes, 104, 20, 6)?.side).toBe('right');
    expect(findHandleAtPoint(nodes, 200, 20, 6)).toBeNull();
  });
});

describe('intersectRectFromCenter', () => {
  it('projects onto the correct border depending on the target direction', () => {
    const n = node('a', 0, 0, 100, 40); // center (50, 20)
    const towardRight = intersectRectFromCenter(n, 1000, 20);
    expect(towardRight.x).toBeCloseTo(100, 9);
    expect(towardRight.y).toBeCloseTo(20, 9);

    const towardBottom = intersectRectFromCenter(n, 50, 1000);
    expect(towardBottom.x).toBeCloseTo(50, 9);
    expect(towardBottom.y).toBeCloseTo(40, 9);
  });
});

describe('edge geometry + hit-testing', () => {
  const source = node('src', 0, 0, 100, 50); // center (50, 25)
  const target = node('tgt', 400, 0, 100, 50); // center (450, 25)
  const edge: FlowEdge = { id: 'e1', sourceId: 'src', targetId: 'tgt' };

  it('anchors the edge on the borders facing each other, not the node centers', () => {
    const { start, end } = getEdgeAnchors(source, target);
    expect(start.x).toBeCloseTo(100, 9); // right border of source
    expect(end.x).toBeCloseTo(400, 9); // left border of target
  });

  it('finds the edge for a point on its bezier curve and returns null far away from it', () => {
    const nodes = [source, target];
    const { start, c1, c2, end } = getEdgeAnchors(source, target);
    const midpointX = (start.x + end.x) / 2;
    void c1;
    void c2;

    const hit = findEdgeAtPoint([edge], nodes, midpointX, 25, 10);
    expect(hit?.id).toBe('e1');

    const miss = findEdgeAtPoint([edge], nodes, midpointX, 500, 10);
    expect(miss).toBeNull();
  });

  it('ignores edges that reference a missing node instead of throwing', () => {
    const danglingEdge: FlowEdge = { id: 'e2', sourceId: 'src', targetId: 'ghost' };
    const hit = findEdgeAtPoint([danglingEdge], [source], 50, 25, 1000);
    expect(hit).toBeNull();
  });
});
