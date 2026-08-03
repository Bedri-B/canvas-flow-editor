// Pure data model for the flow diagram. No DOM/Canvas types here on purpose —
// this file (and the rest of src/core) has to stay importable from Node/Vitest
// without a browser.

export interface Point {
  x: number;
  y: number;
}

export interface FlowNode {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
}

export interface FlowEdge {
  id: string;
  sourceId: string;
  targetId: string;
}

export interface GraphState {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

/** Screen-space <-> world-space mapping: screen = world * zoom + pan. */
export interface Viewport {
  panX: number;
  panY: number;
  zoom: number;
}

export type HandleSide = 'top' | 'right' | 'bottom' | 'left';

export interface NodeHandle {
  nodeId: string;
  side: HandleSide;
  x: number;
  y: number;
}

export type SelectionKind = 'node' | 'edge';

export interface Selection {
  kind: SelectionKind;
  id: string;
}
