import { CommandReceiverBase, FaDefinition, Sfsm, wireSfsm } from "../../../src/sfsm";
import { BehaviourInjection } from "../../../src/sfsm/injection";
import { BehaviourInjector } from "../../../src/sfsm/BehaviourInjector";
import { InjectionValidator } from "../../../src/sfsm/tools/InjectionValidator";

// ---------------------------------------------------------------------------
// The examples of tutorial chapter 6, "Behaviour Injection".
//
// The turnstile of chapter 2 §4.2 gets a festival day: a festival chip is
// lighter than a coin, so the weight check reports "weight-bad"; the
// injection replaces the rejection by reading the chip. Kept identical to the
// tutorial markdown so readers can copy-paste-verify.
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

const festival: BehaviourInjection = {
    replacements: [
        {
            fa: "CheckCoin",
            substitutable: ["checking-weight", "weight-bad", "E_Rejected"],
            substitute: [
                ["checking-weight", "weight-bad", "FE:reading-chip", "FE.read-chip"],
                ["FE:reading-chip", "coin-ok", "E_OK", "FE.welcome$"],
                ["FE:reading-chip", "form-bad", "E_Rejected", "FE.reject-chip"]
            ]
        }
    ],
    "sfsm-commands": [
        ["FE.read-chip", [["display", "Reading your festival chip ..."], ["read-chip"]]],
        ["FE.welcome$", [["display", "Welcome to the festival!"], ["count-visitor", "festival"]]],
        ["FE.reject-chip", [["display", "This chip is not valid"], ["beep", "3"]]]
    ]
};

/** The gate and the coin checker of the turnstile: they execute the commands of the base. */
class Gate extends CommandReceiverBase {
    readonly commands: string[] = [];
    constructor() { super(["unlock", "stop", "self-test", "resume", "check-weight", "check-form"]); }
    protected handleCommand(command: string): void { this.commands.push(command); }
}

/** The devices behind the actions of the festival: what the callees do. */
interface FestivalDevices {
    panel: string[];
    chipReads: number;
    visitors: Array<[string, string]>;
    beeps: number;
}

function festivalTurnstile(sfsmOptions = {}) {
    const sfsm = new Sfsm(turnstileWithServiceFa, sfsmOptions);
    const gate = new Gate();
    wireSfsm(sfsm, [], [], [gate]);                  // the hub executes "unlock", "check-weight", ...

    const devices: FestivalDevices = { panel: [], chipReads: 0, visitors: [], beeps: 0 };
    const injector = new BehaviourInjector(sfsm, {
        actions: {
            "display": ([text]) => { devices.panel.push(text); },
            "read-chip": () => { devices.chipReads++; },
            "count-visitor": ([event], chip) => { devices.visitors.push([event, chip as string]); },
            "beep": ([times]) => { devices.beeps += Number(times); },
        },
    });
    return { sfsm, gate, devices, injector };
}

describe("Tutorial – 6.4 Behaviour injection: apply, switch, revert", () => {

    it("should read a festival chip while the festival injection is in force", () => {
        const { sfsm, gate, devices, injector } = festivalTurnstile();
        sfsm.receiveSignal("start");
        expect(sfsm.getHeadState()).toBe("locked");

        expect(injector.apply(festival)).toEqual({ ok: true, staleHistory: [] });

        sfsm.receiveSignal("coin");
        expect(sfsm.getHeadState()).toBe("checking-weight");
        sfsm.receiveSignal("weight-bad");
        expect(sfsm.getHeadState()).toBe("FE:reading-chip");
        expect(devices.panel).toEqual(["Reading your festival chip ..."]);
        expect(devices.chipReads).toBe(1);

        sfsm.receiveSignal("coin-ok", "chip-4711");
        expect(devices.panel).toEqual(["Reading your festival chip ...", "Welcome to the festival!"]);
        expect(devices.visitors).toEqual([["festival", "chip-4711"]]);
        expect(sfsm.getHeadState()).toBe("unlocked");
        expect(gate.commands).toEqual(["check-weight", "unlock"]);

        sfsm.receiveSignal("push");
        expect(sfsm.getHeadState()).toBe("locked");

        expect(injector.apply(null)).toEqual({ ok: true, staleHistory: [] });
        expect(injector.getInjection()).toBeNull();
    });

    it("should reject an invalid chip", () => {
        const { sfsm, devices, injector } = festivalTurnstile();
        sfsm.receiveSignal("start");
        injector.apply(festival);
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-bad");
        sfsm.receiveSignal("form-bad");
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile"]);
        expect(sfsm.getHeadState()).toBe("locked");
        expect(devices.panel[1]).toBe("This chip is not valid");
        expect(devices.beeps).toBe(3);
    });

    it("should reject a light coin again after the festival", () => {
        const { sfsm, devices, injector } = festivalTurnstile();
        sfsm.receiveSignal("start");
        injector.apply(festival);
        injector.apply(null);
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-bad");
        expect(sfsm.getHeadState()).toBe("locked");
        expect(devices.panel).toEqual([]);
    });

    it("should refuse the injection while a coin is checked", () => {
        const { sfsm, injector } = festivalTurnstile();
        sfsm.receiveSignal("start");
        sfsm.receiveSignal("coin");
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile", "CheckCoin"]);
        expect(injector.apply(festival)).toEqual({ ok: false, reason: 'the replaced FA "CheckCoin" is on the stack' });
        expect(injector.getInjection()).toBeNull();
    });

    it("should report the history entry of an interrupted chip check when the festival ends", () => {
        const { sfsm, injector } = festivalTurnstile();
        sfsm.receiveSignal("start");
        injector.apply(festival);
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-bad");
        sfsm.receiveSignal("service");
        expect(sfsm.getHeadState()).toBe("maintenance");

        expect(injector.apply(null)).toEqual({ ok: true, staleHistory: ["CheckCoin:FE:reading-chip"] });
    });

    it("should clear the history with the injection on request", () => {
        const { sfsm, injector } = festivalTurnstile({ byMissingTransition: "ignore" });
        sfsm.receiveSignal("start");
        injector.apply(festival);
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-bad");
        sfsm.receiveSignal("service");

        expect(injector.apply(null, { clearHistory: true })).toEqual({ ok: true, staleHistory: [] });
        sfsm.receiveSignal("service-done");
        sfsm.receiveSignal("test-ok");                 // too little history: a missing transition
        expect(sfsm.getHeadState()).toBe("testing");
    });
});

describe("Tutorial – 6.5 Which signals are accepted now?", () => {

    it("should list the signals of the injected rows first, then those of the ancestors", () => {
        const { sfsm, injector } = festivalTurnstile();
        sfsm.receiveSignal("start");
        injector.apply(festival);
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-bad");
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile", "CheckCoin"]);
        expect(sfsm.getAcceptedSignals()).toEqual(["coin-ok", "form-bad", "weight-bad", "service"]);
    });
});

describe("Tutorial – 6.6 Validation", () => {

    it("should accept the festival injection", () => {
        const result = new InjectionValidator().validate(turnstileWithServiceFa, festival, {
            actions: ["display", "read-chip", "count-visitor", "beep"],
        });
        expect(result).toEqual({ valid: true, errors: [], warnings: [] });
    });

    it("should find a typo in the substitutable row", () => {
        const typo = JSON.parse(JSON.stringify(festival)) as BehaviourInjection;
        typo.replacements[0].substitutable = ["checking-weight", "weight-bad", "E_Reject"];
        const result = new InjectionValidator().validate(turnstileWithServiceFa, typo);
        expect(result.valid).toBe(false);
        expect(result.errors).toHaveLength(1);
        expect(result.errors[0]).toMatchObject({
            rule: "I2",
            type: "error",
            faName: "CheckCoin",
            message: 'row ["checking-weight","weight-bad","E_Reject"] not found in FA "CheckCoin"',
        });
    });
});
