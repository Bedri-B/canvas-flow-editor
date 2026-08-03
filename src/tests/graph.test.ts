import { describe, expect, it } from 'vitest';
import {
  addEdge,
  addNode,
  createEmptyGraph,
  createNode,
  deleteEdge,
  deleteNode,
  moveNode,
  renameNode,
} from '../core/graph';
import type { GraphState } from '../core/types';

describe('createNode', () => {
  it('centers the new node rectangle on the given point', () => {
    const n = createNode(200, 100, 'Hello', 140, 60);
    expect(n.x).toBe(200 - 70);
    expect(n.y).toBe(100 - 30);
    expect(n.label).toBe('Hello');
    expect(n.width).toBe(140);
    expect(n.height).toBe(60);
  });

  it('generates unique ids for successive nodes', () => {
    const a = createNode(0, 0);
    const b = createNode(0, 0);
    expect(a.id).not.toBe(b.id);
  });
});

describe('addNode / moveNode / renameNode', () => {
  it('addNode appends without mutating the original graph state', () => {
    const empty = createEmptyGraph();
    const n = createNode(0, 0, 'A');
    const next = addNode(empty, n);

    expect(empty.nodes).toHaveLength(0);
    expect(next.nodes).toHaveLength(1);
    expect(next.nodes[0].id).toBe(n.id);
  });

  it('moveNode and renameNode only affect the targeted node', () => {
    const a = createNode(0, 0, 'A');
    const b = createNode(0, 0, 'B');
    let graph: GraphState = { nodes: [a, b], edges: [] };

    graph = moveNode(graph, a.id, 55, 66);
    graph = renameNode(graph, a.id, 'Renamed');

    const movedA = graph.nodes.find((n) => n.id === a.id)!;
    const untouchedB = graph.nodes.find((n) => n.id === b.id)!;

    expect(movedA.x).toBe(55);
    expect(movedA.y).toBe(66);
    expect(movedA.label).toBe('Renamed');
    expect(untouchedB.x).toBe(b.x);
    expect(untouchedB.label).toBe('B');
  });
});

describe('deleteNode', () => {
  it('removes the node AND cascades to delete every edge touching it', () => {
    const a = createNode(0, 0, 'A');
    const b = createNode(0, 0, 'B');
    const c = createNode(0, 0, 'C');
    const graph: GraphState = {
      nodes: [a, b, c],
      edges: [
        { id: 'e1', sourceId: a.id, targetId: b.id }, // touches A, should go
        { id: 'e2', sourceId: c.id, targetId: a.id }, // touches A, should go
        { id: 'e3', sourceId: b.id, targetId: c.id }, // does not touch A, should survive
      ],
    };

    const next = deleteNode(graph, a.id);

    expect(next.nodes.map((n) => n.id)).toEqual([b.id, c.id]);
    expect(next.edges.map((e) => e.id)).toEqual(['e3']);
  });
});

describe('deleteEdge', () => {
  it('removes only the targeted edge and leaves nodes untouched', () => {
    const a = createNode(0, 0, 'A');
    const b = createNode(0, 0, 'B');
    const graph: GraphState = {
      nodes: [a, b],
      edges: [
        { id: 'e1', sourceId: a.id, targetId: b.id },
        { id: 'e2', sourceId: b.id, targetId: a.id },
      ],
    };

    const next = deleteEdge(graph, 'e1');

    expect(next.edges.map((e) => e.id)).toEqual(['e2']);
    expect(next.nodes).toHaveLength(2);
  });
});

describe('addEdge', () => {
  it('refuses to create a self-loop', () => {
    const a = createNode(0, 0, 'A');
    const graph: GraphState = { nodes: [a], edges: [] };
    const next = addEdge(graph, a.id, a.id);
    expect(next.edges).toHaveLength(0);
  });

  it('does not create a duplicate edge in the same direction, but allows the reverse direction', () => {
    const a = createNode(0, 0, 'A');
    const b = createNode(0, 0, 'B');
    let graph: GraphState = { nodes: [a, b], edges: [] };

    graph = addEdge(graph, a.id, b.id);
    graph = addEdge(graph, a.id, b.id); // duplicate, should be ignored
    expect(graph.edges).toHaveLength(1);

    graph = addEdge(graph, b.id, a.id); // reverse direction is a distinct edge
    expect(graph.edges).toHaveLength(2);
  });
});
