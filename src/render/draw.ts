// Canvas rendering. This is the one layer allowed to touch
// CanvasRenderingContext2D directly — it reads plain data from src/core and
// paints it. Nothing here is unit tested (that's what the pure core modules
// are for); it's exercised by actually running the app.

import type { FlowEdge, FlowNode, GraphState, Selection, Viewport } from '../core/types';
import { bezierPoint } from '../core/geometry';
import { getEdgeAnchors, getNodeHandles } from '../core/hitTest';

const NODE_FILL = '#1c2740';
const NODE_FILL_SELECTED = '#233355';
const NODE_STROKE = '#3d5170';
const NODE_STROKE_SELECTED = '#5fb3ff';
const NODE_TEXT = '#e7edf5';
const NODE_RADIUS = 10;

const EDGE_COLOR = '#5c6b82';
const EDGE_COLOR_SELECTED = '#5fb3ff';
const ARROW_SIZE = 10;

const HANDLE_RADIUS = 4;
const HANDLE_FILL = '#8fa0ba';

const GRID_COLOR = 'rgba(143, 160, 186, 0.10)';
const GRID_SPACING = 32;

function pathRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Clear the full backing store. Call with device-pixel width/height. */
export function clearCanvas(ctx: CanvasRenderingContext2D, width: number, height: number) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.restore();
}

/**
 * Faint dot grid so panning/zooming has a visible reference frame. Drawn in
 * world space (must be called with the world transform already applied).
 */
export function drawGrid(
  ctx: CanvasRenderingContext2D,
  viewport: Viewport,
  canvasWidthCss: number,
  canvasHeightCss: number
) {
  const left = -viewport.panX / viewport.zoom;
  const top = -viewport.panY / viewport.zoom;
  const right = left + canvasWidthCss / viewport.zoom;
  const bottom = top + canvasHeightCss / viewport.zoom;

  const startX = Math.floor(left / GRID_SPACING) * GRID_SPACING;
  const startY = Math.floor(top / GRID_SPACING) * GRID_SPACING;

  ctx.save();
  ctx.fillStyle = GRID_COLOR;
  const dotRadius = Math.max(0.6, 1 / viewport.zoom);
  for (let x = startX; x <= right; x += GRID_SPACING) {
    for (let y = startY; y <= bottom; y += GRID_SPACING) {
      ctx.beginPath();
      ctx.arc(x, y, dotRadius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawArrowHead(ctx: CanvasRenderingContext2D, tipX: number, tipY: number, angle: number) {
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-ARROW_SIZE, -ARROW_SIZE * 0.55);
  ctx.lineTo(-ARROW_SIZE, ARROW_SIZE * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawEdge(
  ctx: CanvasRenderingContext2D,
  source: FlowNode,
  target: FlowNode,
  selected: boolean
) {
  const { start, end, c1, c2 } = getEdgeAnchors(source, target);
  const color = selected ? EDGE_COLOR_SELECTED : EDGE_COLOR;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = selected ? 2.5 : 1.75;
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, end.x, end.y);
  ctx.stroke();

  const nearEnd = bezierPoint(start, c1, c2, end, 0.9);
  const angle = Math.atan2(end.y - nearEnd.y, end.x - nearEnd.x);
  drawArrowHead(ctx, end.x, end.y, angle);
  ctx.restore();
}

function wrapLabel(ctx: CanvasRenderingContext2D, label: string, maxWidth: number): string[] {
  const words = label.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines.slice(0, 3);
}

export function drawNode(ctx: CanvasRenderingContext2D, node: FlowNode, selected: boolean) {
  ctx.save();
  pathRoundedRect(ctx, node.x, node.y, node.width, node.height, NODE_RADIUS);
  ctx.fillStyle = selected ? NODE_FILL_SELECTED : NODE_FILL;
  ctx.fill();
  ctx.lineWidth = selected ? 2.5 : 1.5;
  ctx.strokeStyle = selected ? NODE_STROKE_SELECTED : NODE_STROKE;
  ctx.stroke();

  ctx.fillStyle = NODE_TEXT;
  ctx.font = '13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = wrapLabel(ctx, node.label, node.width - 16);
  const lineHeight = 16;
  const startY = node.y + node.height / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, i) => {
    ctx.fillText(line, node.x + node.width / 2, startY + i * lineHeight, node.width - 12);
  });

  if (selected) {
    ctx.fillStyle = HANDLE_FILL;
    for (const handle of getNodeHandles(node)) {
      ctx.beginPath();
      ctx.arc(handle.x, handle.y, HANDLE_RADIUS, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawGraph(ctx: CanvasRenderingContext2D, graph: GraphState, selection: Selection | null) {
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));

  for (const edge of graph.edges as FlowEdge[]) {
    const source = nodeById.get(edge.sourceId);
    const target = nodeById.get(edge.targetId);
    if (!source || !target) continue;
    drawEdge(ctx, source, target, selection?.kind === 'edge' && selection.id === edge.id);
  }

  for (const node of graph.nodes) {
    drawNode(ctx, node, selection?.kind === 'node' && selection.id === node.id);
  }
}

/** Dashed preview line while dragging out a new connection. */
export function drawConnectionPreview(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number
) {
  ctx.save();
  ctx.strokeStyle = EDGE_COLOR_SELECTED;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(toX, toY);
  ctx.stroke();
  ctx.restore();
}
