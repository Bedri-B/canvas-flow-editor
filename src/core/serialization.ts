// JSON export/import for diagrams. Pure functions: string in, GraphState out
// (and vice versa) — no File/Blob/DOM APIs here, those live in the render
// layer which calls into this module.

import type { FlowEdge, FlowNode, GraphState } from './types';

export const DIAGRAM_FORMAT_VERSION = 1;

export interface DiagramFile {
  version: number;
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export function toDiagramFile(graph: GraphState): DiagramFile {
  return { version: DIAGRAM_FORMAT_VERSION, nodes: graph.nodes, edges: graph.edges };
}

export function serializeDiagram(graph: GraphState): string {
  return JSON.stringify(toDiagramFile(graph), null, 2);
}

export class DiagramParseError extends Error {}

function isFlowNode(value: unknown): value is FlowNode {
  if (typeof value !== 'object' || value === null) return false;
  const n = value as Record<string, unknown>;
  return (
    typeof n.id === 'string' &&
    typeof n.x === 'number' &&
    typeof n.y === 'number' &&
    typeof n.width === 'number' &&
    typeof n.height === 'number' &&
    typeof n.label === 'string'
  );
}

function isFlowEdge(value: unknown): value is FlowEdge {
  if (typeof value !== 'object' || value === null) return false;
  const e = value as Record<string, unknown>;
  return typeof e.id === 'string' && typeof e.sourceId === 'string' && typeof e.targetId === 'string';
}

/** Drop any edge that references a node id not present in `nodes`. */
export function sanitizeGraph(graph: GraphState): GraphState {
  const nodeIds = new Set(graph.nodes.map((n) => n.id));
  return {
    nodes: graph.nodes,
    edges: graph.edges.filter((e) => nodeIds.has(e.sourceId) && nodeIds.has(e.targetId)),
  };
}

/**
 * Parse and validate a diagram JSON string. Throws DiagramParseError with a
 * human-readable message on anything malformed, rather than letting a
 * confusing TypeError/SyntaxError leak out to the UI.
 */
export function parseDiagram(json: string): GraphState {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new DiagramParseError('File is not valid JSON.');
  }
  if (typeof data !== 'object' || data === null) {
    throw new DiagramParseError('Diagram file must be a JSON object.');
  }
  const record = data as Record<string, unknown>;
  if (!Array.isArray(record.nodes) || !Array.isArray(record.edges)) {
    throw new DiagramParseError('Diagram file must contain "nodes" and "edges" arrays.');
  }
  if (!record.nodes.every(isFlowNode)) {
    throw new DiagramParseError('Diagram file contains an invalid node.');
  }
  if (!record.edges.every(isFlowEdge)) {
    throw new DiagramParseError('Diagram file contains an invalid edge.');
  }
  return sanitizeGraph({ nodes: record.nodes as FlowNode[], edges: record.edges as FlowEdge[] });
}
