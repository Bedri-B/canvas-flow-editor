// Interaction layer: wires DOM events (mouse, wheel, keyboard, buttons, file
// input) to the pure core modules and the canvas renderer. Everything that
// needs to be unit-tested (hit-testing, coordinate transforms, graph
// mutation, serialization) is delegated to src/core — this file is just the
// glue, and is exercised by actually running the app rather than by Vitest.

import type { GraphState, Point, Selection, Viewport } from '../core/types';
import { screenToWorld, worldToScreen, zoomAtPoint } from '../core/geometry';
import {
  findEdgeAtPoint,
  findHandleAtPoint,
  findNodeAtPoint,
} from '../core/hitTest';
import {
  addEdge,
  addNode,
  createNode,
  deleteEdge,
  deleteNode,
  moveNode,
  renameNode,
} from '../core/graph';
import { parseDiagram, serializeDiagram } from '../core/serialization';
import { clearCanvas, drawConnectionPreview, drawGraph, drawGrid } from './draw';

const HANDLE_HIT_RADIUS_PX = 10;
const EDGE_HIT_THRESHOLD_PX = 7;
const PNG_FILENAME = 'canvas-flow-diagram.png';
const JSON_FILENAME = 'canvas-flow-diagram.json';

type DragMode = 'none' | 'pan' | 'node' | 'connect';

export interface AppElements {
  canvas: HTMLCanvasElement;
  stage: HTMLElement;
  nodeEditor: HTMLInputElement;
  exportPngButton: HTMLButtonElement;
  exportJsonButton: HTMLButtonElement;
  importJsonInput: HTMLInputElement;
  resetViewButton: HTMLButtonElement;
  clearButton: HTMLButtonElement;
  zoomIndicator: HTMLElement;
}

function demoGraph(): GraphState {
  const a = createNode(180, 140, 'Start');
  const b = createNode(460, 140, 'Process');
  const c = createNode(460, 320, 'Decision');
  const d = createNode(760, 140, 'Done');
  return {
    nodes: [a, b, c, d],
    edges: [
      { id: 'seed-edge-1', sourceId: a.id, targetId: b.id },
      { id: 'seed-edge-2', sourceId: b.id, targetId: c.id },
      { id: 'seed-edge-3', sourceId: b.id, targetId: d.id },
    ],
  };
}

export class App {
  private el: AppElements;
  private ctx: CanvasRenderingContext2D;
  private graph: GraphState = demoGraph();
  private viewport: Viewport = { panX: 0, panY: 0, zoom: 1 };
  private selection: Selection | null = null;

  private dragMode: DragMode = 'none';
  private dragNodeId: string | null = null;
  private dragOffset: Point = { x: 0, y: 0 };
  private panStart = { screenX: 0, screenY: 0, panX0: 0, panY0: 0 };
  private connectFromNodeId: string | null = null;
  private pointerWorld: Point = { x: 0, y: 0 };
  private editingNodeId: string | null = null;
  private dpr = window.devicePixelRatio || 1;

  constructor(el: AppElements) {
    this.el = el;
    const ctx = el.canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is not available.');
    this.ctx = ctx;

    this.resizeCanvas();
    this.bindEvents();
    this.render();
  }

  // ---- viewport / sizing -------------------------------------------------

  private resizeCanvas() {
    const rect = this.el.stage.getBoundingClientRect();
    this.dpr = window.devicePixelRatio || 1;
    this.el.canvas.width = Math.max(1, Math.round(rect.width * this.dpr));
    this.el.canvas.height = Math.max(1, Math.round(rect.height * this.dpr));
    this.el.canvas.style.width = `${rect.width}px`;
    this.el.canvas.style.height = `${rect.height}px`;
  }

  private get cssWidth(): number {
    return this.el.canvas.width / this.dpr;
  }

  private get cssHeight(): number {
    return this.el.canvas.height / this.dpr;
  }

  // ---- rendering ----------------------------------------------------------

  private render() {
    const ctx = this.ctx;
    clearCanvas(ctx, this.el.canvas.width, this.el.canvas.height);

    ctx.save();
    ctx.setTransform(
      this.dpr * this.viewport.zoom,
      0,
      0,
      this.dpr * this.viewport.zoom,
      this.dpr * this.viewport.panX,
      this.dpr * this.viewport.panY
    );

    drawGrid(ctx, this.viewport, this.cssWidth, this.cssHeight);
    drawGraph(ctx, this.graph, this.selection);

    if (this.dragMode === 'connect' && this.connectFromNodeId) {
      const source = this.graph.nodes.find((n) => n.id === this.connectFromNodeId);
      if (source) {
        const cx = source.x + source.width / 2;
        const cy = source.y + source.height / 2;
        drawConnectionPreview(ctx, cx, cy, this.pointerWorld.x, this.pointerWorld.y);
      }
    }

    ctx.restore();

    this.el.zoomIndicator.textContent = `${Math.round(this.viewport.zoom * 100)}%`;
  }

  // ---- selection ------------------------------------------------------

  private select(selection: Selection | null) {
    this.selection = selection;
  }

  // ---- pointer helpers --------------------------------------------------

  private getScreenPoint(evt: MouseEvent): Point {
    const rect = this.el.canvas.getBoundingClientRect();
    return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
  }

  // ---- event binding ------------------------------------------------------

  private bindEvents() {
    window.addEventListener('resize', () => {
      this.resizeCanvas();
      this.render();
    });

    this.el.canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
    window.addEventListener('mousemove', (e) => this.onMouseMove(e));
    window.addEventListener('mouseup', (e) => this.onMouseUp(e));
    this.el.canvas.addEventListener('dblclick', (e) => this.onDoubleClick(e));
    this.el.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.onWheel(e);
      },
      { passive: false }
    );
    window.addEventListener('keydown', (e) => this.onKeyDown(e));

    this.el.nodeEditor.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') this.commitEdit();
      else if (e.key === 'Escape') this.cancelEdit();
    });
    this.el.nodeEditor.addEventListener('blur', () => this.commitEdit());

    this.el.exportPngButton.addEventListener('click', () => this.exportPng());
    this.el.exportJsonButton.addEventListener('click', () => this.exportJson());
    this.el.importJsonInput.addEventListener('change', (e) => this.onImportFile(e));
    this.el.resetViewButton.addEventListener('click', () => {
      this.viewport = { panX: 0, panY: 0, zoom: 1 };
      this.render();
    });
    this.el.clearButton.addEventListener('click', () => {
      if (!confirm('Clear the whole diagram?')) return;
      this.graph = { nodes: [], edges: [] };
      this.select(null);
      this.render();
    });
  }

  // ---- mouse handlers -----------------------------------------------------

  private onMouseDown(evt: MouseEvent) {
    if (evt.button !== 0) return;
    if (this.editingNodeId) this.commitEdit();

    const screen = this.getScreenPoint(evt);
    const world = screenToWorld(screen.x, screen.y, this.viewport);
    const handleRadiusWorld = HANDLE_HIT_RADIUS_PX / this.viewport.zoom;

    const handle = findHandleAtPoint(this.graph.nodes, world.x, world.y, handleRadiusWorld);
    if (handle) {
      this.dragMode = 'connect';
      this.connectFromNodeId = handle.nodeId;
      this.pointerWorld = world;
      this.select(null);
      this.render();
      return;
    }

    const node = findNodeAtPoint(this.graph.nodes, world.x, world.y);
    if (node) {
      this.dragMode = 'node';
      this.dragNodeId = node.id;
      this.dragOffset = { x: world.x - node.x, y: world.y - node.y };
      this.select({ kind: 'node', id: node.id });
      this.render();
      return;
    }

    const edgeThresholdWorld = EDGE_HIT_THRESHOLD_PX / this.viewport.zoom;
    const edge = findEdgeAtPoint(this.graph.edges, this.graph.nodes, world.x, world.y, edgeThresholdWorld);
    if (edge) {
      this.select({ kind: 'edge', id: edge.id });
      this.render();
      return;
    }

    this.dragMode = 'pan';
    this.panStart = {
      screenX: screen.x,
      screenY: screen.y,
      panX0: this.viewport.panX,
      panY0: this.viewport.panY,
    };
    this.select(null);
    this.render();
  }

  private onMouseMove(evt: MouseEvent) {
    if (this.dragMode === 'none') return;
    const screen = this.getScreenPoint(evt);

    if (this.dragMode === 'node' && this.dragNodeId) {
      const world = screenToWorld(screen.x, screen.y, this.viewport);
      this.graph = moveNode(this.graph, this.dragNodeId, world.x - this.dragOffset.x, world.y - this.dragOffset.y);
      this.render();
    } else if (this.dragMode === 'connect') {
      this.pointerWorld = screenToWorld(screen.x, screen.y, this.viewport);
      this.render();
    } else if (this.dragMode === 'pan') {
      const dx = screen.x - this.panStart.screenX;
      const dy = screen.y - this.panStart.screenY;
      this.viewport = {
        ...this.viewport,
        panX: this.panStart.panX0 + dx,
        panY: this.panStart.panY0 + dy,
      };
      this.render();
    }
  }

  private onMouseUp(evt: MouseEvent) {
    if (this.dragMode === 'connect' && this.connectFromNodeId) {
      const screen = this.getScreenPoint(evt);
      const world = screenToWorld(screen.x, screen.y, this.viewport);
      const target = findNodeAtPoint(this.graph.nodes, world.x, world.y);
      if (target && target.id !== this.connectFromNodeId) {
        this.graph = addEdge(this.graph, this.connectFromNodeId, target.id);
      }
    }
    this.dragMode = 'none';
    this.dragNodeId = null;
    this.connectFromNodeId = null;
    this.render();
  }

  private onDoubleClick(evt: MouseEvent) {
    const screen = this.getScreenPoint(evt);
    const world = screenToWorld(screen.x, screen.y, this.viewport);
    const node = findNodeAtPoint(this.graph.nodes, world.x, world.y);
    if (node) {
      this.startEditingNode(node.id);
      return;
    }
    const newNode = createNode(world.x, world.y, 'Node');
    this.graph = addNode(this.graph, newNode);
    this.select({ kind: 'node', id: newNode.id });
    this.render();
  }

  private onWheel(evt: WheelEvent) {
    const screen = this.getScreenPoint(evt);
    const factor = evt.deltaY < 0 ? 1.1 : 1 / 1.1;
    this.viewport = zoomAtPoint(this.viewport, screen.x, screen.y, factor);
    this.render();
  }

  private onKeyDown(evt: KeyboardEvent) {
    if (this.editingNodeId) return;
    if ((evt.key === 'Delete' || evt.key === 'Backspace') && this.selection) {
      evt.preventDefault();
      if (this.selection.kind === 'node') {
        this.graph = deleteNode(this.graph, this.selection.id);
      } else {
        this.graph = deleteEdge(this.graph, this.selection.id);
      }
      this.select(null);
      this.render();
    }
  }

  // ---- inline rename overlay --------------------------------------------

  private startEditingNode(nodeId: string) {
    const node = this.graph.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    this.editingNodeId = nodeId;
    this.select({ kind: 'node', id: nodeId });

    const topLeft = worldToScreen(node.x, node.y, this.viewport);
    const input = this.el.nodeEditor;
    input.style.left = `${topLeft.x}px`;
    input.style.top = `${topLeft.y}px`;
    input.style.width = `${node.width * this.viewport.zoom}px`;
    input.style.height = `${node.height * this.viewport.zoom}px`;
    input.style.fontSize = `${13 * this.viewport.zoom}px`;
    input.value = node.label;
    input.style.display = 'block';
    input.focus();
    input.select();
    this.render();
  }

  private commitEdit() {
    if (!this.editingNodeId) return;
    const value = this.el.nodeEditor.value.trim() || 'Node';
    this.graph = renameNode(this.graph, this.editingNodeId, value);
    this.editingNodeId = null;
    this.el.nodeEditor.style.display = 'none';
    this.render();
  }

  private cancelEdit() {
    this.editingNodeId = null;
    this.el.nodeEditor.style.display = 'none';
    this.render();
  }

  // ---- export / import ----------------------------------------------------

  private exportPng() {
    const previousSelection = this.selection;
    this.select(null);
    this.render();
    const dataUrl = this.el.canvas.toDataURL('image/png');
    this.select(previousSelection);
    this.render();

    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = PNG_FILENAME;
    a.click();
  }

  private exportJson() {
    const json = serializeDiagram(this.graph);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = JSON_FILENAME;
    a.click();
    URL.revokeObjectURL(url);
  }

  private onImportFile(evt: Event) {
    const input = evt.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const graph = parseDiagram(String(reader.result));
        this.graph = graph;
        this.select(null);
        this.viewport = { panX: 0, panY: 0, zoom: 1 };
        this.render();
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Failed to import diagram.');
      }
    };
    reader.readAsText(file);
    input.value = '';
  }
}
