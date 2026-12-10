# StOP Tutorial. Chapter 6: Behaviour Injection

> **Planned, not implemented yet** ([#7](https://github.com/vsirotin/StOP/issues/7)). This chapter describes the
> behaviour injection as it is designed; the classes and the CLI tool `validate-injection` exist only as
> interfaces and throw (or print) "not implemented". Do not use them yet.

## 6.1 Why inject behaviour?

The SFSM of an application is designed, reviewed and tested together with its code. Sometimes
the same machine has to behave a little differently for a while: on a special day, for one
customer, for one AI agent. Writing a new definition for every case and shipping it with the
code does not scale; changing the definition by hand while the machine runs is dangerous.

A **behaviour injection** is a small piece of data that says *"in this FA, use these rows
instead of that row"*. It is applied to the **running** SFSM and can be taken back at any time.
The machine keeps its stack and its history (chapter 2, §4.2): it does not restart.

An injection can bring its own commands. Their bodies are not code but lists of **actions**:
named calls of functions that the host application provides. So an injection can be stored in a
database or sent over the network, and still cannot run anything the host does not offer.

Compared with `updateCompactFA` / `updateFullFA` (chapter 4, §4.6), which change definition
*files* during development, an injection works at runtime, on a definition that stays unchanged
(the **base**), and is reversible.

## 6.2 The example: a festival day for the turnstile

We start from the turnstile of chapter 2, §4.2 — the base definition:

```json
{
  "Turnstile": [
    ["I",           "start",        "locked"],
    ["locked",      "coin",         "CheckCoin"],
    ["CheckCoin",   "coin-ok",      "unlocked",    "unlock"],
    ["CheckCoin",   "weight-bad",   "locked"],
    ["CheckCoin",   "form-bad",     "locked"],
    ["unlocked",    "push",         "locked"],
    ["*",           "service",      "maintenance", "stop"],
    ["maintenance", "service-done", "testing",     "self-test"],
    ["testing",     "test-ok",      "<<<2",        "resume"]
  ],
  "CheckCoin": [
    ["I",               "coin",       "checking-weight", "check-weight"],
    ["checking-weight", "weight-ok",  "checking-form",   "check-form"],
    ["checking-form",   "coin-ok",    "E_OK"],
    ["checking-weight", "weight-bad", "E_Rejected"],
    ["checking-form",   "form-bad",   "E_Rejected"]
  ]
}
```

On a festival day, visitors may also pay with a **festival chip**. The chip goes into the coin
slot, but it is lighter than a coin, so the weight check reports `weight-bad`. On a normal day
that rejects the coin. On the festival day the turnstile should read the chip instead:

```json
{
  "replacements": [
    {
      "fa": "CheckCoin",
      "substitutable": ["checking-weight", "weight-bad", "E_Rejected"],
      "substitute": [
        ["checking-weight", "weight-bad", "FE:reading-chip", "FE.read-chip"],
        ["FE:reading-chip", "coin-ok",    "E_OK",            "FE.welcome$"],
        ["FE:reading-chip", "form-bad",   "E_Rejected",      "FE.reject-chip"]
      ]
    }
  ],
  "sfsm-commands": [
    ["FE.read-chip",   [["display", "Reading your festival chip ..."], ["read-chip"]]],
    ["FE.welcome$",    [["display", "Welcome to the festival!"], ["count-visitor", "festival"]]],
    ["FE.reject-chip", [["display", "This chip is not valid"], ["beep", "3"]]]
  ]
}
```

- **`replacements`** — a list. Each replacement names an FA of the base, **one** row of it (the
  `substitutable`) and **one or many** rows that take its place (the `substitute`). The new rows
  are inserted exactly where the old row was: the order of the rows matters when the engine looks
  for a matching row. An injection may have many replacements, also several in one FA; every
  `substitutable` is a row of the base.
- **`sfsm-commands`** — the injected commands: `[command, [action, ...]]`. An action is
  `[name, argument, ...]`, all strings. A command may be used by several rows.
- **Names.** The new state, signals and commands carry the prefix `FE` of the injection (`FE:`,
  `FE>`, `FE.`), a variant of the name conventions of chapter 3, §3.3. Then it is easy to see in
  a log which steps come from an injection.
- **Leaving the new states.** The chip reader reports with the signals that the turnstile already
  understands: `coin-ok` for a valid chip, `form-bad` for an invalid one. `CheckCoin` leaves through
  its existing exits, and the rows of `Turnstile` handle the forwarded signals as before. This is
  not an accident: the next section explains why `Turnstile`, the root, cannot be replaced while
  the turnstile runs.
- **`$` at the end of a command name** (`FE.welcome$`) means, as for every command: the command
  gets the data of the signal (here: the number of the chip). Commands without `$` get no data.

## 6.3 Actions: the host says what they do

The injection only *names* actions. The host gives every action name a function, a **callee**:

```typescript
import { BehaviourInjector, Sfsm, wireSfsm } from '@vsirotin/ts-stop/sfsm';

const sfsm = new Sfsm(turnstileWithServiceFa);
wireSfsm(sfsm, [gate, chipReader]);             // the hub executes "unlock", "check-weight", ...

const injector = new BehaviourInjector(sfsm, {
    actions: {
        'display':       ([text]) => panel.show(text),
        'read-chip':     () => chipReader.read(),
        'count-visitor': ([event], chip) => counter.add(event, chip as string),
        'beep':          ([times]) => buzzer.beep(Number(times)),
    },
});
```

A callee has the type `ActionCallee = (args: readonly string[], data?: unknown) => void`: it gets
the arguments of the action and the data of the command.

The injector is created **after** the definition is loaded and the command receivers are wired.
It takes the loaded definition as the base of every injection and puts itself between the SFSM
and the receiver that was set before (here: the hub of `wireSfsm`):

- an **injected command** (one of `sfsm-commands`) is executed by the injector: its actions run
  synchronously, in their order. An action that throws stops the remaining actions of the
  command; the error propagates like an error of a command receiver. A callee that has to wait
  (e.g. for the network) starts the work and returns; it reports the result later with a signal.
- **every other command** goes unchanged to the previous receiver.

## 6.4 Apply, switch, revert

```typescript
sfsm.receiveSignal('start');                    // Turnstile: locked

const result = injector.apply(festival);        // { ok: true, staleHistory: [] }

sfsm.receiveSignal('coin');                     // CheckCoin: checking-weight
sfsm.receiveSignal('weight-bad');               // CheckCoin: FE:reading-chip
                                                //   display "Reading your festival chip ...", read-chip
sfsm.receiveSignal('coin-ok', 'chip-4711');     // CheckCoin: E_OK, command "FE.welcome$":
                                                //   display "Welcome to the festival!",
                                                //   count-visitor ["festival"] with data "chip-4711";
                                                // then Turnstile: unlocked, command "unlock"
sfsm.receiveSignal('push');                     // Turnstile: locked

injector.apply(null);                           // the festival is over: the base again
injector.getInjection();                        // null
```

`apply` either succeeds or changes nothing. It returns `{ ok: true, staleHistory }` or
`{ ok: false, reason }`, where the reason names the problem. It refuses an injection when:

- **a replaced FA is on the stack** — of the new injection or of the one in force. Rows cannot be
  exchanged under the feet of an FA that is running. While a coin is checked, the stack is
  `['Turnstile', 'CheckCoin']`, and `apply(festival)` returns
  `{ ok: false, reason: 'the replaced FA "CheckCoin" is on the stack' }`. Apply it when the
  turnstile is `locked`. For the same reason the root FA, which is always on the stack, cannot be
  replaced at runtime.
- **the injection is not valid** — see §6.6.

Switching from one injection to another is one call, `apply(other)`: every injection is built
on the base, never on the injection in force. `apply(null)` goes back to the base.

`apply` must not be called while the SFSM processes a signal, e.g. from a command receiver or
from an action: it throws. Call it between two signals.

**The stack and the history are kept.** This is the point of an injection, and also the point
where the designer of the SFSM has to think. Suppose the technician interrupts a chip check:

```typescript
injector.apply(festival);
sfsm.receiveSignal('coin');
sfsm.receiveSignal('weight-bad');               // CheckCoin: FE:reading-chip
sfsm.receiveSignal('service');                  // Turnstile: maintenance, CheckCoin popped

injector.apply(null);
// { ok: true, staleHistory: ['CheckCoin:FE:reading-chip'] }
```

`CheckCoin` is no longer on the stack, so the festival can end. But the history still remembers
the stack before `service`, with `CheckCoin` in `FE:reading-chip` — a state that the base does
not have. After `service-done` and `test-ok`, `<<<2` would lead back into it. `apply` does not
guess what is right here; it **reports** such history entries as `"<FA>:<state>"`. The designer
decides:

- apply injections only in quiet states (here: `locked`), where nothing can lead back into a
  replaced FA; or
- clear the history with the injection: `injector.apply(null, { clearHistory: true })`. Then
  `test-ok` finds too little history, which is a missing transition (chapter 2, §4.2), and the
  definition should say what happens in that case.

## 6.5 Which signals are accepted now?

With an injection, the set of possible next steps changes. `sfsm.getAcceptedSignals()` lists the
signals that the current stack accepts: the signals of the rows from the active state of each FA
on the stack (or from the joker state `*`), the head FA first, then its ancestors, each signal
once. The joker signal itself is not listed.

```typescript
// festival, after 'coin' and 'weight-bad': stack ['Turnstile', 'CheckCoin'], head FE:reading-chip
sfsm.getAcceptedSignals();   // ['coin-ok', 'form-bad', 'weight-bad', 'service']
```

`coin-ok` and `form-bad` come from the injected rows of `CheckCoin`; `weight-bad` and `service`
from `Turnstile`, which is in its state `CheckCoin` (and has the joker row for `service`). This is
useful also without injections — for example to tell an AI agent which steps are allowed now.

## 6.6 Validation

A wrong injection is refused by `apply`, but it is better to find the problem earlier, when the
injection is written. `InjectionValidator` checks an injection against its base:

```typescript
import { InjectionValidator } from '@vsirotin/ts-stop/sfsm';

const result = new InjectionValidator().validate(base, festival, {
    actions: ['display', 'read-chip', 'count-visitor', 'beep'],
});
// { valid: true, errors: [], warnings: [] }
```

| Rule | Check | Level |
|---|---|---|
| I1 | the FA of a replacement exists in the base | error |
| I2 | the `substitutable` row exists in that FA | error |
| I3 | the `substitutable` rows of the injection are distinct | error |
| I4 | the injection, its rows and its actions are well-formed | error |
| I5 | every command of a `substitute` row is defined in `sfsm-commands` or is a known command | error |
| I6 | a command of `sfsm-commands` is used by no row | warning |
| I7 | an action is not one of `actions` (checked when `actions` is given) | error |
| I8 | the result has a `FaValidator` error (chapter 4, §4.4) that the base does not have | error |
| I9 | two rows of one FA have the same from-state and signal: one hides the other | error |
| I10 | a new state has no way out: no row from it, and it is not an exit state | warning |
| I11 | an injected command is also a known command: two receivers for one command | error |
| I12 | a new command or signal does not have the form `<prefix>.<command>` / `<prefix>><signal>` | warning |

**Known commands** are the commands executed by the receivers of the host. By default the
validator takes the commands of the base definition; the option `knownCommands` gives them
explicitly. `apply` validates with the actions of the injector and the commands of the previous
receiver, so a check with the same options before `apply` gives the same answer.

A typo is found at once:

```typescript
// "substitutable": ["checking-weight", "weight-bad", "E_Reject"]
// errors: [{ rule: 'I2', type: 'error', faName: 'CheckCoin',
//            message: 'row ["checking-weight","weight-bad","E_Reject"] not found in FA "CheckCoin"', ... }]
```

The same check from the command line (chapter 4, §4.8):

```bash
node scripts/validate-injection.js <base.json> <injection.json> [output.json] \
    [--actions=display,read-chip,count-visitor,beep] [--known-commands=unlock,check-weight]
```

It prints the report as JSON, like `validate-fa`, and exits with 0 if there is no error, 1
otherwise.

The validator cannot see everything. Whether an injected state is a sensible place to stop, and
whether an interrupt may lead back into a replaced FA (§6.4), stays the responsibility of the
designer of the SFSM.

A runnable version of the examples of this chapter is available as a unit test:
`6-1-behaviour-injection.test.ts`.
