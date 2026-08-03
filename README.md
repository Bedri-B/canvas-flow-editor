# CanvasFlowEditor

A working node/flowchart editor rendered entirely with the raw HTML5 Canvas 2D
API — no D3, no SVG, no diagramming library. Node creation, dragging,
bezier-curve connections with arrowheads, pan/zoom, and PNG/JSON export all
run against `CanvasRenderingContext2D` directly. Every non-drawing
computation — coordinate transforms, hit-testing, graph mutation, JSON
serialization — is isolated into plain TypeScript modules that import
nothing from the DOM, specifically so they're unit-testable.

![CanvasFlowEditor screenshot](docs/screenshot.png)

## Why Canvas, not SVG/D3

This is one of a few small portfolio repos proving out different rendering
approaches on purpose: [`identity-network-viz`](https://github.com/Bedri-B/identity-network-viz)
already covers hand-rolled SVG (React, no D3 layout math), and a sibling
project covers D3. This one is deliberately the raw-canvas, no-library case,
which is a different set of problems from SVG:

- **No DOM nodes to hit-test against.** SVG gets click targets and CSS
  hover/selection for free because shapes are real DOM elements. Canvas is
  one opaque bitmap, so "what did the user click" has to be computed by hand
  — see `src/core/hitTest.ts`.
- **No CSS transforms for pan/zoom.** The canvas context's transform matrix
  is set manually every frame, and screen↔world coordinate conversion has to
  be exactly right or dragging/clicking drifts from what's drawn — see
  `src/core/geometry.ts`.
- **Immediate-mode redraw.** There's no retained scene graph; the whole
  canvas is cleared and redrawn every time anything changes (a drag frame, a
  pan, a zoom tick). Rendering has to stay cheap enough to do that at 60fps
  with dozens of nodes.

## What it does

- **Double-click empty canvas** — create a new node (labeled rounded rect) at
  that position. **Double-click a node** — inline rename via a positioned
  `<input>` overlay.
- **Drag a node** — reposition it.
- **Drag from the small dot on a node's border** to another node — creates a
  directed connection, rendered as a cubic bezier curve with an arrowhead.
  The curve's anchor points are recomputed from current node positions on
  every render, so edges stay attached correctly as nodes move.
- **Click a node or edge** — selects it (highlighted stroke + border-handle
  dots). **Delete/Backspace** — removes the selection; deleting a node
  cascades to delete every edge attached to it.
- **Drag empty background** — pan. **Scroll** — zoom toward the cursor. Both
  use the same coordinate-transform math as node dragging and hit-testing,
  so interaction stays correct at any pan/zoom offset.
- **Export PNG** (`canvas.toDataURL`) and **Export JSON** (nodes + edges,
  positions and labels), plus **Import JSON** to restore a previously
  exported diagram, with validation against malformed/hand-edited files.

## Architecture

`src/core/` — pure, DOM-free TypeScript, unit tested with Vitest:
- `types.ts` — the data model: `FlowNode`, `FlowEdge`, `GraphState`,
  `Viewport`, `NodeHandle`.
- `geometry.ts` — `screenToWorld`/`worldToScreen`, cursor-anchored
  `zoomAtPoint`, point-to-segment distance, cubic bezier point evaluation and
  distance-to-curve (used for both drawing and edge hit-testing).
- `hitTest.ts` — point-in-node, topmost-node-at-point, the four border
  connection handles per node, edge anchor/control-point calculation, and
  point-near-edge-curve.
- `graph.ts` — `createNode`/`addNode`/`moveNode`/`renameNode`/`deleteNode`
  (cascades to its edges)/`deleteEdge`/`addEdge` (rejects self-loops and
  same-direction duplicates).
- `serialization.ts` — versioned JSON export, validating import (throws a
  typed `DiagramParseError` with a readable message on malformed input), and
  sanitization that drops edges referencing a missing node.

`src/render/` — the DOM/Canvas layer. Not unit tested (there's no DOM in
Vitest here); it's exercised by actually running the app:
- `draw.ts` — all `CanvasRenderingContext2D` drawing: rounded-rect nodes with
  wrapped labels, bezier edges with arrowheads, selection highlighting,
  connection-handle dots, a dotted background grid, and the drag-preview
  line.
- `app.ts` — event wiring: mouse/wheel/keyboard handlers, the drag state
  machine (pan vs. node-drag vs. connect-drag), the inline rename `<input>`
  overlay, and PNG/JSON export + JSON import.

## Setup

```
npm install
npm run dev
```

## Build

```
npm run build
```

Runs a full TypeScript type-check (`tsc --noEmit`) followed by the
production Vite build.

## Tests

```
npm test
```

32 Vitest tests, all in `src/tests/`, covering only the DOM-free `src/core`
modules: coordinate-transform round trips and cursor-anchored zoom math
(`geometry.test.ts`), node/handle/edge hit-testing including bezier
distance-to-curve (`hitTest.test.ts`), graph mutation including the
delete-node-cascades-to-edges behavior (`graph.test.ts`), and JSON
export/import round trips plus malformed-input validation
(`serialization.test.ts`).

## Known limitations

- Single-select only — no multi-select, no undo/redo, no edge relabeling.
  Kept small on purpose so the canvas/interaction logic stays the focus.
- Edge routing is a fixed horizontal-tangent cubic bezier recomputed from
  live node positions — no manual waypoints, no obstacle avoidance.
