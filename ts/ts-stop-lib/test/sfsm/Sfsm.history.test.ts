import { Sfsm, FaDefinition } from "../../src/sfsm";
import { FaValidator } from "../../src/sfsm/tools/runner/FaValidator";

// ---------------------------------------------------------------------------
// History target "<<<n" (rule 6): go back n transitions.
//
// - Before every transition that changes the stack, the engine records the
//   stack configuration (all frames with their active states) in a bounded
//   history (SfsmOptions.historyDepth, default 10).
// - A transition with the target "<<<n" ("<<<" = "<<<1") restores the
//   configuration recorded n transitions back and removes those n entries.
//   The signal is NOT forwarded; the command of the transition is sent.
// - Too little history, or a configuration whose frames below the matched
//   frame differ from the current ones, is handled like a missing transition.
// ---------------------------------------------------------------------------

/** A conversation with an interruption (renewal), a pause and nested turns. */
const APP_FA: FaDefinition = {
    APP: [
        ["I", "start", "CONV"],
        ["CONV", "stop", "APP:Stopped"]
    ],
    CONV: [
        ["I", "start", "CONV:Greeting"],
        ["CONV:Greeting", "ready", "TURNS"],
        ["*", "pause", "CONV:Paused", "C.pause"],
        ["CONV:Paused", "play", "CONV:Greeting after pause"],
        ["CONV:Greeting after pause", "ready", "<<<2", "C.wait"],
        ["*", "renew", "CONV:Renewing", "C.renew"],
        ["CONV:Renewing", "renewed", "<<<"],
        ["TURNS", "quit", "CONV:Greeting"],
        ["*", "stop", "E_DONE"]
    ],
    TURNS: [
        ["I", "ready", "T:A", "T.a"],
        ["T:A", "next", "T:B"],
        ["T:A", "quit", "E_TURNS"],
        ["T:B", "ping", "T:B"],
        ["T:B", "next", "SUB"],
        ["T:B", "undo", "<<<"],
        ["SUB", "finish", "T:A"]
    ],
    SUB: [
        ["I", "next", "S:X"],
        ["S:X", "more", "S:Y"],
        ["S:Y", "finish", "E_SUB"]
    ]
};

function recorder(sfsm: Sfsm): string[] {
    const commands: string[] = [];
    sfsm.setCommandReceiver({
        receiveCommand: (command) => { commands.push(command); },
        getCommandNames: () => []
    });
    return commands;
}

/** Drives APP_FA into TURNS@T:B. */
function inTurnB(): Sfsm {
    const sfsm = new Sfsm(APP_FA);
    sfsm.receiveSignal("start");
    sfsm.receiveSignal("ready");
    sfsm.receiveSignal("next");
    expect(sfsm.getCurrentStack()).toEqual(["APP", "CONV", "TURNS"]);
    expect(sfsm.getHeadState()).toBe("T:B");
    return sfsm;
}

describe("SFSM – history target <<<n", () => {

    it("test_historyTarget_renewal: an interruption in an ancestor returns to the abandoned head state", () => {
        const sfsm = inTurnB();
        sfsm.receiveSignal("renew");
        expect(sfsm.getCurrentStack()).toEqual(["APP", "CONV"]);
        expect(sfsm.getHeadState()).toBe("CONV:Renewing");

        sfsm.receiveSignal("renewed");

        expect(sfsm.getCurrentStack()).toEqual(["APP", "CONV", "TURNS"]);
        expect(sfsm.getHeadState()).toBe("T:B");
        sfsm.receiveSignal("next");
        sfsm.receiveSignal("more");
        expect(sfsm.getHeadState()).toBe("S:Y");
    });

    it("test_historyTarget_nested: restores all abandoned frames of a nested state", () => {
        const sfsm = inTurnB();
        sfsm.receiveSignal("next");
        expect(sfsm.getCurrentStack()).toEqual(["APP", "CONV", "TURNS", "SUB"]);
        expect(sfsm.getHeadState()).toBe("S:X");

        sfsm.receiveSignal("renew");
        sfsm.receiveSignal("renewed");

        expect(sfsm.getCurrentStack()).toEqual(["APP", "CONV", "TURNS", "SUB"]);
        expect(sfsm.getHeadState()).toBe("S:X");
        sfsm.receiveSignal("more");
        sfsm.receiveSignal("finish");
        expect(sfsm.getCurrentStack()).toEqual(["APP", "CONV", "TURNS"]);
        expect(sfsm.getHeadState()).toBe("T:A");
    });

    it("test_historyTarget_n2: <<<2 goes back over pause and play", () => {
        const sfsm = inTurnB();
        const commands = recorder(sfsm);
        sfsm.receiveSignal("pause");
        sfsm.receiveSignal("play");
        expect(sfsm.getHeadState()).toBe("CONV:Greeting after pause");

        sfsm.receiveSignal("ready");

        expect(sfsm.getCurrentStack()).toEqual(["APP", "CONV", "TURNS"]);
        expect(sfsm.getHeadState()).toBe("T:B");
        expect(commands).toEqual(["C.pause", "C.wait"]);
    });

    it("test_historyTarget_nofwd: the signal is not forwarded into the restored head", () => {
        const sfsm = inTurnB();
        sfsm.receiveSignal("renew");
        // T:B has no "renewed" row: forwarding would raise a missing transition.
        expect(() => sfsm.receiveSignal("renewed")).not.toThrow();
        const entries = sfsm.getLog().filter(e => e.signal === "renewed");
        expect(entries).toHaveLength(1);
    });

    it("test_historyTarget_cmd: the command of a <<< transition is sent", () => {
        const fa: FaDefinition = {
            X: [
                ["I", "a", "S1"],
                ["S1", "back", "<<<", "X.back"]
            ]
        };
        const sfsm = new Sfsm(fa);
        const commands = recorder(sfsm);
        sfsm.receiveSignal("a");
        sfsm.receiveSignal("back");
        expect(sfsm.getHeadState()).toBe("I");
        expect(commands).toEqual(["X.back"]);
    });

    it("test_historyTarget_log: the restore is logged with rule 6", () => {
        const sfsm = inTurnB();
        sfsm.receiveSignal("renew");
        sfsm.receiveSignal("renewed");
        const entry = sfsm.getLog()[sfsm.getLog().length - 1];
        expect(entry.rule).toBe("6");
        expect(entry.signal).toBe("renewed");
        expect(entry.stack).toEqual(["APP", "CONV"]);
        expect(entry.state).toBe("CONV:Renewing");
        expect(entry.newStack).toEqual(["APP", "CONV", "TURNS"]);
        expect(entry.newState).toBe("T:B");
    });

    it("test_historyTarget_consume: each restore removes its entries, so undo goes further back", () => {
        const fa: FaDefinition = {
            X: [
                ["I", "a", "S1"],
                ["S1", "b", "S2"],
                ["S2", "c", "S3"],
                ["S3", "undo", "<<<"],
                ["S2", "undo", "<<<"],
                ["S1", "undo", "<<<"]
            ]
        };
        const sfsm = new Sfsm(fa);
        ["a", "b", "c"].forEach(s => sfsm.receiveSignal(s));
        sfsm.receiveSignal("undo");
        expect(sfsm.getHeadState()).toBe("S2");
        sfsm.receiveSignal("undo");
        expect(sfsm.getHeadState()).toBe("S1");
        sfsm.receiveSignal("undo");
        expect(sfsm.getHeadState()).toBe("I");
    });

    it("test_historyTarget_selfloop: self-loops are not recorded", () => {
        const sfsm = inTurnB();
        sfsm.receiveSignal("ping");
        sfsm.receiveSignal("ping");
        sfsm.receiveSignal("undo");
        expect(sfsm.getCurrentStack()).toEqual(["APP", "CONV", "TURNS"]);
        expect(sfsm.getHeadState()).toBe("T:A");
    });

    it("test_historyTarget_short: too little history is a missing transition", () => {
        const fa: FaDefinition = {
            X: [
                ["I", "a", "S1"],
                ["S1", "back", "<<<2"]
            ]
        };
        const strict = new Sfsm(fa);
        strict.receiveSignal("a");
        expect(() => strict.receiveSignal("back")).toThrow(/no transition/);

        const lenient = new Sfsm(fa, { byMissingTransition: "ignore" });
        lenient.receiveSignal("a");
        lenient.receiveSignal("back");
        expect(lenient.getHeadState()).toBe("S1");
    });

    it("test_historyTarget_prefix: a configuration with other frames below the matched frame is refused", () => {
        const fa: FaDefinition = {
            APP: [["I", "go", "SUB"]],
            SUB: [
                ["I", "go", "S:A"],
                ["S:A", "back", "<<<2"],
                ["S:A", "back1", "<<<"],
                ["S:A", "end", "E_SUB"]
            ]
        };
        const sfsm = new Sfsm(fa, { byMissingTransition: "ignore" });
        sfsm.receiveSignal("go");
        expect(sfsm.getCurrentStack()).toEqual(["APP", "SUB"]);
        // Two back is [APP@I]: no SUB frame at the matched position.
        sfsm.receiveSignal("back");
        expect(sfsm.getCurrentStack()).toEqual(["APP", "SUB"]);
        expect(sfsm.getHeadState()).toBe("S:A");
        // One back is [APP@SUB, SUB@I]: same frames below SUB.
        sfsm.receiveSignal("back1");
        expect(sfsm.getCurrentStack()).toEqual(["APP", "SUB"]);
        expect(sfsm.getHeadState()).toBe("I");
    });

    it("test_historyTarget_depth: the history keeps only historyDepth entries", () => {
        const fa: FaDefinition = {
            X: [
                ["I", "a", "S1"],
                ["S1", "b", "S2"],
                ["S2", "c", "S3"],
                ["S3", "back3", "<<<3"],
                ["S3", "back2", "<<<2"]
            ]
        };
        const sfsm = new Sfsm(fa, { historyDepth: 2, byMissingTransition: "ignore" });
        ["a", "b", "c"].forEach(s => sfsm.receiveSignal(s));
        sfsm.receiveSignal("back3");
        expect(sfsm.getHeadState()).toBe("S3");
        sfsm.receiveSignal("back2");
        expect(sfsm.getHeadState()).toBe("S1");
    });

    it("test_historyTarget_loadFA: loading a definition clears the history", () => {
        const fa: FaDefinition = {
            X: [
                ["I", "a", "S1"],
                ["S1", "back", "<<<"]
            ]
        };
        const sfsm = new Sfsm(fa, { byMissingTransition: "ignore" });
        sfsm.receiveSignal("a");
        sfsm.loadFA(fa);
        sfsm.receiveSignal("a");
        sfsm.receiveSignal("back");
        expect(sfsm.getHeadState()).toBe("I");
        sfsm.receiveSignal("back");
        expect(sfsm.getHeadState()).toBe("I");
    });

    it("test_historyTarget_bad: a malformed history target throws", () => {
        const fa: FaDefinition = {
            X: [
                ["I", "a", "S1"],
                ["S1", "b", "<<<0"]
            ]
        };
        const sfsm = new Sfsm(fa, { byMissingTransition: "ignore" });
        sfsm.receiveSignal("a");
        expect(() => sfsm.receiveSignal("b")).toThrow(/malformed history target "<<<0"/);
    });

    it("test_historyTarget_exit:an exit of a sub-FA still pops and forwards", () => {
        const sfsm = inTurnB();
        sfsm.receiveSignal("stop");
        expect(sfsm.getCurrentStack()).toEqual(["APP"]);
        expect(sfsm.getHeadState()).toBe("APP:Stopped");
    });
});

describe("FaValidator – history target", () => {

    it("test_validate_history: <<< and <<<n are valid targets", () => {
        const result = new FaValidator().validate(APP_FA);
        expect(result.errors).toEqual([]);
        expect(result.warnings.filter(w => w.message.includes("<<<"))).toEqual([]);
    });

    it("test_validate_badHist: a malformed history target is an error (rule 15)", () => {
        const fa: FaDefinition = {
            X: [
                ["I", "a", "S1"],
                ["S1", "b", "<<<0"],
                ["S1", "c", "<<<x"]
            ]
        };
        const result = new FaValidator().validate(fa);
        expect(result.valid).toBe(false);
        expect(result.errors.filter(e => e.rule === 15)).toHaveLength(2);
    });
});
