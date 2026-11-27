import { Sfsm, FaDefinition } from "../../src/sfsm";
import { TURNSTILE } from "./injection/fixtures";

// ---------------------------------------------------------------------------
// Sfsm.getAcceptedSignals: the signals that the current stack accepts — the
// signals of the rows from the active state of each frame (or from the joker
// state), head FA first, then its ancestors, each signal once; the joker
// signal itself is not listed.
// ---------------------------------------------------------------------------

/** Three levels: APP → CONV → TURNS, with jokers on two levels. */
const NESTED: FaDefinition = {
    APP: [
        ["I", "start", "CONV"],
        ["CONV", "stop", "APP:Stopped"],
        ["APP:Stopped", "start", "CONV"]
    ],
    CONV: [
        ["I", "start", "CONV:Greeting"],
        ["CONV:Greeting", "ready", "TURNS"],
        ["*", "pause", "CONV:Paused"],
        ["TURNS", "quit", "CONV:Greeting"],
        ["*", "stop", "E_DONE"]
    ],
    TURNS: [
        ["I", "ready", "T:A"],
        ["T:A", "next", "T:B"],
        ["T:A", "quit", "E_TURNS"],
        ["T:B", "*", "T:A"],
        ["T:B", "pause", "T:B"]
    ]
};

describe("Sfsm.getAcceptedSignals", () => {

    it("test_accepted_root: the rows from the active state of the root", () => {
        const sfsm = new Sfsm(TURNSTILE);
        expect(sfsm.getAcceptedSignals()).toEqual(["start", "service"]);
        sfsm.receiveSignal("start");
        expect(sfsm.getAcceptedSignals()).toEqual(["coin", "service"]);
    });

    it("test_accepted_nested: head FA first, then the ancestors, each signal once", () => {
        const sfsm = new Sfsm(TURNSTILE);
        sfsm.receiveSignal("start");
        sfsm.receiveSignal("coin");
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile", "CheckCoin"]);
        expect(sfsm.getHeadState()).toBe("checking-weight");
        expect(sfsm.getAcceptedSignals()).toEqual(["weight-ok", "weight-bad", "coin-ok", "form-bad", "service"]);
    });

    it("test_accepted_three: three levels with jokers on two of them", () => {
        const sfsm = new Sfsm(NESTED);
        sfsm.receiveSignal("start");
        sfsm.receiveSignal("ready");
        expect(sfsm.getCurrentStack()).toEqual(["APP", "CONV", "TURNS"]);
        expect(sfsm.getHeadState()).toBe("T:A");
        expect(sfsm.getAcceptedSignals()).toEqual(["next", "quit", "pause", "stop"]);
    });

    it("test_accepted_jokerSig: the joker signal is not listed, the rows of the same state are", () => {
        const sfsm = new Sfsm(NESTED);
        sfsm.receiveSignal("start");
        sfsm.receiveSignal("ready");
        sfsm.receiveSignal("next");
        expect(sfsm.getHeadState()).toBe("T:B");
        expect(sfsm.getAcceptedSignals()).toEqual(["pause", "quit", "stop"]);
    });

    it("test_accepted_options: the jokers of the options are used", () => {
        const definition: FaDefinition = {
            TS: [
                ["I", "go", "A"],
                ["A", "ANY", "I"],
                ["EVERY", "reset", "I"],
                ["*", "star", "A"]
            ]
        };
        const sfsm = new Sfsm(definition, { jokerSignal: "ANY", jokerState: "EVERY" });
        sfsm.receiveSignal("go");
        expect(sfsm.getAcceptedSignals()).toEqual(["reset"]);
    });

    it("test_accepted_copy: the result is a new array", () => {
        const sfsm = new Sfsm(TURNSTILE);
        const signals = sfsm.getAcceptedSignals();
        signals.push("changed");
        expect(sfsm.getAcceptedSignals()).toEqual(["start", "service"]);
    });

    it("test_accepted_noFa: before loadFA it throws", () => {
        expect(() => new Sfsm(null).getAcceptedSignals()).toThrow(/not initialised/);
    });
});
