// Hit-testing: given world-space coordinates, figure out which node, edge,
// or connection handle a point lands on. Pure functions operating on plain
// data, no Canvas/DOM — this is what the interaction layer calls on every
// mousedown/mousemove, and what the tests exercise directly.

import type { FlowNode, FlowEdge, NodeHandle, Point } from './types';
import { distance, distanceToBezier } from './geometry';

export function isPointInNode(px: number, py: number, node: FlowNode): boolean {
  return px >= node.x && px <= node.x + node.width && py >= node.y && py <= node.y + node.height;
}

/** Topmost (last-drawn) node under the point, or null. */
export function findNodeAtPoint(nodes: FlowNode[], px: number, py: number): FlowNode | null {
  for (let i = nodes.length - 1; i >= 0; i--) {
    if (isPointInNode(px, py, nodes[i])) return nodes[i];
  }
  return null;
}

/** The four connection handles on a node's border midpoints. */
export function getNodeHandles(node: FlowNode): NodeHandle[] {
  return [
    { nodeId: node.id, side: 'top', x: node.x + node.width / 2, y: node.y },
    { nodeId: node.id, side: 'right', x: node.x + node.width, y: node.y + node.height / 2 },
    { nodeId: node.id, side: 'bottom', x: node.x + node.width / 2, y: node.y + node.height },
    { nodeId: node.id, side: 'left', x: node.x, y: node.y + node.height / 2 },
  ];
}

/** Nearest handle within `radius` of the point, topmost node first, or null. */
export function findHandleAtPoint(
  nodes: FlowNode[],
  px: number,
  py: number,
  radius: number
): NodeHandle | null {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const handles = getNodeHandles(nodes[i]);
    for (const handle of handles) {
      if (distance(px, py, handle.x, handle.y) <= radius) return handle;
    }
  }
  return null;
}

/**
 * Point where the ray from a node's center toward (towardX, towardY) crosses
 * the node's rectangular border. Used to anchor edges to the border facing
 * the other node, rather than always the same fixed side.
 */
export function intersectRectFromCenter(node: FlowNode, towardX: number, towardY: number): Point {
  const cx = node.x + node.width / 2;
  const cy = node.y + node.height / 2;
  const dx = towardX - cx;
  const dy = towardY - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const halfW = node.width / 2;
  const halfH = node.height / 2;
  const scaleX = dx !== 0 ? halfW / Math.abs(dx) : Infinity;
  const scaleY = dy !== 0 ? halfH / Math.abs(dy) : Infinity;
  const scale = Math.min(scaleX, scaleY);
  return { x: cx + dx * scale, y: cy + dy * scale };
}

export interface EdgeAnchors {
  start: Point;
  end: Point;
  c1: Point;
  c2: Point;
}

/**
 * Bezier anchor/control points for the curve connecting two nodes. Anchors
 * are recomputed from current node positions every call — edges don't store
 * their own geometry, so dragging a node keeps everything consistent.
 */
export function getEdgeAnchors(source: FlowNode, target: FlowNode): EdgeAnchors {
  const sourceCenter = { x: source.x + source.width / 2, y: source.y + source.height / 2 };
  const targetCenter = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
  const start = intersectRectFromCenter(source, targetCenter.x, targetCenter.y);
  const end = intersectRectFromCenter(target, sourceCenter.x, sourceCenter.y);
  const dx = end.x - start.x;
  const c1 = { x: start.x + dx * 0.5, y: start.y };
  const c2 = { x: end.x - dx * 0.5, y: end.y };
  return { start, end, c1, c2 };
}

/** Topmost edge whose bezier curve passes within `threshold` of the point. */
export function findEdgeAtPoint(
  edges: FlowEdge[],
  nodes: FlowNode[],
  px: number,
  py: number,
  threshold: number
): FlowEdge | null {
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  for (let i = edges.length - 1; i >= 0; i--) {
    const edge = edges[i];
    const source = nodeById.get(edge.sourceId);
    const target = nodeById.get(edge.targetId);
    if (!source || !target) continue;
    const { start, end, c1, c2 } = getEdgeAnchors(source, target);
    const d = distanceToBezier(px, py, start, c1, c2, end);
    if (d <= threshold) return edge;
  }
  return null;
}
