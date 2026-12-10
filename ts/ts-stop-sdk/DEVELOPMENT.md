# StOP SDK (`@vsirotin/ts-stop-sdk`) — Development

This is the developer-facing SDK for support of the StOP (State-Oriented Programming) software development paradigm. It provides the tutorials, skills for AI-Agents and CLI tools for creating, validating and using in production Stacked Finite Machines (SFSMs).

## 1. Project description

The SDK contains the non-core developer content of StOP:
- **Tutorial** (`tutorial/`) — 5 chapters
- **AI-agent skills** (`ai/skills/`) — 3 diagram skills and the `state-oriented-programming` skills
- **CLI tools** (`scripts/`) — FA processing and validation utilities
- **Node-only helpers** — `loadFAFromFile`, `loadFAFromURL` (in `src/`)
- **Tests** — CLI and Node integration tests

The core library (`Sfsm` engine, pure FA utilities, component bases) is provided by
`@vsirotin/ts-stop` (see `ts/ts-stop-lib/`).

## 2. Development-Dependencies

During development use last version ts-stop library.

The CLI scripts resolve the library via `require('@vsirotin/ts-stop/sfsm')`.

## 3. How to build

```bash
cd ts/ts-stop-sdk
npm run build
```

This compiles the Node-only `src/` into `lib/`.

## 4. Unit testing

```bash
cd ts/ts-stop-sdk

# Run tests
npm test

# Run tests with coverage report
npm run test:coverage
```

The test suite covers the CLI tools (`run-fa`, `validate-fa`, `merge-fas`,
`merge-fas-from-dir`, `json-to-drawio`, `drawio-to-json`, `compare-compact-jsons`,
`render-drawio`; its real rendering runs only where the draw.io VS Code extension
and Chrome are installed, elsewhere it is skipped)
and the Node-only helpers (`loadFAFromFile`, `loadFAFromURL`).

The tests of the diagram tools (`test/sfsm/drawio-tools.test.ts`) check that the
XML is well-formed, that every state and transition is in the diagram, the shape
of history targets and the round trip JSON → draw.io → JSON. They cannot check
the layout: see section 6.

## 5. Local integration testing

Please note: VS Code Explorer may not immediately reflect changes made by the scripts. Therefore, if you are using VS Code, please check removing and creation new subdirectories in the `node_modules` folder with the file system explorer (or terminal).

To test with the local (not already published) version of `ts-stop-lib` (without publishing):

1. Clear node_modules/@vsirotin/ts-stop manual or with script (from project directory):

```bash
bash dev-scripts/clear-ts-stop-lib.sh
```
2. Install local version of @vsirotin/ts-stop  with script (from project directory):

```bash
bash dev-scripts/install-ts-stop-lib.sh
```
3. Process unit test (see section 4)

## 6. Visual check of the diagram tools

The tests check the data of a diagram, not how it looks. After a change of
`json-to-drawio.js` or `drawio-to-json.js`, a human tester checks both directions
in draw.io (desktop app or https://app.diagrams.net).

Test data: `test/sfsm/test-data/drawio/`
- `turnstile-service.json` — the turnstile with the `CheckCoin` sub-FA and a
  service interrupt with the history target `<<<2` (tutorial chapter 2);
- `turnstile-service-short.json` — the same with `<<<`;
- `special-names.json` — names with `&`, `"` and `<…>`;
- `target-initial.json` — transitions back to the initial state `I` (from the joker `*`,
  also with the signal `*`) and self-loops of `I`;
- `sub-fa-shared.json` — the sub-FA `Pay` used in two FAs (`Shop` and `Rent`).

### 6.1 JSON → draw.io

```bash
cd ts/ts-stop-sdk
mkdir -p TMP/drawio-check
for f in turnstile-service turnstile-service-short special-names target-initial sub-fa-shared; do
  node scripts/json-to-drawio.js test/sfsm/test-data/drawio/$f.json TMP/drawio-check/$f.drawio
done
```

Open each `.drawio` file of `ts/ts-stop-sdk/TMP/drawio-check/` in draw.io (in VS Code: click it in the
Explorer, the draw.io extension opens it) and check. (`node scripts/render-drawio.js <file>.drawio <file>.png`
renders a file to PNG with draw.io's own viewer from the draw.io VS Code extension, in headless Chrome,
`--fa=<FA>` only one FA;
the agent skill `sfsm-compare-json-uml-diagram` uses it for a first look.)

- [ ] The file opens without an error message.
- [ ] Every FA is a container with its name (`Turnstile`, `CheckCoin`, `Shop & Co`); no state covers the name.
- [ ] The initial state is a black dot; ordinary states are rounded boxes; the sub-FA
      `CheckCoin` is a light-coloured box inside `Turnstile`, and the body of the `CheckCoin`
      container has the same colour (`Turnstile` itself is white); the states are white; exit states (`E_OK`, `E_Rejected`,
      `E_Closed`) are circles (ellipses for long names) with a thick border; a line to
      them ends on the ellipse, not beside it.
- [ ] The history target is a small circle labelled `↶2` (`turnstile-service`) or
      `↶` (`turnstile-service-short`, `special-names`), not a box labelled `<<<2`.
- [ ] The joker row `["*", "service", …]` starts at a dashed box "any state (*)".
- [ ] Every transition has an arrow and a readable label next to its line (signal, and
      target and command on a second line if there is a command), e.g. `test-ok` /
      `/ <<<2:resume`. The parallel transitions `CheckCoin → locked` are two lines,
      `weight-bad` and `form-bad`.
- [ ] `special-names`: the labels show `Shop>say "hi"`, `Shop>a&b` and
      `Shop.greet <loud>` literally (nothing is swallowed as HTML).
- [ ] No state overlaps another state, no label covers a state or another label, no line
      crosses a state. (Lines may cross each other; note layouts that are hard to read.)
- [ ] Moving an FA container moves its states and lines with it.
- [ ] `target-initial`: the lines to `I` end at the black dot; the self-loops of `I` in
      `Turns` are two separate loops on the right of the dot, each with its label.
- [ ] `sub-fa-shared`: the boxes `Pay` in `Shop` and in `Rent` and the body of the `Pay`
      container have one colour; `Rent` has another; `Shop` is white.

### 6.2 draw.io → JSON

1. In draw.io, open `TMP/drawio-check/turnstile-service.drawio`, move some states
   and containers, and save it.
2. Convert it back and compare:

```bash
node scripts/drawio-to-json.js TMP/drawio-check/turnstile-service.drawio TMP/drawio-check/back.json
node scripts/compare-compact-jsons.js test/sfsm/test-data/drawio/turnstile-service.json TMP/drawio-check/back.json
```

- [ ] `compare-compact-jsons` prints `FILES ARE IDENTICAL` (exit code 0): moving
      cells does not change the data.
- [ ] Change the signal of one transition in draw.io (Edit Style, `sfsmSignal=…`),
      save, convert again: `compare-compact-jsons` prints `FILES DIFFER` (exit code 1)
      and names exactly this transition.
- [ ] Draw a new arrow by hand (without SFSM style), save, convert again: the arrow
      does not appear in the JSON (only cells with SFSM metadata are read).

Remove `TMP/drawio-check` afterwards (it is ignored by git). The agent skill `sfsm-compare-json-uml-diagram`
runs the automatic part of these checks.

## 7. Publishing

1. Build and test the SDK (sections 3 and 4) with the published version of
   `@vsirotin/ts-stop` it depends on (`dependencies` in `package.json`).
2. Check the visual check of section 6 if the diagram tools changed, and the
   local integration test in `ts/ts-stop-test-node` (see its `DEVELOPMENT.md`).
3. Update the version in `package.json`, `package-lock.json` (top level and
   `packages[""]`) and `version.json`, and commit the change.
4. Build from scratch (`lib/` is not in git, `npm publish` takes what is there)
   and check the version and the files:

```bash
cd ts/ts-stop-sdk
npm run clean && npm run build && npm publish --dry-run
```

5. Publish the package to npm:

```bash
npm publish --access public
```