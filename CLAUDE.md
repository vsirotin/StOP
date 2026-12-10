# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

StOP (State Oriented Programming) is a programming paradigm with explicit states: a system is described by stacked
finite automata (SFSM). This workspace holds its TypeScript implementation in four sub-projects under `ts/`: the core
library `@vsirotin/ts-stop`, the SDK `@vsirotin/ts-stop-sdk` (CLI tools, tutorial, AI skills) and two integration
projects (Node.js, Angular). The git root is this directory.

**Where things are:** [`site-map.md`](site-map.md) maps directories and skills, and lists what is temporarily off.
Each sub-project has its own `DEVELOPMENT.md` (build, tests, publishing).

## Commands

```bash
scripts/test-all.sh                                   # build ts-stop-lib and ts-stop-sdk, run the tests of all four sub-projects
cd ts/ts-stop-lib && npm run build && npm test        # library: build (CJS + ESM) and jest tests
cd ts/ts-stop-sdk && npm run build && npm test        # SDK: build and jest tests
npx jest test/sfsm/drawio-tools.test.ts               # one test file (in the sub-project directory)
cd ts/ts-stop-sdk && node scripts/json-to-drawio.js <fa.json> <out.drawio>            # FA definition → draw.io diagram
cd ts/ts-stop-sdk && node scripts/render-drawio.js <in.drawio> <out.png> [--fa=<FA>]  # look at a diagram
```

The SDK depends on the published `@vsirotin/ts-stop` (npm), not on the local library. `render-drawio.js` needs Google
Chrome and the VS Code extension `hediet.vscode-drawio`; without them it exits with 2.

## Conventions

- **Versions.** Each sub-project has its own version. Its carriers must agree: `version.json` (`version`, `build`,
  `datetime`), `package.json`, `package-lock.json` (top-level `version` and `packages[""].version`); in `ts-stop-lib`
  also `src/version.ts` (`VERSION`, checked by `test/version.test.ts`). `build` grows by 1 on every change.
- **Release notes.** `release-notes.md` of the sub-project, newest first, in the form of its entries:
  `## Version: X.Y.Z build N`, then one line per change `<prefix>: <text> (Refs #n)`.
- **Issues.** Work belongs to a GitHub issue: `Refs #n` in release notes and commit texts, `Closes #n` when it is done.
- **Diagrams.** After a change of the diagram tools, render the diagrams and look at them (skills
  `sfsm-json-to-uml-diagram` and `sfsm-compare-json-uml-diagram`); the visual check of `ts/ts-stop-sdk/DEVELOPMENT.md`
  is a task for a human.
- **Skill copies.** The `sfsm-*` diagram skills exist in `.github/skills/` and in `ts/ts-stop-sdk/ai/skills/`: change both.

## Project rules (from `.github/skills/` and the owner)

- **Interfaces with tests.** A new interface comes with its tests in the same step (tests first); never stop for a
  review after stubs alone.
- **Tests of the layout, not only the data.** A change of `json-to-drawio` is tested on the geometry of the diagram
  (see the lessons in `.github/skills/sfsm-json-to-uml-diagram/SKILL.md`).
- **Whole-file responsibility.** After editing a file, review the entire file. Texts describe the current state, not
  its history.
- **Radical simplicity.** Nothing for speculative future steps.
- Plans and scratch files go in `TMP/` (not in git).
- `site-map.md` owns the workspace structure. It describes directories only: update it when directories are added,
  moved or removed, and when something is switched off or on again ("Temporarily off").
- **Post-task checklist** (`.github/skills/post-task/SKILL.md`), applied only when the user explicitly asks for it.
  This takes precedence over the skill, which says that it is applied automatically. A request for a post-task covers
  all changes since the last one. Steps:
  1. For every sub-project changed: bump its version in all carriers (see "Versions"). Always increment `build` and
     update `datetime`.
  2. Add an entry at the top of its `release-notes.md` (below the header).
  3. Write the commit message to `commit-text-proposal.txt` in the workspace root (not in git): one part per
     sub-project, `<prefix>: Project: ts/<sub-project>. Version: X.Y.Z build N. <label>. <details>`; changes outside the
     sub-projects as `<prefix>: Project: <directory>. <details>`; end with the checks that were run.
  4. Commit only when the user explicitly asks, using `scripts/make-commit.sh`, never `git commit` directly. The
     script runs `scripts/test-all.sh` (a failing test stops the commit), then commits everything (`git add -A`) with
     the text of `commit-text-proposal.txt` and pushes. So the working tree must hold only what belongs in the commit.
