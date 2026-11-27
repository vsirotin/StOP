import { Sfsm, FaDefinition, Transition } from "../../src/sfsm";
import { TURNSTILE } from "./injection/fixtures";

// ---------------------------------------------------------------------------
// The internal API of Sfsm used by BehaviourInjector: getDefinition,
// getCommandReceiver, replaceDefinition. replaceDefinition swaps the
// definition of the running engine and keeps the stack, the history, the log
// and the signal queue; it reports stale history entries.
// ---------------------------------------------------------------------------

/** TURNSTILE without the weight check: CheckCoin checks only the form. */
const FORM_ONLY: FaDefinition = {
    Turnstile: TURNSTILE.Turnstile,
    CheckCoin: [
        ["I", "coin", "checking-form", "check-form"],
        ["checking-form", "coin-ok", "E_OK"],
        ["checking-form", "form-bad", "E_Rejected"]
    ]
};

/** A turnstile in Turnstile:maintenance, interrupted in CheckCoin:checking-weight. */
function interruptedInWeightCheck(): Sfsm {
    const sfsm = new Sfsm(TURNSTILE);
    sfsm.receiveSignal("start");
    sfsm.receiveSignal("coin");
    sfsm.receiveSignal("service");
    expect(sfsm.getCurrentStack()).toEqual(["Turnstile"]);
    expect(sfsm.getHeadState()).toBe("maintenance");
    return sfsm;
}

describe("Sfsm internal API – getDefinition, getCommandReceiver", () => {

    it("test_getDefinition_loaded: the loaded definition, then the replaced one", () => {
        const sfsm = new Sfsm(TURNSTILE);
        expect(sfsm.getDefinition()).toEqual(TURNSTILE);
        sfsm.replaceDefinition(FORM_ONLY, false);
        expect(sfsm.getDefinition()).toEqual(FORM_ONLY);
        sfsm.loadFA(TURNSTILE);
        expect(sfsm.getDefinition()).toEqual(TURNSTILE);
    });

    it("test_getCommandReceiver_set: null, then the receiver set", () => {
        const sfsm = new Sfsm(TURNSTILE);
        expect(sfsm.getCommandReceiver()).toBeNull();
        const receiver = { receiveCommand: () => { }, getCommandNames: () => [] };
        sfsm.setCommandReceiver(receiver);
        expect(sfsm.getCommandReceiver()).toBe(receiver);
    });
});

describe("Sfsm internal API – replaceDefinition", () => {

    it("test_replaceDef_rows: the new rows are used at once", () => {
        const sfsm = new Sfsm(TURNSTILE);
        sfsm.receiveSignal("start");
        sfsm.replaceDefinition(FORM_ONLY, false);
        sfsm.receiveSignal("coin");
        expect(sfsm.getHeadState()).toBe("checking-form");
    });

    it("test_replaceDef_keep: stack, log and history are kept", () => {
        const sfsm = new Sfsm(TURNSTILE);
        sfsm.receiveSignal("start");
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-ok");
        sfsm.receiveSignal("service");
        const log = sfsm.getLog();

        expect(sfsm.replaceDefinition(FORM_ONLY, false)).toEqual(["CheckCoin:checking-weight"]);
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile"]);
        expect(sfsm.getHeadState()).toBe("maintenance");
        expect(sfsm.getLog()).toEqual(log);

        sfsm.receiveSignal("service-done");
        sfsm.receiveSignal("test-ok");                 // <<<2 back into CheckCoin:checking-form
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile", "CheckCoin"]);
        expect(sfsm.getHeadState()).toBe("checking-form");
    });

    it("test_replaceDef_stale: each stale entry once, in the order of the history", () => {
        const sfsm = interruptedInWeightCheck();
        const definition: FaDefinition = {
            // "locked" is renamed to "closed"
            Turnstile: (TURNSTILE.Turnstile as Transition[]).map(row =>
                row.map((part, i) => (i === 0 || i === 2) && part === "locked" ? "closed" : part) as Transition),
            CheckCoin: FORM_ONLY.CheckCoin
        };
        // history: Turnstile:I | Turnstile:locked | Turnstile:CheckCoin+CheckCoin:I | Turnstile:CheckCoin+CheckCoin:checking-weight
        expect(sfsm.replaceDefinition(definition, false)).toEqual(["Turnstile:locked", "CheckCoin:checking-weight"]);
    });

    it("test_replaceDef_staleFa: an entry of an FA missing in the new definition is stale", () => {
        const sfsm = interruptedInWeightCheck();
        const definition: FaDefinition = {
            Turnstile: (TURNSTILE.Turnstile as Transition[]).map(row =>
                row[2] === "CheckCoin" ? [row[0], row[1], "unlocked"] as Transition : row)
                .filter(row => row[0] !== "CheckCoin")
        };
        expect(sfsm.replaceDefinition(definition, false)).toEqual(["Turnstile:CheckCoin", "CheckCoin:I", "CheckCoin:checking-weight"]);
    });

    it("test_replaceDef_clear: clearHistory empties the history and reports nothing", () => {
        const sfsm = new Sfsm(TURNSTILE, { byMissingTransition: "ignore" });
        sfsm.receiveSignal("start");
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("service");
        expect(sfsm.replaceDefinition(FORM_ONLY, true)).toEqual([]);
        sfsm.receiveSignal("service-done");
        sfsm.receiveSignal("test-ok");                 // too little history
        expect(sfsm.getHeadState()).toBe("testing");
    });

    it("test_replaceDef_busy: called while a signal is processed, it throws and changes nothing", () => {
        const sfsm = new Sfsm(TURNSTILE);
        let error: unknown;
        sfsm.setCommandReceiver({
            receiveCommand: () => {
                try { sfsm.replaceDefinition(FORM_ONLY, false); } catch (e) { error = e; }
            },
            getCommandNames: () => []
        });
        sfsm.receiveSignal("start");
        sfsm.receiveSignal("coin");                    // command "check-weight"
        expect(String(error)).toMatch(/while .*signal/);
        expect(sfsm.getDefinition()).toEqual(TURNSTILE);
    });

    it("test_replaceDef_noFa: before loadFA it throws", () => {
        expect(() => new Sfsm(null).replaceDefinition(TURNSTILE, false)).toThrow(/not initialised|loadFA/);
    });
});
