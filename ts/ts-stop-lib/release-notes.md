# StOP Library (`@vsirotin/ts-stop`) — Release notes

## Version: 3.15.2 build 119
test: #7 behaviour injection is temporarily off (interfaces, stubs and tests exist, no implementation yet): its tests (`test/sfsm/injection/`, `Sfsm.acceptedSignals`, `Sfsm.replaceDefinition`, tutorial `6-1-behaviour-injection`) are excluded in `jest.config.js` (Refs #7). No change of the library code.

## Version: 3.15.1 build 118
test: Tutorial example of the history target (turnstile with a service interrupt, `<<<2` and `<<<`): `test/sfsm/tutorial/2-2-1-history-target.test.ts`, 5 tests (Refs #6). The package content is unchanged.

## Version: 3.15.0 build 117
feat: History target `<<<n` (go back n transitions) with a bounded history of stack configurations, option `SfsmOptions.historyDepth`, validator rule 15 (Refs #4, #5).
fix: `VERSION` / `LIB_VERSION` equal the version of the package (3.14.1 reported 3.14.0); new test checks all version carriers.

## Version: 3.14.1 build 116
doc: README.md and DEVELOPMENT.md updated.

## Version: 3.14.0 build 115
dist: Project: ts/ts-stop-lib. Split from ts-stop; now a standalone cross-platform library exposing VERSION/LIB_VERSION. Node-only helpers (loadFAFromFile) moved to ts-stop-sdk.

## Version: 3.14.0 build 114
dist: Project split — ts-stop now split into `@vsirotin/ts-stop` (library) and `@vsirotin/ts-stop-sdk` (tools, skills, tutorial, Node helpers). Library is cross-platform (Node CJS + Browser ESM).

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