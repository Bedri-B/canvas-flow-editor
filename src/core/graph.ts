// Graph mutation logic: creating/moving/renaming/deleting nodes and edges.
// Every function here takes a GraphState and returns a *new* GraphState
// (no mutation of the input) so the interaction layer can treat graph
// updates like simple state assignment, and so these are trivial to test.

import type { FlowNode, GraphState } from './types';

let idCounter = 0;

/** Deterministic-enough unique id: not cryptographically random, just unique per session. */
export function generateId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}_${Math.random().toString(36).slice(2, 8)}`;
}

export const DEFAULT_NODE_WIDTH = 140;
export const DEFAULT_NODE_HEIGHT = 56;

/** Create a new node centered on (x, y). */
export function createNode(
  x: number,
  y: number,
  label = 'Node',
  width = DEFAULT_NODE_WIDTH,
  height = DEFAULT_NODE_HEIGHT
): FlowNode {
  return { id: generateId('node'), x: x - width / 2, y: y - height / 2, width, height, label };
}

export function createEmptyGraph(): GraphState {
  return { nodes: [], edges: [] };
}

export function addNode(graph: GraphState, node: FlowNode): GraphState {
  return { ...graph, nodes: [...graph.nodes, node] };
}

export function moveNode(graph: GraphState, nodeId: string, x: number, y: number): GraphState {
  return {
    ...graph,
    nodes: graph.nodes.map((n) => (n.id === nodeId ? { ...n, x, y } : n)),
  };
}

export function renameNode(graph: GraphState, nodeId: string, label: string): GraphState {
  return {
    ...graph,
    nodes: graph.nodes.map((n) => (n.id === nodeId ? { ...n, label } : n)),
  };
}

/** Removes a node AND every edge touching it — the "cascade delete". */
export function deleteNode(graph: GraphState, nodeId: string): GraphState {
  return {
    nodes: graph.nodes.filter((n) => n.id !== nodeId),
    edges: graph.edges.filter((e) => e.sourceId !== nodeId && e.targetId !== nodeId),
  };
}

export function deleteEdge(graph: GraphState, edgeId: string): GraphState {
  return { ...graph, edges: graph.edges.filter((e) => e.id !== edgeId) };
}

/**
 * Add a directed edge sourceId -> targetId. No-ops on self-loops or an
 * already-existing edge in the same direction (returns the same graph
 * reference in that case, which callers can use to detect "nothing changed").
 */
export function addEdge(graph: GraphState, sourceId: string, targetId: string): GraphState {
  if (sourceId === targetId) return graph;
  const exists = graph.edges.some((e) => e.sourceId === sourceId && e.targetId === targetId);
  if (exists) return graph;
  return {
    ...graph,
    edges: [...graph.edges, { id: generateId('edge'), sourceId, targetId }],
  };
}
