/**
 * Prefix of the history target "<<<n": a transition with this target goes
 * back n transitions ("<<<" = "<<<1"), see Sfsm (rule 6).
 */
export const HISTORY_TARGET_PREFIX = '<<<';

const HISTORY_TARGET = /^<<<([1-9]\d*)?$/;

/**
 * Parses a transition target as a history target.
 * @param target The third element of a transition.
 * @returns n (>= 1) for a valid history target "<<<" or "<<<n",
 *          null for a malformed one (starts with "<<<", e.g. "<<<0", "<<<x"),
 *          undefined for an ordinary target state.
 */
export function parseHistoryTarget(target: string): number | null | undefined {
    if (!target.startsWith(HISTORY_TARGET_PREFIX)) return undefined;
    const match = HISTORY_TARGET.exec(target);
    if (!match) return null;
    return match[1] === undefined ? 1 : Number(match[1]);
}
