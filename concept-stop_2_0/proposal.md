# Proposal for new architecture in StOP 2.0  
  
## Overview

The StOP library and StOP-SDK  are  updated to version 2.0 based on experiance of using  of StOP 1.* library and SDK by development  of author's AI-agent platform (see https://mimoaia.web.app). 
Essential  not compatible changes:  
- new variant of library will process only extended Moor's  state machines,
- StOP library  will be more  object-oriented.  
- StOP library will use new, precisely defined semantic.  
- Model injection can be proceeded dynamically.

## Mathematial model

### Machine

A Moore Stacked Finite State Machine (Moore SFSM) $\mathcal{M}$ is the tuple

$$
\mathcal{M} = \left( S,\ \Sigma,\ O,\ r,\ p,\ \delta,\ \lambda \right)
$$

where:

- $S$ (**states**): a finite set of states.
- $\Sigma$ (**signals**): a finite set of input signals accepted by the machine.
- $O$ (**outputs**): a finite set of outputs (actions) generated on state entry.
- $r \in S$ (**root**): the only state without parent, named `ROOT`.
- $p$ (**parent function**): gives the parent of every state except the root, $p : S \setminus \{r\} \rightarrow S$.
- $\delta$ (**transition function**): a partial function that gives the next state for a state and a signal,
  $\delta : S \times \Sigma \rightharpoonup S$.
- $\lambda$ (**Moore output function**): a partial function that gives the output of a state,
  $\lambda : S \rightharpoonup O$. A state without output generates nothing on entry.

### State tree

The parent function $p$ makes $S$ a **tree** with the root $r$: from every state, following the parents leads to $r$.

- The **children** of a state $C$ are the states $s$ with $p(s) = C$.
- A state without children is **simple**; a state with children is **composed**. The root is composed.
- Two states are **siblings** if they have the same parent.

**Names.** Siblings have different names. The full name of a state is the path of names from the root, separated by
".", e.g. `ROOT.PAY.waiting`. Names of composed states are written in capitals (`ROOT`, `PAY`), names of simple states
are not (`idle`, `waiting`). The name `I` is reserved for initial states (see below).

### Transitions and kinds of states

A transition $\delta(s, e) = s'$ is **outgoing** for $s$ and **incoming** for $s'$. Transitions start only at simple
states and connect siblings only: if $\delta(s, e) = s'$, then $s$ is simple and $s'$ is a sibling of $s$ (or $s$
itself).

A simple state is, by its transitions:

- **initial**: only outgoing transitions;
- **transitive**: at least one incoming and at least one outgoing transition;
- **final**: only incoming transitions. A final state is one of
  - **exit**: its parent ends its work, the signal goes back to the composed states that contain the parent (see
    "Processing a signal").
  - **terminal**: the whole machine ends its work.

Every composed state $C$ has exactly one initial child, named `I` and written $\mathrm{init}(C)$. The machine starts in
$\mathrm{init}(r)$, `ROOT.I`.

### Stack

The stack holds the composed states that contain the current state and, on its top, the last entered simple state, if
there is one. It is written with the top on the right:

$$
\pi = c_1\, c_2 \cdots c_k\, [s]
$$

- $c_1 = r$, every $c_{i+1}$ is a child of $c_i$, all $c_i$ are composed;
- $s$, if present, is a simple child of $c_k$.

The stack is therefore the path from the root to its top: `ROOT PAY waiting` stands for `ROOT.PAY.waiting`.

The **current state** is the state the next signal is applied to: $s$ if present, otherwise $\mathrm{init}(c_k)$.

**Start.** The stack is $\pi_0 = r$, the current state is $\mathrm{init}(r)$, and the machine generates $\lambda(r)$.

### Processing a signal

A signal $e \in \Sigma$ is processed by **applying** $e$ to the current state.

1. **Apply $e$ to a simple state $s$:** if $\delta(s, e)$ is not defined, this is a *missing transition* (see below).
   Otherwise **enter** $s' = \delta(s, e)$ with $e$.
2. **Enter $s'$ with $e$:** if the top of the stack is a simple state, replace it by $s'$; otherwise push $s'$. Generate
   $\lambda(s')$. Then, by the kind of $s'$:
   - **composed:** apply $e$ to $\mathrm{init}(s')$. The initial state is passed through: it is not pushed and
     generates no output.
   - **exit:** remove $s'$ and its parent $p(s')$ from the stack. Then **return** $e$ (rule 3).
   - **terminal:** the machine is completed.
   - **transitive:** the signal is processed.
3. **Return $e$:** let $Q$ be the composed state on the top of the stack. If $\delta(\mathrm{init}(Q), e)$ is defined,
   apply $e$ to $\mathrm{init}(Q)$. Otherwise remove $Q$ from the stack and return $e$ again. If the stack is empty,
   this is a missing transition.

So one signal can enter several states: composed states down to a simple state, exit states up to a composed state
that accepts the signal.

**Missing transition.** If a missing transition occurs anywhere while $e$ is processed, $e$ is not processed: the
stack stays as it was before $e$, and no output is generated (the machine determines all states to enter before it
generates their outputs). The configuration of the machine decides whether a missing transition is reported as a
**warning** or as an **error**. A terminal state has no outgoing transitions, so every signal after the completion is
a missing transition.

### Consequences of the rules

1. **A composed state has incoming transitions only.** Signals are applied only to simple states (the current state or
   an initial state), so an outgoing transition of a composed state would never be used. A composed state is entered
   through its initial state and left through its exit states.
2. **A child of the root is no exit state.** Its exit would remove the root, the stack would be empty, and every
   signal leading to it would be a missing transition.
3. **A signal must come to an end.** A definition in which a signal can be applied endlessly is not valid, e.g. $e$
   leads from $\mathrm{init}(Q)$ into a composed state $C$, and $\mathrm{init}(C)$ leads with $e$ directly to an exit
   state of $C$: the exit returns $e$ to $Q$, and everything starts again.

### Example: a drink machine

The state tree, with the kind and the output $\lambda$ of each state:

```text
ROOT                                composed
├── I                               initial
├── idle                            transitive   "show menu"
├── PAY                             composed     "show price"
│   ├── I                           initial
│   ├── waiting                     transitive   "wait for coin"
│   ├── paid                        exit         "thank you"
│   └── cancelled                   exit         "return coins"
├── serving                         transitive   "serve drink"
└── off                             terminal     "switch off"
```

The transitions $\delta(s, e) = s'$:

| $s$                | $e$      | $s'$                 |
|--------------------|----------|----------------------|
| `ROOT.I`           | `power`  | `ROOT.idle`          |
| `ROOT.I`           | `coin`   | `ROOT.serving`       |
| `ROOT.I`           | `cancel` | `ROOT.idle`          |
| `ROOT.idle`        | `select` | `ROOT.PAY`           |
| `ROOT.idle`        | `power`  | `ROOT.off`           |
| `ROOT.serving`     | `take`   | `ROOT.idle`          |
| `ROOT.PAY.I`       | `select` | `ROOT.PAY.waiting`   |
| `ROOT.PAY.waiting` | `coin`   | `ROOT.PAY.paid`      |
| `ROOT.PAY.waiting` | `cancel` | `ROOT.PAY.cancelled` |

`ROOT.I` has two tasks: `power` starts the machine, `coin` and `cancel` say how `ROOT` continues after the exits of
`ROOT.PAY`.

A run (the stack is written as the path of short names, see "Stack"):

| Signal   | What happens                                                                                                                       | Stack after        | Outputs                   |
|----------|------------------------------------------------------------------------------------------------------------------------------------|--------------------|---------------------------|
| (start)  | current state `ROOT.I`                                                                                                             | `ROOT`             | –                         |
| `power`  | `ROOT.I` → `ROOT.idle`: push                                                                                                       | `ROOT idle`        | show menu                 |
| `select` | `ROOT.idle` → `ROOT.PAY`: replace; apply `select` to `ROOT.PAY.I`; `ROOT.PAY.I` → `ROOT.PAY.waiting`: push                         | `ROOT PAY waiting` | show price, wait for coin |
| `take`   | no transition for `take` from `ROOT.PAY.waiting`: missing transition (warning or error)                                            | `ROOT PAY waiting` | –                         |
| `coin`   | `ROOT.PAY.waiting` → `ROOT.PAY.paid`: replace; exit: remove `ROOT.PAY.paid` and `ROOT.PAY`; return `coin` to `ROOT`; `ROOT.I` → `ROOT.serving`: push | `ROOT serving`     | thank you, serve drink    |
| `take`   | `ROOT.serving` → `ROOT.idle`: replace                                                                                              | `ROOT idle`        | show menu                 |
| `power`  | `ROOT.idle` → `ROOT.off`: replace; terminal: the machine is completed                                                              | `ROOT off`         | switch off                |







Loading  
Injection  
  
Context  



Command processing

Exception  
Stack resume
Object orienting
State as object  
Signal as object  
Deseialisation

Architrcture

The image below shows main elements of StOP 2.0 architecture.  

![Main elements of the StOP 2.0 architecture](diagrams/components.png)

It is similar to proven architecture of StOP 1.x, but some important elements and theit semantic are wxtended.

