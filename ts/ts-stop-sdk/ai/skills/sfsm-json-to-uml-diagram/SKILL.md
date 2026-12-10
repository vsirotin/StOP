---
name: sfsm-json-to-uml-diagram
description: Convert an SFSM FA definition JSON file (compact format) to a professional draw.io UML state diagram laid out by ELK.js (states, orthogonal lines and label places, no label covers a state). Use when asked to visualize or diagram an SFSM JSON definition. A large FA may still benefit from small manual adjustments.
metadata:
  author: vsirotin
  version: "2.4"
---

# SFSM JSON → UML State Diagram (draw.io)

This skill wraps the `ts/ts-stop-sdk/scripts/json-to-drawio.js` script to convert an SFSM FA definition into a professional, hierarchical draw.io UML state diagram.

## Usage

Invoke the script directly or use this skill when you need to:
- **Visualize** an SFSM JSON definition as a UML state diagram
- **Generate** a draw.io file for inspection, sharing, or further manual editing
- **Export** an FA definition to a visual format

## What the script produces

- **Hierarchical layout**: Each FA rendered as a swimlane container; sub-FAs as boxes in it.
- **Sub-FA colours**: every FA used as sub-FA has a light colour of its own (draw.io pastels, black text stays readable): its box in every parent FA and the body of its own container have that colour, with a darker border. An FA that is no sub-FA (e.g. the root) is white. States stay white (not transparent); labels have the colour of their FA as background.
- **ELK.js automatic layout** (Eclipse Layout Kernel, "layered", top-down) of each FA: the states, the orthogonal route of every transition and the place of every label. The label sizes are estimated and given to ELK, so no label covers a state or another label. Every box is sized for its name (long state names wrap at spaces).
- **Lines as laid out**: each transition is drawn along ELK's route (waypoints, start and end fixed on the borders of the states, also on ellipses); the transitions are children of their FA container and move with it.
- **Self-loops** (e.g. `["I", "tick", "I"]`) are drawn on the right of their state, one loop per band, none enclosing another; each label is right of its loop.
- **Vertical stacking**: Multiple FAs stacked without overlap with 30px spacing.
- **Complete metadata**: All SFSM state roles, FA names, signals, and commands embedded in cell styles for round-trip conversion back to JSON.
- **UML state types**: Initial states (black dot), plain states (rounded rectangles), sub-FAs (coloured boxes), and exit/final states (circles or, for a long name, ellipses with a thick border).
- **History targets**: a target `<<<` / `<<<n` (n transitions back) is a small circle labelled `↶` / `↶n` (`sfsmRole=history`); the target itself stays in `sfsmKey`. It is deliberately not the UML "H", which means "last active substate of a region".
- **Joker state**: the from-state `*` (the row applies in every state of the FA) is a dashed box labelled "any state (*)" (`sfsmRole=joker`).
- **Labels**: `signal` for a row without command; `signal` and `/ target:command` on two lines for a row with command (a long second line is broken after the colon).
- **Parallel transitions** (same source and target) are separate lines with labels of their own.
- **Escaping**: every XML attribute is escaped, so names with `<`, `&` or `"` give a valid file; labels are also HTML-escaped, because draw.io renders them as HTML.

## Important note

**A large FA may still benefit from small manual adjustments** (e.g. a joker `*` with many rows gives a wide FA). Common improvements:
- Reposition state or container nodes for better spacing or clarity
- Adjust swimlane heights or container sizes
- Tweak edge routing or labels (a moved state keeps the waypoints of its lines: drag them or clear them with "Clear waypoints")

These manual edits preserve the underlying SFSM metadata (stored in cell styles), so the diagram remains convertible back to JSON with zero data loss.

## Input/Output

- **Input**: Path to a compact-format SFSM JSON file (convert an extended file first with `reduce-fa`)
- **Output**: A `.drawio` file ready for inspection in draw.io or manual editing

## Command

```bash
cd ts/ts-stop-sdk
node scripts/json-to-drawio.js <input.json> <output.drawio>
```

After the conversion, check it with the `sfsm-compare-json-uml-diagram` skill (workflow A: valid XML, round trip, history targets, a look at the PNG rendered by `render-drawio.js`).

## Lessons for changing `json-to-drawio.js`

Learned while making the layout of a large definition (6 FAs, 67 rows) readable:

- **A warning "ELK layout failed for <FA>" is a bug, never acceptable.** The FA then falls back to a grid. Typical cause: an ELK edge refers to a node that is not in the graph (it was a transition to the initial state `I`, whose vertex is `init-<FA>`, not `state-<FA>-I`). Every edge must refer to a child of the same graph.
- **Give ELK the label sizes** (estimated from the text, rather too wide than too narrow) and take over its result completely: positions, bend points, label positions. If draw.io routes the lines itself, labels land on states and lines.
- **draw.io places an edge label** at the middle of the line (by length) plus the `offset` point; compute the offset from ELK's label centre and the middle of the route as draw.io draws it.
- **Line ends**: fix them with `exitX/exitY` and `entryX/entryY`. On an ellipse, draw.io projects the end towards the centre (a slanted last segment); compute the point on the ellipse yourself and set `exitPerimeter=0` / `entryPerimeter=0`.
- **Self-loops**: ELK "layered" nests all self-loops of a node flat on one side, whatever `selfLoopDistribution` / `selfLoopOrdering` say. They are left out of ELK and drawn by the script; ELK keeps their area free through an outside node label (`OUTSIDE V_CENTER H_RIGHT`). **ELK ignores a label with empty text**: give it a text.
- **Line breaks in labels**: a `\n` in the value, written as `&#xa;` in the XML attribute (an attribute newline is normalised to a space); draw.io turns it into `<br>` for `html=1`.
- **Test the geometry, not only the data**: `test/sfsm/drawio-tools.test.ts` rebuilds the lines and label boxes from the `.drawio` file (`edgeRoute`, `labelRect`) and checks that no label covers a state. Run the new tests against the previous script too: they must fail there.
- **Look at it**: render the whole diagram, then each FA of a large diagram on its own (`render-drawio.js --fa=<FA>`); a whole large diagram is scaled down until the labels cannot be read.

See [04-tools.md § 4.8.3](../../../tutorial/04-tools.md#483-json-to-drawio--convert-compact-fa-json-to-uml-state-diagram) for detailed documentation.
