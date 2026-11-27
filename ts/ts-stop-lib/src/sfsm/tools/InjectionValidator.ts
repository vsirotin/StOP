import { FaDefinition } from '../types';

/** A single issue found by InjectionValidator. */
export interface IInjectionIssue {
    /** The rule that was violated: "I1" … "I12". */
    rule: string;
    /** Severity: 'error' (the injection cannot be applied) or 'warning' (advisory). */
    type: 'error' | 'warning';
    /** Human-readable description of the issue. */
    message: string;
    /** Name of the FA concerned, if applicable. */
    faName?: string;
    /** Text representation of the row or the command concerned, if applicable. */
    item?: string;
}

/** The result of InjectionValidator.validate. */
export interface IInjectionValidationResult {
    errors: IInjectionIssue[];
    warnings: IInjectionIssue[];
    /** True if no errors were found (warnings are allowed). */
    valid: boolean;
}

/** What the validator knows about the host. */
export interface InjectionValidatorOptions {
    /** Names of the actions the host executes; when given, rule I7 checks the actions. */
    actions?: readonly string[];
    /**
     * Commands executed by the command receivers of the host (not by the
     * injection). Default: the commands of the rows of the base definition.
     */
    knownCommands?: readonly string[];
}

/**
 * InjectionValidator — checks a behaviour injection against its base definition.
 *
 * Rules:
 *   I1.  The FA of a replacement exists in the base (E)
 *   I2.  The substitutable row exists in that FA (E)
 *   I3.  The substitutable rows of the injection are distinct (E)
 *   I4.  The injection, its rows and its actions are well-formed: at least one
 *        replacement, at least one substitute row per replacement, no command
 *        defined twice in "sfsm-commands" (E)
 *   I5.  Every command of a substitute row is defined in "sfsm-commands" or in knownCommands (E)
 *   I6.  A command of "sfsm-commands" is not used by any row (W)
 *   I7.  An action name is not in `actions`, when given (E)
 *   I8.  The result has a FaValidator error that the base does not have (E);
 *        a duplicate (from-state, signal), FaValidator rule 7, is reported as I9
 *   I9.  Two rows of one FA of the result have the same from-state and signal:
 *        one row hides the other (E)
 *   I10. A new state has no way out: no outgoing row and not an exit state (W)
 *   I11. An injected command is also in knownCommands (E)
 *   I12. A command or a signal that is new (not in the base) does not have the
 *        form "<prefix>.<command>" / "<prefix>><signal>" of the name conventions (W)
 *
 * The rules I2, I3 and I5–I12 are checked only when the injection is
 * well-formed (I4); I8–I10 only when the result can be built (I1, I2).
 */
export class InjectionValidator {

    /**
     * Validate an injection.
     * @param base The base definition (compact or extended).
     * @param injection The injection as read from JSON; its shape is rule I4.
     * @param options What the host executes.
     */
    validate(base: FaDefinition, injection: unknown, options: InjectionValidatorOptions = {}): IInjectionValidationResult {
        throw new Error('InjectionValidator.validate: not implemented');
    }
}
