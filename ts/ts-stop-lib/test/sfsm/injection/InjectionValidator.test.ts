import { FaDefinition, FaNode, Transition } from "../../../src/sfsm";
import { BehaviourInjection } from "../../../src/sfsm/injection";
import { IInjectionIssue, IInjectionValidationResult, InjectionValidator } from "../../../src/sfsm/tools/InjectionValidator";
import { agent, CONVERSATION, festival, FESTIVAL_ACTIONS, TURNSTILE } from "./fixtures";

// ---------------------------------------------------------------------------
// InjectionValidator: rules I1–I12, each with a passing and a failing case.
// The passing case of every rule is the festival injection of tutorial
// chapter 6, which has neither errors nor warnings.
// ---------------------------------------------------------------------------

function validate(injection: unknown, options = {}, base: FaDefinition = TURNSTILE): IInjectionValidationResult {
    return new InjectionValidator().validate(base, injection, options);
}

function rulesOf(issues: IInjectionIssue[]): string[] {
    return issues.map(issue => issue.rule);
}

/** The festival injection with its single replacement changed. */
function festivalWith(change: Partial<BehaviourInjection["replacements"][0]>, commands?: BehaviourInjection["sfsm-commands"]): BehaviourInjection {
    const injection = festival();
    injection.replacements[0] = { ...injection.replacements[0], ...change };
    if (commands) injection["sfsm-commands"] = commands;
    return injection;
}

/** The festival substitute rows plus `extra`. */
function festivalPlus(...extra: Transition[]): BehaviourInjection {
    return festivalWith({ substitute: [...festival().replacements[0].substitute, ...extra] });
}

describe("InjectionValidator – valid injections", () => {

    it("test_validate_festival: the tutorial injection has no issues", () => {
        expect(validate(festival(), { actions: FESTIVAL_ACTIONS })).toEqual({ valid: true, errors: [], warnings: [] });
    });

    it("test_validate_agent: the case of the frontend prototype has no issues", () => {
        expect(validate(agent(), { actions: ["useContext"] }, CONVERSATION)).toEqual({ valid: true, errors: [], warnings: [] });
    });

    it("test_validate_noCmds: an injection without sfsm-commands, using known commands", () => {
        const injection: BehaviourInjection = {
            replacements: [{ fa: "Turnstile", substitutable: ["unlocked", "push", "locked"], substitute: [["unlocked", "push", "locked", "stop"]] }]
        };
        expect(validate(injection).valid).toBe(true);
    });

    it("test_validate_warnOnly: warnings do not make an injection invalid", () => {
        const injection = festival();
        injection["sfsm-commands"]!.push(["FE.unused", []]);
        const result = validate(injection);
        expect(result.valid).toBe(true);
        expect(rulesOf(result.warnings)).toEqual(["I6"]);
    });

    it("test_validate_extended: the base may be in the extended format", () => {
        const base: FaDefinition = {
            TS: {
                states: { CC: { ts: [["I", "coin", "E_ok"]] } },
                ts: [["I", "coin", "CC"], ["CC", "coin", "I"]]
            } as FaNode
        };
        const injection: BehaviourInjection = {
            replacements: [{ fa: "CC", substitutable: ["I", "coin", "E_ok"], substitute: [["I", "coin", "E_ok", "CC.beep"]] }],
            "sfsm-commands": [["CC.beep", [["beep", "1"]]]]
        };
        expect(validate(injection, {}, base)).toEqual({ valid: true, errors: [], warnings: [] });
    });
});

describe("InjectionValidator – rule I1: the FA exists in the base", () => {

    it("test_validate_I1: an unknown FA is an error", () => {
        const result = validate(festivalWith({ fa: "Other" }));
        expect(result.valid).toBe(false);
        expect(rulesOf(result.errors)).toEqual(["I1"]);
        expect(result.errors[0].faName).toBe("Other");
        expect(result.errors[0].message).toMatch(/FA "Other"/);
    });
});

describe("InjectionValidator – rule I2: the substitutable row exists", () => {

    it("test_validate_I2: a row missing in the FA is an error", () => {
        const result = validate(festivalWith({ substitutable: ["checking-weight", "weight-bad", "E_Reject"] }));
        expect(rulesOf(result.errors)).toEqual(["I2"]);
        expect(result.errors[0].faName).toBe("CheckCoin");
        expect(result.errors[0].message).toMatch(/not found in FA "CheckCoin"/);
    });

    it("test_validate_I2cmd: the command is part of the row", () => {
        const result = validate({
            replacements: [{ fa: "Turnstile", substitutable: ["CheckCoin", "coin-ok", "unlocked"], substitute: [["CheckCoin", "coin-ok", "unlocked", "unlock"]] }]
        });
        expect(rulesOf(result.errors)).toEqual(["I2"]);
    });
});

describe("InjectionValidator – rule I3: the substitutable rows are distinct", () => {

    it("test_validate_I3: the same row replaced twice is an error", () => {
        const injection = festival();
        injection.replacements.push({ ...festival().replacements[0], substitute: [["checking-weight", "weight-bad", "E_Rejected", "FE.reject-chip"]] });
        const result = validate(injection);
        expect(rulesOf(result.errors)).toContain("I3");
    });

    it("test_validate_I3ok: the same row in two different FAs is not the same row", () => {
        const base: FaDefinition = { A: [["I", "x", "B"], ["B", "y", "I"]], B: [["I", "y", "E_ok"]] };
        const injection: BehaviourInjection = {
            replacements: [
                { fa: "A", substitutable: ["B", "y", "I"], substitute: [["B", "y", "I", "A.y"]] },
                { fa: "B", substitutable: ["I", "y", "E_ok"], substitute: [["I", "y", "E_ok", "B.y"]] }
            ],
            "sfsm-commands": [["A.y", []], ["B.y", []]]
        };
        expect(rulesOf(validate(injection, {}, base).errors)).not.toContain("I3");
    });
});

describe("InjectionValidator – rule I4: well-formed", () => {

    const ROW: Transition = ["checking-weight", "weight-bad", "E_Rejected"];

    it.each<[string, unknown]>([
        ["not an object", "festival"],
        ["null", null],
        ["no replacements", { "sfsm-commands": [] }],
        ["replacements not a list", { replacements: { CheckCoin: {} } }],
        ["empty replacements", { replacements: [] }],
        ["replacement not an object", { replacements: ["CheckCoin"] }],
        ["fa not a string", { replacements: [{ fa: 1, substitutable: ROW, substitute: [ROW] }] }],
        ["substitutable too short", { replacements: [{ fa: "CheckCoin", substitutable: ["a", "b"], substitute: [ROW] }] }],
        ["substitutable too long", { replacements: [{ fa: "CheckCoin", substitutable: ["a", "b", "c", "d", "e"], substitute: [ROW] }] }],
        ["substitutable with a number", { replacements: [{ fa: "CheckCoin", substitutable: ["a", "b", 3], substitute: [ROW] }] }],
        ["substitutable with an empty name", { replacements: [{ fa: "CheckCoin", substitutable: ["a", "", "c"], substitute: [ROW] }] }],
        ["substitute missing", { replacements: [{ fa: "CheckCoin", substitutable: ROW }] }],
        ["substitute empty", { replacements: [{ fa: "CheckCoin", substitutable: ROW, substitute: [] }] }],
        ["substitute with a bad row", { replacements: [{ fa: "CheckCoin", substitutable: ROW, substitute: [["a", "b"]] }] }],
        ["sfsm-commands not a list", { ...festival(), "sfsm-commands": { "FE.read-chip": [] } }],
        ["command entry not a pair", { ...festival(), "sfsm-commands": [["FE.read-chip"]] }],
        ["command name not a string", { ...festival(), "sfsm-commands": [[5, []]] }],
        ["actions not a list", { ...festival(), "sfsm-commands": [["FE.read-chip", "display"]] }],
        ["action not a list", { ...festival(), "sfsm-commands": [["FE.read-chip", ["display"]]] }],
        ["action without a name", { ...festival(), "sfsm-commands": [["FE.read-chip", [[]]]] }],
        ["action argument not a string", { ...festival(), "sfsm-commands": [["FE.read-chip", [["beep", 3]]]] }],
        ["command defined twice", { ...festival(), "sfsm-commands": [...festival()["sfsm-commands"]!, ["FE.read-chip", []]] }],
    ])("test_validate_I4: %s is an error", (_name, injection) => {
        const result = validate(injection);
        expect(result.valid).toBe(false);
        expect(rulesOf(result.errors)).toEqual(expect.arrayContaining(["I4"]));
        // A malformed injection is not checked further.
        expect(new Set(rulesOf(result.errors))).toEqual(new Set(["I4"]));
        expect(result.warnings).toEqual([]);
    });

    it("test_validate_I4ok: an action may have only its name; a command may have no actions", () => {
        const injection = festival();
        injection["sfsm-commands"] = [["FE.read-chip", [["read-chip"]]], ["FE.welcome$", []], ["FE.reject-chip", [["beep", "1", "2"]]]];
        expect(validate(injection).errors).toEqual([]);
    });
});

describe("InjectionValidator – rule I5: every command of a row is defined or known", () => {

    it("test_validate_I5: a command that nobody executes is an error", () => {
        const result = validate(festivalPlus(["FE:reading-chip", "weight-ok", "checking-form", "XX.nobody"]));
        expect(rulesOf(result.errors)).toEqual(["I5"]);
        expect(result.errors[0].message).toMatch(/XX\.nobody/);
    });

    it("test_validate_I5known: a command of the base is known by default", () => {
        const result = validate(festivalPlus(["FE:reading-chip", "weight-ok", "checking-form", "check-form"]));
        expect(result.errors).toEqual([]);
    });

    it("test_validate_I5option: knownCommands replaces the default", () => {
        const injection = festivalPlus(["FE:reading-chip", "weight-ok", "checking-form", "check-form"]);
        expect(rulesOf(validate(injection, { knownCommands: ["unlock"] }).errors)).toEqual(["I5"]);
        expect(validate(injection, { knownCommands: ["check-form"] }).errors).toEqual([]);
    });
});

describe("InjectionValidator – rule I6: an injected command is used", () => {

    it("test_validate_I6: an unused command is a warning", () => {
        const injection = festival();
        injection["sfsm-commands"]!.push(["FE.unused", [["display", "never"]]]);
        const result = validate(injection);
        expect(result.errors).toEqual([]);
        expect(rulesOf(result.warnings)).toEqual(["I6"]);
        expect(result.warnings[0].message).toMatch(/FE\.unused/);
    });

    it("test_validate_I6ok: a command used by rows of two replacements is used", () => {
        const injection = festival();
        injection.replacements.push({ fa: "Turnstile", substitutable: ["unlocked", "push", "locked"], substitute: [["unlocked", "push", "locked", "FE.read-chip"]] });
        expect(rulesOf(validate(injection).warnings)).not.toContain("I6");
    });
});

describe("InjectionValidator – rule I7: the actions are known", () => {

    it("test_validate_I7: an action not in actions is an error", () => {
        const result = validate(festival(), { actions: ["display", "read-chip", "count-visitor"] });
        expect(rulesOf(result.errors)).toEqual(["I7"]);
        expect(result.errors[0].message).toMatch(/beep/);
        expect(result.errors[0].item).toMatch(/FE\.reject-chip/);
    });

    it("test_validate_I7none: without actions the action names are not checked", () => {
        expect(validate(festival()).errors).toEqual([]);
    });
});

describe("InjectionValidator – rule I8: no new FaValidator error", () => {

    it("test_validate_I8: a new FaValidator error is an error", () => {
        const result = validate(festivalPlus(["FE:reading-chip", "test-ok", "<<<0"]));
        expect(rulesOf(result.errors)).toEqual(["I8"]);
        expect(result.errors[0].message).toMatch(/rule 15/);
    });

    it("test_validate_I8exit: a row from an exit state (FaValidator rule 11) is an error", () => {
        const result = validate(festivalPlus(["E_Rejected", "coin", "checking-weight"]));
        expect(rulesOf(result.errors)).toContain("I8");
    });

    it("test_validate_I8base: errors that the base has already are not reported", () => {
        const base: FaDefinition = {
            ...TURNSTILE,
            Turnstile: [...(TURNSTILE.Turnstile as Transition[]), ["maintenance", "abort", "<<<x"]]
        };
        expect(validate(festival(), {}, base).errors).toEqual([]);
    });
});

describe("InjectionValidator – rule I9: no row hides another", () => {

    it("test_validate_I9: a new row with the from-state and signal of a remaining row is an error", () => {
        const result = validate(festivalPlus(["checking-form", "form-bad", "locked"]));
        expect(rulesOf(result.errors)).toEqual(["I9"]);
        expect(result.errors[0].faName).toBe("CheckCoin");
        expect(result.errors[0].message).toMatch(/checking-form/);
    });

    it("test_validate_I9new: two new rows with the same from-state and signal are an error", () => {
        const result = validate(festivalPlus(["FE:reading-chip", "coin-ok", "E_Rejected"]));
        expect(rulesOf(result.errors)).toEqual(["I9"]);
    });

    it("test_validate_I9ok: the replaced row itself may be taken up again", () => {
        // The first substitute row has the from-state and signal of the substitutable row.
        expect(rulesOf(validate(festival()).errors)).not.toContain("I9");
    });
});

describe("InjectionValidator – rule I10: a new state has a way out", () => {

    it("test_validate_I10: a new state without a row from it is a warning", () => {
        const result = validate(festivalWith({ substitute: [["checking-weight", "weight-bad", "FE:waiting", "FE.read-chip"]] },
            [["FE.read-chip", [["read-chip"]]]]));
        expect(result.errors).toEqual([]);
        expect(rulesOf(result.warnings)).toEqual(["I10"]);
        expect(result.warnings[0].message).toMatch(/FE:waiting/);
    });

    it("test_validate_I10exit: a new exit state needs no way out", () => {
        const result = validate(festivalWith({ substitute: [["checking-weight", "weight-bad", "E_Chip", "FE.read-chip"]] },
            [["FE.read-chip", [["read-chip"]]]]));
        expect(rulesOf(result.warnings)).not.toContain("I10");
    });

    it("test_validate_I10joker: a row from the joker state is a way out", () => {
        const result = validate(festivalWith({
            substitute: [["checking-weight", "weight-bad", "FE:waiting", "FE.read-chip"], ["*", "FE>timeout", "E_Rejected"]]
        }, [["FE.read-chip", [["read-chip"]]]]));
        expect(rulesOf(result.warnings)).not.toContain("I10");
    });
});

describe("InjectionValidator – rule I11: an injected command is not a known command", () => {

    it("test_validate_I11: an injected command with the name of a host command is an error", () => {
        const injection = festivalWith({ substitute: [["checking-weight", "weight-bad", "E_Rejected", "unlock"]] },
            [["unlock", [["display", "open"]]]]);
        const result = validate(injection);
        expect(rulesOf(result.errors)).toEqual(["I11"]);
        expect(result.errors[0].message).toMatch(/"unlock"/);
    });

    it("test_validate_I11option: knownCommands are checked, not only the commands of the base", () => {
        expect(rulesOf(validate(festival(), { knownCommands: ["FE.welcome$"] }).errors)).toEqual(["I11"]);
    });
});

describe("InjectionValidator – rule I12: name conventions of new names", () => {

    it("test_validate_I12cmd: a new command without a prefix is a warning", () => {
        const injection = festivalWith({ substitute: [["checking-weight", "weight-bad", "E_Rejected", "readChip"]] }, [["readChip", []]]);
        const result = validate(injection);
        expect(result.errors).toEqual([]);
        expect(rulesOf(result.warnings)).toEqual(["I12"]);
        expect(result.warnings[0].message).toMatch(/readChip/);
    });

    it("test_validate_I12sig: a new signal without a prefix is a warning", () => {
        const result = validate(festivalPlus(["FE:reading-chip", "chip-lost", "E_Rejected"]));
        expect(rulesOf(result.warnings)).toEqual(["I12"]);
        expect(result.warnings[0].message).toMatch(/chip-lost/);
    });

    it("test_validate_I12ok: names of the base and prefixed new names are fine", () => {
        const result = validate(festivalPlus(["FE:reading-chip", "FE>chip-lost", "E_Rejected"]));
        expect(result.warnings).toEqual([]);
    });
});
