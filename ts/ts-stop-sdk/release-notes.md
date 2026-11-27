# StOP SDK (`@vsirotin/ts-stop-sdk`) — Release notes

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