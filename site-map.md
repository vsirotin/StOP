# Site map

Where things are in this workspace, for humans and coding agents. This file owns the workspace structure; other
documents link here instead of copying it. It lists directories only, no single files.

## Repository layout

The git root is `StOP/`. GitHub repository: `vsirotin/StOP`.

| Directory | Content |
|-----------|---------|
| `ts/` | The TypeScript implementation of StOP: four sub-projects (next section). |
| `scripts/` | Workspace scripts: tests of all sub-projects, commit. |
| `concept-stop_2_0/` | Concept of StOP 2.0, work in progress: proposal (mathematical model of the Moore SFSM, architecture) and its diagrams (`diagrams/`). |
| `.github/skills/` | Rules for coding agents (see "Skills"). |
| `.github/workflows/` | CI: build and tests of `ts-stop-lib` and `ts-stop-sdk`. |
| `.github/hooks/` | Session hooks of GitHub Copilot. |
| `.vscode/` | VS Code settings and launch configurations. |
| `TMP/` (not in git) | Plans, issue notes and scratch files of agents. |

## Sub-projects (`ts/`)

Each sub-project has its own version, `release-notes.md` and `DEVELOPMENT.md`.

| Directory | Content |
|-----------|---------|
| `ts/ts-stop-lib/` | Core library, npm package `@vsirotin/ts-stop`: the `Sfsm` engine and FA tools, no Node.js or DOM dependencies; builds for Node.js (CJS) and browsers (ESM). |
| `ts/ts-stop-sdk/` | SDK, npm package `@vsirotin/ts-stop-sdk`: CLI scripts, tutorial, AI skills, Node-only helpers; depends on `@vsirotin/ts-stop`. |
| `ts/ts-stop-test-node/` | Node.js integration test of the SDK (uses the local build through `file:../ts-stop-sdk`). |
| `ts/ts-stop-test-angular/` | Angular application that checks that the library loads and works in a browser framework. |

## `ts/ts-stop-lib/`

| Directory | Content |
|-----------|---------|
| `src/` | Sources (`src/sfsm/`: engine, injection; `src/sfsm/tools/`: validators and FA tools). |
| `test/` | Jest tests; `test/sfsm/tutorial/` the examples of the SDK tutorial, `test/sfsm/test-data/` FA definitions. |
| `lib/` (not in git) | Build output, made by `npm run build`, CI and the publisher. |

## `ts/ts-stop-sdk/`

| Directory | Content |
|-----------|---------|
| `src/` | Node-only helpers (e.g. loading FA files). |
| `scripts/` | CLI tools, shipped with the package: FA tools (`reduce-fa`, `merge-fas`, `validate-fa`, `run-fa`, …) and the diagram tools (`json-to-drawio`, `drawio-to-json`, `compare-compact-jsons`, `render-drawio`). |
| `tutorial/` | Tutorial in chapters; `tutorial/images/` its images. |
| `ai/skills/` | AI skills shipped with the package (diagram skills, `state-oriented-programming/`). |
| `test/` | Jest tests; `test/sfsm/test-data/` their data (`drawio/` for the diagram tools). |
| `dev-scripts/` | Scripts for development against a local build of `ts-stop-lib`. |
| `lib/` (not in git) | Build output. |
| `TMP/` (not in git) | Scratch files, e.g. diagrams of the visual check (`drawio-check/`). |

## Skills (`.github/skills/`)

`angular/`, `bug-fixing/`, `common-development/`, `feature-development/`, `post-task/`, `testing/` and `typescript/` are
symlinks to the shared collection `aisse-collection` (`/Users/viktorsirotin/VSCodeProjects/aisse-collection`); a change
there affects every project that links it. The other skills are local to this workspace.

The diagram skills `sfsm-*` exist twice: in `.github/skills/` for agents working in this workspace and in
`ts/ts-stop-sdk/ai/skills/`, shipped with the SDK. Keep both copies identical.

| Directory | Use it for |
|-----------|-----------|
| `sfsm-json-to-uml-diagram/` | FA definition (compact JSON) → draw.io UML state diagram; lessons for changing `json-to-drawio`. |
| `sfsm-uml-diagram-to-json/` | draw.io diagram → FA definition. |
| `sfsm-compare-json-uml-diagram/` | Check a diagram against its JSON in both directions, with a look at the rendered diagram. |
| `state-oriented-programming/` | Business modelling (`business-modeler/`) and extending SFSM definitions (`stop-sfsm-extender/`). |
| `feature-development/`, `bug-fixing/`, `common-development/`, `testing/` | Shared development rules. |
| `typescript/`, `angular/` | Language and framework rules. |
| `post-task/` | Version bump, release notes, commit proposal. |

## Temporarily off

| What | Where | State |
|------|-------|-------|
| #7 behaviour injection | `ts/ts-stop-lib/src/sfsm/` (stubs), `ts/ts-stop-lib/test/sfsm/injection/` and further #7 tests of `ts-stop-lib`, the `validate-injection` test of `ts-stop-sdk`, tutorial chapter 6 of the SDK | **Temporarily off.** Interfaces, tutorial chapter and tests exist, the implementation does not; chapter 6 and the SDK README say so ("planned, not implemented yet"). Do not publish `ts-stop-lib` before #7 is done: its stubs are exported. The #7 tests are excluded in the jest configurations of `ts-stop-lib` and `ts-stop-sdk` (patterns marked `#7`); remove these patterns when the work on #7 resumes. |
