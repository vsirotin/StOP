# StOP SDK (`@vsirotin/ts-stop-sdk`) — Release notes

## Version: 3.16.1 build 120
doc: Tutorial chapter 6 (behaviour injection) and the README say that the behaviour injection is planned, not implemented yet (Refs #7); README: the skills shipped, `render-drawio` in the list of CLI tools, link to `LICENSE.md` corrected.

## Version: 3.16.0 build 119
fix: `json-to-drawio`: a transition back to the initial state `I` (e.g. `["*", "*", "I"]` or a self-loop `["I", "tick", "I"]`) broke the ELK layout of its FA (the edge pointed to a node that does not exist; all states of the FA lay at one default position).
fix: `drawio-to-json` lost every transition that ends at the initial state (the initial vertex has no `sfsmKey`); now it is the target `I`.
feat: `json-to-drawio` layout without overlaps: ELK lays out the states, routes every transition orthogonally and places its label (label sizes estimated); the lines are drawn along ELK's routes (waypoints, ends fixed on the borders, also on ellipses), are children of their FA container and move with it; every box is sized for its name; self-loops are separate loops on the right of their state; labels on two lines (`signal`, `/ target:command`, a long second line broken after the colon); parallel transitions are separate lines.
feat: `json-to-drawio` colours: every FA used as sub-FA has a light colour of its own; its box in every parent FA and the body of its own container have that colour (darker border); an FA that is no sub-FA is white; states stay white, labels have the colour of their FA as background.
feat: `render-drawio --fa=<FA>` renders only the container of one FA (for reading the labels of a large diagram); an unknown FA exits with 1 and names the FAs of the diagram.
test: #7 behaviour injection is temporarily off: its test `test/sfsm/validate-injection.test.ts` is excluded in `jest.config.js` (Refs #7).
doc: Tutorial chapter 4 §4.8.3 and §4.8.9, DEVELOPMENT.md visual check (new test data `target-initial.json`, `sub-fa-shared.json`), AI skills `sfsm-json-to-uml-diagram` 2.4 (with lessons for changing `json-to-drawio`) and `sfsm-compare-json-uml-diagram` 2.4.
test: `test/sfsm/drawio-tools.test.ts`: 18 new tests (transitions to `I`, no label covers a state, lines and labels inside their container, self-loops, line ends on ellipses, two-line labels, sub-FA colours, `render-drawio --fa`), test data `target-initial.json` and `sub-fa-shared.json`.

## Version: 3.15.0 build 118
fix: Depends on `@vsirotin/ts-stop` `^3.15.0` (the lock file had 3.14.1, so `run-fa` and the other CLI tools did not know the history target `<<<n`) (Refs #6).
fix: `json-to-drawio` writes valid XML for names with `<`, `&` and `"` (e.g. `<<<2`): every attribute is escaped, also `style`; labels are also HTML-escaped, because draw.io renders them as HTML.
feat: `json-to-drawio` draws a history target as a small circle labelled `↶` / `↶n` (`sfsmRole=history`).
feat: `json-to-drawio` layout: states below the title bar of their FA container (the FA name was covered), the joker from-state `*` as a dashed box "any state (*)", labels of parallel transitions one below the other, a larger `↶`.
feat: New script `render-drawio` (`.drawio` → PNG with draw.io's own viewer from the draw.io VS Code extension, in headless Chrome; exit code 2 when one of them is missing), used by the agent skill `sfsm-compare-json-uml-diagram` 2.2 for a look at the diagram.
feat: `compare-compact-jsons` exits with 1 if the files differ (as documented), also when an FA is missing or renamed.
doc: Tutorial chapter 2 §4.2 "Going back: the history target `<<<n`" (turnstile with a service interrupt), chapter 3 §3.1 rule 6, chapter 4 diagram tools corrected; DEVELOPMENT.md: visual check of the diagram tools, publishing; AI skills: diagram skills 2.1 (check workflows in both directions, history targets, stale paths and claims corrected), `stop-sfsm-modeller` 0.4 (when to use `<<<n`).
test: Tests of `json-to-drawio`, `drawio-to-json`, `compare-compact-jsons` and `render-drawio` (`test/sfsm/drawio-tools.test.ts`, 29 tests, 2 of them only where the draw.io extension and Chrome are installed, test data `test/sfsm/test-data/drawio/`), `run-fa` with `<<<2`; dev dependency `@xmldom/xmldom` for the strict XML check.

## Version: 3.14.2 build 117
doc: Added dev-scripts for local integration testing (clear-ts-stop-lib.sh, install-ts-stop-lib.sh, install-ts-stop-lib-and-sdk.sh).

## Version: 3.14.1 build 116
doc: README.md and DEVELOPMENT.md updated.

## Version: 3.14.0 build 115
dist: Project: ts/ts-stop-sdk. Split from ts-stop; now a standalone SDK depending on @vsirotin/ts-stop. CLI scripts require('@vsirotin/ts-stop/sfsm'); Node-only loader re-exported.

## Version: 3.14.0 build 114
dist: Project split — ts-stop now split into `@vsirotin/ts-stop-sdk` (tools, skills, tutorial, Node helpers) and `@vsirotin/ts-stop` (cross-platform library).

## Version: 3.13.0 build 113
feat: Using SFSM definitions from external JSON files in constructor removed.

## Version: 3.12.2 build 112
doc: Updated tutorials and skills.

## Version: 3.12.1 build 110
doc: Updated tutorials, skills and unit tests.

## Version: 3.12.0 build 109
feat: New abstract classes TransceiverBase, SignalSenderBase, SignalReceiverBase, CommandReceiverBase function wireSfsm added.

## Version: 3.11.6 build 108
refactor: Signature of Sfsm constructor changed.

## Version: 3.11.5 build 107
refactor: Refactored TransceiverHub to use the ITransceiver interface.
feat: Created SFSM model v2 for the web-session-initialization case study.

## Version: 3.11.4 build 106
feat: Built the SFSM model for the web-session-initialization case study.

## Version: 3.11.3 build 105
feat: Built the business model for the web-session-initialization case study.

## Version: 3.11.2 build 104
doc: Aligned the web-session-initialization case study user story.

## Version: 3.0.0 build 78
Project structure and some essential classes refactored.