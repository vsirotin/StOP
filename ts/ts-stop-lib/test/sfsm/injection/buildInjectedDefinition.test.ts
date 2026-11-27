import { FaDefinition, FaNode } from "../../../src/sfsm";
import { BehaviourInjection, buildInjectedDefinition } from "../../../src/sfsm/injection";
import { agent, CONVERSATION, copy, festival, rows, TURNSTILE } from "./fixtures";

// ---------------------------------------------------------------------------
// buildInjectedDefinition: the base with the replacements applied. Each
// substitutable row is replaced in place by its substitute rows; the base is
// not changed; compact and extended format.
// ---------------------------------------------------------------------------

describe("buildInjectedDefinition", () => {

    it("test_buildInjected_inPlace: one row is replaced in place by many rows", () => {
        const definition = buildInjectedDefinition(TURNSTILE, festival());
        expect(rows(definition, "CheckCoin")).toEqual([
            ["I", "coin", "checking-weight", "check-weight"],
            ["checking-weight", "weight-ok", "checking-form", "check-form"],
            ["checking-form", "coin-ok", "E_OK"],
            ["checking-weight", "weight-bad", "FE:reading-chip", "FE.read-chip"],
            ["FE:reading-chip", "coin-ok", "E_OK", "FE.welcome$"],
            ["FE:reading-chip", "form-bad", "E_Rejected", "FE.reject-chip"],
            ["checking-form", "form-bad", "E_Rejected"]
        ]);
        expect(rows(definition, "Turnstile")).toEqual(rows(TURNSTILE, "Turnstile"));
    });

    it("test_buildInjected_oneToOne: a row may be replaced by one row", () => {
        const injection: BehaviourInjection = {
            replacements: [{ fa: "Turnstile", substitutable: ["unlocked", "push", "locked"], substitute: [["unlocked", "push", "locked", "TS.count"]] }]
        };
        expect(rows(buildInjectedDefinition(TURNSTILE, injection), "Turnstile")[5]).toEqual(["unlocked", "push", "locked", "TS.count"]);
    });

    it("test_buildInjected_several: several replacements, also two in one FA", () => {
        const injection: BehaviourInjection = {
            replacements: [
                ...festival().replacements,
                { fa: "CheckCoin", substitutable: ["checking-form", "coin-ok", "E_OK"], substitute: [["checking-form", "coin-ok", "E_OK", "CH.thank"]] },
                { fa: "Turnstile", substitutable: ["unlocked", "push", "locked"], substitute: [["unlocked", "push", "locked", "TS.count"]] }
            ]
        };
        const definition = buildInjectedDefinition(TURNSTILE, injection);
        expect(rows(definition, "CheckCoin")[2]).toEqual(["checking-form", "coin-ok", "E_OK", "CH.thank"]);
        expect(rows(definition, "CheckCoin")[3]).toEqual(["checking-weight", "weight-bad", "FE:reading-chip", "FE.read-chip"]);
        expect(rows(definition, "CheckCoin")).toHaveLength(7);
        expect(rows(definition, "Turnstile")[5]).toEqual(["unlocked", "push", "locked", "TS.count"]);
    });

    it("test_buildInjected_agent: the case of the frontend prototype", () => {
        const definition = buildInjectedDefinition(CONVERSATION, agent());
        expect(rows(definition, "TURNS")).toEqual([
            ["I", "CM>Ready", "DR:A", "DR.processA"],
            ["DR:A", "DR>default", "DR:B", "DR.processB"],
            ["*", "DR>cancel", "DR:Cancelled", "DR.processCancel"],
            ["DR:B", "DR>default", "DR:A", "DR.processA"],
            ["DR:Cancelled", "DR>default", "DR:A", "DR.processA"],
            ["I", "CM>Token renewed", "I"],
            ["*", "CM>Bye", "E_DONE"]
        ]);
        expect(rows(definition, "ROOT")).toEqual(rows(CONVERSATION, "ROOT"));
    });

    it("test_buildInjected_noMutate: the base and the injection are not changed", () => {
        const base = copy(TURNSTILE);
        const injection = festival();
        const definition = buildInjectedDefinition(base, injection);
        expect(base).toEqual(TURNSTILE);
        expect(injection).toEqual(festival());
        // The result shares no rows with the injection.
        rows(definition, "CheckCoin")[3][2] = "changed";
        expect(injection.replacements[0].substitute[0][2]).toBe("FE:reading-chip");
    });

    it("test_buildInjected_single: a single-FA compact definition", () => {
        const base: FaDefinition = { TS: [["I", "coin", "U"], ["U", "push", "I"]] };
        const injection: BehaviourInjection = {
            replacements: [{ fa: "TS", substitutable: ["U", "push", "I"], substitute: [["U", "push", "I", "TS.count"], ["U", "coin", "U", "TS.refund"]] }]
        };
        expect(buildInjectedDefinition(base, injection)).toEqual({
            TS: [["I", "coin", "U"], ["U", "push", "I", "TS.count"], ["U", "coin", "U", "TS.refund"]]
        });
    });

    it("test_buildInjected_extended: a sub-FA of the extended format", () => {
        const base: FaDefinition = {
            TS: {
                states: {
                    L: { name: "locked" },
                    CC: { ts: [["I", "coin", "E_ok"]] }
                },
                ts: [["I", "start", "L"], ["L", "coin", "CC"], ["CC", "coin", "L"]]
            }
        };
        const injection: BehaviourInjection = {
            replacements: [{ fa: "CC", substitutable: ["I", "coin", "E_ok"], substitute: [["I", "coin", "E_ok", "CC.beep"]] }]
        };
        const definition = buildInjectedDefinition(base, injection);
        const ts = definition.TS as FaNode;
        expect((ts.states!.CC as FaNode).ts).toEqual([["I", "coin", "E_ok", "CC.beep"]]);
        expect(ts.ts).toEqual([["I", "start", "L"], ["L", "coin", "CC"], ["CC", "coin", "L"]]);
        expect(ts.states!.L).toEqual({ name: "locked" });
        expect(((base.TS as FaNode).states!.CC as FaNode).ts).toEqual([["I", "coin", "E_ok"]]);
    });

    it("test_buildInjected_noFa: an FA missing in the base throws", () => {
        const injection: BehaviourInjection = { replacements: [{ ...festival().replacements[0], fa: "Other" }] };
        expect(() => buildInjectedDefinition(TURNSTILE, injection)).toThrow(/FA "Other"/);
    });

    it("test_buildInjected_noRow: a substitutable row missing in the FA throws", () => {
        const injection: BehaviourInjection = {
            replacements: [{ ...festival().replacements[0], substitutable: ["checking-weight", "weight-bad", "E_Reject"] }]
        };
        expect(() => buildInjectedDefinition(TURNSTILE, injection)).toThrow(/not found in FA "CheckCoin"/);
    });

    it("test_buildInjected_command: the command is part of the row", () => {
        const injection: BehaviourInjection = {
            replacements: [{ fa: "Turnstile", substitutable: ["CheckCoin", "coin-ok", "unlocked"], substitute: [["CheckCoin", "coin-ok", "unlocked", "x"]] }]
        };
        expect(() => buildInjectedDefinition(TURNSTILE, injection)).toThrow(/not found/);
    });
});
