[![npm](https://img.shields.io/npm/v/@vsirotin/ts-stop?sort=semver&logo=npm)](https://www.npmjs.com/package/@vsirotin/ts-stop)
[![npm type definitions](https://img.shields.io/npm/types/@vsirotin/ts-stop?logo=typescript)](https://www.npmjs.com/package/@vsirotin/ts-stop)
[![npm](https://img.shields.io/npm/dt/@vsirotin/ts-stop?logo=npm)](http://npm-stat.com/charts.html?package=@vsirotin/ts-stop)
[![npm](https://img.shields.io/npm/dw/@vsirotin/ts-stop?logo=npm)](http://npm-stat.com/charts.html?package=@vsirotin/ts-stop)

![badge-nodejs](https://img.shields.io/badge/platform-jsNode-F8DB5D.svg?style=flat)
![badge-browser](https://img.shields.io/badge/platform-jsBrowser-F8DB5D.svg?style=flat)

# StOP Library — `@vsirotin/ts-stop`

The cross-platform TypeScript/JavaScript core library of **State Oriented Programming (StOP)**. This paradigm enables drastically accelerated AI-agent supported or manual development processes and is explained in detail in the partner project [ts-stop-sdk](../ts-stop-sdk/).

State Oriented Programming (StOP) is a programming paradigm that focuses on explicit state management and transformation.

This package contains the pure, platform-independent library for building **Stacked Finite State Machines (SFSM)**. It has **no Node.js or DOM dependencies**, so it can be used in:

- **Node.js** (CommonJS via `require`)
- **Browsers** (ES modules via `import`)
- Any bundler (Webpack, Vite, Rollup, esbuild)


## Install

```bash
npm install @vsirotin/ts-stop
```


## History target `<<<n`

A transition with the target `<<<n` goes back n transitions (`<<<` is the same as `<<<1`). It is typically used to
return to the interrupted state, also inside nested state machines, without listing every state that can be
interrupted:

```json
{
  "APP": [
    ["I",        "start",     "WORK"],
    ["WORK",     "interrupt", "X:Paused"],
    ["X:Paused", "resume",    "<<<", "UI.refresh"]
  ],
  "WORK": [
    ["I",        "start",     "W:Step 1"],
    ["W:Step 1", "next",      "W:Step 2"],
    ["W:Step 2", "done",      "E_ok"]
  ]
}
```

In `W:Step 2`, the signal `interrupt` leads to `X:Paused` and `resume` back to `W:Step 2` in `WORK`.

- Before every transition that changes the stack, the engine records the stack configuration (all frames with their
  states). Transitions that leave the stack unchanged are not recorded.
- `<<<n` restores the configuration of n transitions back and removes those n entries. The signal is not forwarded,
  the command of the transition is sent.
- If fewer than n entries are recorded, or the frames below the matched state machine differ from the current ones,
  the signal is handled like a missing transition (`byMissingTransition`).
- A malformed target (`<<<0`, `<<<x`) throws an error; `FaValidator` reports it as rule 15.
- `SfsmOptions.historyDepth` sets the number of recorded configurations (default 10); `0` switches the history off.


## Development

See [DEVELOPMENT.md](./DEVELOPMENT.md) for build and test instructions.

## License

This project is dual-licensed:

- **[Apache 2.0](./LICENSE-PUBLIC.md)** — Free for open-source, academic, and small commercial use
- **[Commercial License](./LICENSE-COMMERCIAL.md)** — For organizations with 10+ employees or projects with $10,000+ annual revenue

**Quick Summary:**
- ✅ Free for individuals and small teams (< 10 employees)
- ✅ Free for non-commercial and low-revenue projects (< $10K/year)
- 📧 Commercial licensing available — contact the author (don't worry, the commercial terms are reasonable :-)