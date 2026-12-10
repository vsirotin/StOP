---
name: sfsm-compare-json-uml-diagram
description: Compare an SFSM FA definition JSON file against a draw.io UML state diagram and report every discrepancy, or check a conversion in either direction (JSON → draw.io, draw.io → JSON), including a look at the rendered diagram. Use when validating that a diagram matches its source JSON, or vice versa, or after running json-to-drawio / drawio-to-json. Combines json-to-drawio, drawio-to-json, compare-compact-jsons, validate-fa and render-drawio.
metadata:
  author: vsirotin
  version: "2.4"
---

# Compare SFSM Compact JSON ↔ UML State Diagram (draw.io)

This skill checks the correspondence between an SFSM FA definition in compact JSON format and a draw.io UML state diagram. It modifies neither file; intermediate files go to a temporary directory.

The scripts are in `ts/ts-stop-sdk/scripts/` of the StOP repository, or in `node_modules/@vsirotin/ts-stop-sdk/scripts/` of a project that installed the SDK. The commands below are run from `ts/ts-stop-sdk`.

## Usage

Use this skill when you need to:
- **Check a conversion JSON → draw.io** (after `json-to-drawio.js` or the `sfsm-json-to-uml-diagram` skill)
- **Check a conversion draw.io → JSON** (after a human edited the diagram, or after `drawio-to-json.js`)
- **Audit** a manually edited diagram to detect data loss or drift against its source JSON

Ask for the file paths if they are not given: the compact JSON file and/or the `.drawio` file.

## Workflow A: check a conversion JSON → draw.io

1. Convert: `node scripts/json-to-drawio.js <in.json> <tmp>/out.drawio`. Exit code 0, no output on stderr. A warning such as "ELK layout failed for <FA>" fails the check: that FA is not laid out (a bug of the script).
2. Well-formed XML: `xmllint --noout <tmp>/out.drawio`. Any output is an error (e.g. an unescaped `<` of a history target `<<<n`). Without `xmllint`, parse the file with a strict XML parser (e.g. `@xmldom/xmldom`); `xml2js` is **not** strict enough.
3. Convert back: `node scripts/drawio-to-json.js <tmp>/out.drawio <tmp>/back.json`.
4. Compare: `node scripts/compare-compact-jsons.js <in.json> <tmp>/back.json`. Exit code 0 and `FILES ARE IDENTICAL`; exit code 1 and `FILES DIFFER` lists the missing and extra rows per FA.
5. History targets: every distinct target `<<<` / `<<<n` of an FA is one vertex with `sfsmRole=history`, label `↶` / `↶n`, drawn as a small circle (`grep 'sfsmRole=history' <tmp>/out.drawio`).
6. Look at it: `node scripts/render-drawio.js <tmp>/out.drawio <tmp>/out.png` renders the diagram with draw.io's own viewer (from the draw.io VS Code extension, in headless Chrome). Open the PNG (read the image) and go through the checklist of `ts-stop-sdk/DEVELOPMENT.md`, section "Visual check of the diagram tools", 6.1. Exit code 2 means that the extension or Chrome is missing: then the look is left to the human tester. A large diagram is scaled down too far to read its labels: then render each FA on its own with `--fa=<FA>` (e.g. `--fa=PROCESS_EPISODE`) and look at each. Typical defects: a label on a state or on another label, a line through a state, states piled up at one position (layout failed), self-loops drawn flat, a slanted last segment at an ellipse, text running out of its shape, a sub-FA box in another colour than the body of its FA container.
7. Report (see below). Name the visual check of `DEVELOPMENT.md` as the remaining human task if you could not render the diagram, or if the diagram is new: the agent's look does not replace the final check by a human.

## Workflow B: check a conversion draw.io → JSON

1. Well-formed XML: `xmllint --noout <in.drawio>` (as in A.2).
2. Convert: `node scripts/drawio-to-json.js <in.drawio> <tmp>/out.json`.
3. Ignored cells: `drawio-to-json.js` reads **only** cells with SFSM metadata in their style (`sfsmRole`, `sfsmFa`, `sfsmKey`, `sfsmSignal`, `sfsmCommand`). Count the vertices and edges without `sfsmRole` (e.g. drawn by hand in draw.io) and report them: they are silently lost.
4. Validate: `node scripts/validate-fa.js <tmp>/out.json`. Errors fail the check (rule 15: malformed history target).
5. If a reference JSON is given: `node scripts/compare-compact-jsons.js <reference.json> <tmp>/out.json` (as in A.4).
6. Report.

## Report

- FAs and number of rows on each side; the history targets found (`<<<`, `<<<n`) per FA.
- Result of each step (passed / failed with the message).
- Every difference of `compare-compact-jsons.js`: missing rows (in A, not in B) and extra rows (in B, not in A). A row with a different target or command appears as one missing and one extra row.
- Ignored cells (workflow B) and validation errors and warnings.
- What the rendered image showed (findings of the checklist), or that it could not be rendered.
- The remaining human task (visual check), if the diagram is new or was changed.

## Limits

- A state, signal or command name containing `;` cannot be stored in a draw.io style and is cut off at the `;`.
- The joker `*` as from-state is drawn as a dashed box "any state (*)" (`sfsmRole=joker`); its key stays `*`.
- Parallel transitions (same source and target) are separate lines with labels of their own.
- The lines are routed by the layout (ELK), with estimated label sizes: a label a little wider than estimated may touch a line. Lines may cross each other.
- `render-drawio.js` sizes the image by the top-level cells; for reading the labels of one FA of a large diagram use `--fa=<FA>`.

## Important note

**No files are modified by this skill.** If the comparison reveals discrepancies and you decide which side is authoritative, use:
- `sfsm-json-to-uml-diagram` to regenerate the diagram from the JSON if the JSON is authoritative
- `sfsm-uml-diagram-to-json` to extract the diagram's corrected JSON if the diagram is authoritative

See [04-tools.md § 4.8.5](../../../tutorial/04-tools.md#485-compare-compact-jsons--validate-diagram-vs-json-correspondence) for detailed documentation.
