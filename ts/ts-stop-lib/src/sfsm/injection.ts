import { FaDefinition, Transition } from './types';

/**
 * One action of an injected command: `[name, ...args]`, all strings, at least
 * the name. The host says what an action does by a callee (see
 * BehaviourInjector), e.g. `["useContext", "agents:a:x"]`.
 */
export type InjectedAction = [string, ...string[]];

/** An injected command and its actions, run in order: `[command, [action, ...]]`. */
export type InjectedCommand = [string, InjectedAction[]];

/**
 * The replacement of one row of an FA of the base definition by one or many
 * rows, inserted in the place of the old row.
 */
export interface FaReplacement {
    /** Name of the FA in the base definition. */
    fa: string;
    /** The row of the base definition that is replaced. */
    substitutable: Transition;
    /** The rows that take its place, in this order (at least one). */
    substitute: Transition[];
}

/**
 * A behaviour injection: replacements of rows of the base definition and the
 * injected commands used by the new rows.
 *
 * ```json
 * {
 *   "replacements": [
 *     { "fa": "TURNS", "substitutable": ["I", "CM>Ready", "I"],
 *       "substitute": [["I", "CM>Ready", "DR:A", "DR.processA"]] }
 *   ],
 *   "sfsm-commands": [["DR.processA", [["useContext", "agents:a:x"]]]]
 * }
 * ```
 *
 * Every `substitutable` refers to the base definition, not to another
 * injection. Checked by InjectionValidator.
 */
export interface BehaviourInjection {
    replacements: FaReplacement[];
    /** The injected commands; a command may serve several replacements. */
    'sfsm-commands'?: InjectedCommand[];
}

/**
 * The base definition with the replacements applied: each substitutable row
 * is replaced in place by its substitute rows. The base is not changed.
 * Works with the compact and the extended format.
 * @throws Error when an FA or a substitutable row is missing in the base.
 */
export function buildInjectedDefinition(base: FaDefinition, injection: BehaviourInjection): FaDefinition {
    throw new Error('buildInjectedDefinition: not implemented');
}
