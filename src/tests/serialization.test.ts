import { describe, expect, it } from 'vitest';
import { createNode } from '../core/graph';
import {
  DiagramParseError,
  parseDiagram,
  sanitizeGraph,
  serializeDiagram,
} from '../core/serialization';
import type { GraphState } from '../core/types';

function sampleGraph(): GraphState {
  const a = createNode(10, 20, 'A', 120, 50);
  const b = createNode(300, 20, 'B', 120, 50);
  return {
    nodes: [a, b],
    edges: [{ id: 'e1', sourceId: a.id, targetId: b.id }],
  };
}

describe('serializeDiagram / parseDiagram round trip', () => {
  it('reproduces an equivalent graph after export then import', () => {
    const original = sampleGraph();
    const json = serializeDiagram(original);
    const restored = parseDiagram(json);

    expect(restored.nodes).toEqual(original.nodes);
    expect(restored.edges).toEqual(original.edges);
  });

  it('includes a version field in the exported JSON', () => {
    const json = serializeDiagram(sampleGraph());
    const parsed = JSON.parse(json);
    expect(parsed.version).toBe(1);
    expect(Array.isArray(parsed.nodes)).toBe(true);
    expect(Array.isArray(parsed.edges)).toBe(true);
  });
});

describe('parseDiagram validation', () => {
  it('throws DiagramParseError on malformed JSON text', () => {
    expect(() => parseDiagram('{ not valid json')).toThrow(DiagramParseError);
  });

  it('throws DiagramParseError when nodes/edges arrays are missing', () => {
    expect(() => parseDiagram(JSON.stringify({ version: 1 }))).toThrow(DiagramParseError);
  });

  it('throws DiagramParseError when a node is missing required fields', () => {
    const badFile = JSON.stringify({
      version: 1,
      nodes: [{ id: 'n1', x: 0, y: 0 }], // missing width/height/label
      edges: [],
    });
    expect(() => parseDiagram(badFile)).toThrow(DiagramParseError);
  });

  it('throws DiagramParseError when an edge is missing required fields', () => {
    const badFile = JSON.stringify({
      version: 1,
      nodes: [],
      edges: [{ id: 'e1', sourceId: 'n1' }], // missing targetId
    });
    expect(() => parseDiagram(badFile)).toThrow(DiagramParseError);
  });
});

describe('sanitizeGraph', () => {
  it('drops edges that reference a node id no longer present (e.g. a hand-edited file)', () => {
    const a = createNode(0, 0, 'A');
    const graph: GraphState = {
      nodes: [a],
      edges: [
        { id: 'e1', sourceId: a.id, targetId: 'does-not-exist' },
        { id: 'e2', sourceId: 'also-missing', targetId: a.id },
      ],
    };
    const clean = sanitizeGraph(graph);
    expect(clean.edges).toHaveLength(0);
    expect(clean.nodes).toHaveLength(1);
  });

  it('parseDiagram applies sanitization automatically for dangling edges', () => {
    const a = createNode(0, 0, 'A');
    const fileWithDanglingEdge = JSON.stringify({
      version: 1,
      nodes: [a],
      edges: [{ id: 'e1', sourceId: a.id, targetId: 'ghost-node' }],
    });
    const restored = parseDiagram(fileWithDanglingEdge);
    expect(restored.edges).toHaveLength(0);
  });
});
