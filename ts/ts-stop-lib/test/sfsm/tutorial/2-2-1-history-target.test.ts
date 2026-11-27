import { Sfsm, FaDefinition, Transition } from "../../../src/sfsm";

// ---------------------------------------------------------------------------
// The history target "<<<n" from the tutorial, "4.2 Going back: the history
// target".
//
// The stacked turnstile of 4.1 gets a service interrupt: from any state,
// also inside the CheckCoin sub-FA, the signal "service" leads to
// "maintenance"; after the self-test, "test-ok" goes back two recorded
// transitions with "<<<2" and restores the interrupted configuration.
// Kept identical to the tutorial markdown so readers can copy-paste-verify.
// ---------------------------------------------------------------------------

const turnstileWithServiceFa: FaDefinition = {
    Turnstile: [
        ["I", "start", "locked"],
        ["locked", "coin", "CheckCoin"],
        ["CheckCoin", "coin-ok", "unlocked", "unlock"],
        ["CheckCoin", "weight-bad", "locked"],
        ["CheckCoin", "form-bad", "locked"],
        ["unlocked", "push", "locked"],
        ["*", "service", "maintenance", "stop"],
        ["maintenance", "service-done", "testing", "self-test"],
        ["testing", "test-ok", "<<<2", "resume"]
    ],
    CheckCoin: [
        ["I", "coin", "checking-weight", "check-weight"],
        ["checking-weight", "weight-ok", "checking-form", "check-form"],
        ["checking-form", "coin-ok", "E_OK"],
        ["checking-weight", "weight-bad", "E_Rejected"],
        ["checking-form", "form-bad", "E_Rejected"]
    ]
};

/** The variant without the self-test: "service-done" goes back one transition with "<<<". */
const turnstileWithShortServiceFa: FaDefinition = {
    ...turnstileWithServiceFa,
    Turnstile: [
        ...(turnstileWithServiceFa.Turnstile as Transition[]).slice(0, 7),
        ["maintenance", "service-done", "<<<", "resume"]
    ]
};

/** Collects the commands the SFSM sends. */
function withCommands(definition: FaDefinition): { sfsm: Sfsm; commands: string[] } {
    const sfsm = new Sfsm(definition, { byMissingTransition: "ignore" });
    const commands: string[] = [];
    sfsm.setCommandReceiver({
        receiveCommand: (command: string) => { commands.push(command); },
        getCommandNames: () => ["check-weight", "check-form", "unlock", "stop", "self-test", "resume"],
    });
    return { sfsm, commands };
}

describe("Tutorial – History target <<<n (turnstile with service interrupt)", () => {

    it("should interrupt CheckCoin and return into it with <<<2 after the self-test", () => {
        const { sfsm, commands } = withCommands(turnstileWithServiceFa);
        sfsm.receiveSignal("start");
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-ok");
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile", "CheckCoin"]);
        expect(sfsm.getHeadState()).toBe("checking-form");

        // "service" is not handled by CheckCoin: it moves up to Turnstile,
        // whose joker row matches; CheckCoin is popped (rule 2.2.1).
        sfsm.receiveSignal("service");
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile"]);
        expect(sfsm.getHeadState()).toBe("maintenance");

        sfsm.receiveSignal("service-done");
        expect(sfsm.getHeadState()).toBe("testing");

        // Two transitions back: before "service-done" and before "service".
        sfsm.receiveSignal("test-ok");
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile", "CheckCoin"]);
        expect(sfsm.getHeadState()).toBe("checking-form");
        expect(commands).toEqual(["check-weight", "check-form", "stop", "self-test", "resume"]);

        // The coin check continues where it was interrupted.
        sfsm.receiveSignal("coin-ok");
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile"]);
        expect(sfsm.getHeadState()).toBe("unlocked");
    });

    it("should return to a flat state the same way (unlocked → service → unlocked)", () => {
        const { sfsm } = withCommands(turnstileWithServiceFa);
        sfsm.receiveSignal("start");
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-ok");
        sfsm.receiveSignal("coin-ok");
        expect(sfsm.getHeadState()).toBe("unlocked");

        sfsm.receiveSignal("service");
        sfsm.receiveSignal("service-done");
        sfsm.receiveSignal("test-ok");
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile"]);
        expect(sfsm.getHeadState()).toBe("unlocked");
    });

    it("should go back one transition with <<< in the variant without self-test", () => {
        const { sfsm, commands } = withCommands(turnstileWithShortServiceFa);
        sfsm.receiveSignal("start");
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("service");
        expect(sfsm.getHeadState()).toBe("maintenance");

        sfsm.receiveSignal("service-done");
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile", "CheckCoin"]);
        expect(sfsm.getHeadState()).toBe("checking-weight");
        expect(commands).toEqual(["check-weight", "stop", "resume"]);
    });

    it("should count transitions, not interrupts: a service during testing changes the target of <<<2", () => {
        const { sfsm } = withCommands(turnstileWithServiceFa);
        sfsm.receiveSignal("start");
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("service");       // checking-weight → maintenance
        sfsm.receiveSignal("service-done");  // maintenance → testing
        sfsm.receiveSignal("service");       // testing → maintenance (a recorded transition)
        sfsm.receiveSignal("service-done");  // maintenance → testing
        sfsm.receiveSignal("test-ok");       // two back: "testing", not CheckCoin
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile"]);
        expect(sfsm.getHeadState()).toBe("testing");
    });

    it("should handle test-ok like a missing transition when the history is too short", () => {
        const sfsm = new Sfsm(turnstileWithServiceFa, { historyDepth: 1, byMissingTransition: "ignore" });
        sfsm.receiveSignal("start");
        sfsm.receiveSignal("service");
        sfsm.receiveSignal("service-done");
        // Only one configuration is kept, "<<<2" needs two: the state stays.
        sfsm.receiveSignal("test-ok");
        expect(sfsm.getHeadState()).toBe("testing");
    });
});
