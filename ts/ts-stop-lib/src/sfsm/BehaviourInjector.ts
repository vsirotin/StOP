import { Sfsm } from './Sfsm';
import { BehaviourInjection } from './injection';

/**
 * The host function behind an action name. Called synchronously when the SFSM
 * sends an injected command, with the arguments of the action and the data of
 * the signal. An asynchronous callee handles its waiting itself.
 */
export type ActionCallee = (args: readonly string[], data?: unknown) => void;

/** Configuration of a BehaviourInjector. */
export interface BehaviourInjectorOptions {
    /** What each action does: action name → callee. */
    actions: Readonly<Record<string, ActionCallee>>;
}

/** Options of one call of BehaviourInjector.apply. */
export interface ApplyOptions {
    /** Clear the history of the SFSM (targets "<<<n"). Default: false. */
    clearHistory?: boolean;
}

/**
 * The result of BehaviourInjector.apply.
 * - ok: the definition was replaced. `staleHistory` names the history entries
 *   ("<FA>:<state>") whose state does not exist in the new definition; they
 *   are kept (empty after `clearHistory`).
 * - not ok: the SFSM is unchanged; `reason` names the problem.
 */
export type ApplyResult =
    | { ok: true; staleHistory: string[] }
    | { ok: false; reason: string };

/**
 * Applies behaviour injections to a running Sfsm.
 *
 * Create it after the definition is loaded and the command receiver is set
 * (e.g. after `wireSfsm`): the loaded definition is the base of every
 * injection, and the injector becomes the command receiver of the SFSM. It
 * runs the actions of the injected commands and passes all other commands
 * unchanged to the receiver that was set before.
 *
 * ```ts
 * const injector = new BehaviourInjector(sfsm, {
 *     actions: { useContext: ([coordinate]) => useContextImpl(coordinate) },
 * });
 * injector.apply(injection);   // { ok: true, staleHistory: [] } | { ok: false, reason }
 * injector.apply(null);        // back to the base definition
 * ```
 *
 * The actions of an injected command run in order; an action that throws
 * stops the remaining actions, and the error propagates as an error of a
 * command receiver.
 */
export class BehaviourInjector {

    /**
     * @param sfsm The running SFSM. Its loaded definition is the base.
     * @param options The callees of the action names.
     */
    constructor(sfsm: Sfsm, options: BehaviourInjectorOptions) {
        throw new Error('BehaviourInjector: not implemented');
    }

    /**
     * Replaces the definition of the SFSM by the base with the replacements of
     * `injection` applied (null: the base). The stack and the history are kept.
     *
     * Atomic: refused, with the SFSM unchanged, when a replaced FA of the
     * injection in force or of the new one is on the stack (reason:
     * 'the replaced FA "<FA>" is on the stack'), or when InjectionValidator
     * reports an error (reason: '<rule>: <message>' of the first error). The
     * validator gets the action names of this injector and, as known commands,
     * the command names of the previous command receiver (without one: the
     * default of the validator).
     * Switching from injection A to B is one `apply(B)`.
     * @throws Error when called while the SFSM processes a signal (from a
     *   command receiver or an action).
     */
    apply(injection: BehaviourInjection | null, options: ApplyOptions = {}): ApplyResult {
        throw new Error('BehaviourInjector.apply: not implemented');
    }

    /** The injection in force, or null (the base definition). */
    getInjection(): BehaviourInjection | null {
        throw new Error('BehaviourInjector.getInjection: not implemented');
    }
}
