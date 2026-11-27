import { Sfsm, SfsmOptions } from "../../../src/sfsm";
import { ActionCallee, BehaviourInjector } from "../../../src/sfsm/BehaviourInjector";
import { BehaviourInjection } from "../../../src/sfsm/injection";
import { agent, charity, CONVERSATION, festival, FESTIVAL_ACTIONS, hostReceiver, TURNSTILE, TURNSTILE_COMMANDS } from "./fixtures";

// ---------------------------------------------------------------------------
// BehaviourInjector: the actions of injected commands, the routing of the
// other commands, and apply / revert / switch on a running SFSM.
// ---------------------------------------------------------------------------

type ActionCall = [string, readonly string[], unknown];

/** A running turnstile with a host receiver and an injector whose actions are recorded. */
function setUp(options: SfsmOptions = {}, extraActions: Record<string, ActionCallee> = {}) {
    const sfsm = new Sfsm(TURNSTILE, options);
    const host = hostReceiver(TURNSTILE_COMMANDS);
    sfsm.setCommandReceiver(host);
    const actions: ActionCall[] = [];
    const callees: Record<string, ActionCallee> = {};
    for (const name of FESTIVAL_ACTIONS) {
        callees[name] = (args, data) => { actions.push([name, args, data]); };
    }
    const injector = new BehaviourInjector(sfsm, { actions: { ...callees, ...extraActions } });
    sfsm.receiveSignal("start");
    return { sfsm, host, actions, injector };
}

function hostCommands(host: ReturnType<typeof hostReceiver>): string[] {
    return host.calls.map(call => call.command);
}

describe("BehaviourInjector – actions and routing", () => {

    it("test_actions_order: the actions of an injected command run in order, with their arguments", () => {
        const { sfsm, host, actions, injector } = setUp();
        expect(injector.apply(festival())).toEqual({ ok: true, staleHistory: [] });
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-bad");
        expect(sfsm.getHeadState()).toBe("FE:reading-chip");
        expect(actions).toEqual([
            ["display", ["Reading your festival chip ..."], undefined],
            ["read-chip", [], undefined]
        ]);
        expect(hostCommands(host)).toEqual(["check-weight"]);
    });

    it("test_actions_data: a command ending with $ passes the data of the signal to its actions", () => {
        const { sfsm, actions, injector } = setUp();
        injector.apply(festival());
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-bad");
        actions.length = 0;
        sfsm.receiveSignal("coin-ok", "chip-4711");
        expect(actions).toEqual([
            ["display", ["Welcome to the festival!"], "chip-4711"],
            ["count-visitor", ["festival"], "chip-4711"]
        ]);
    });

    it("test_actions_route: the other commands go unchanged to the previous receiver", () => {
        const { sfsm, host, injector } = setUp();
        injector.apply(festival());
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-bad");
        sfsm.receiveSignal("coin-ok", "chip-4711");
        expect(sfsm.getHeadState()).toBe("unlocked");
        expect(hostCommands(host)).toEqual(["check-weight", "unlock"]);
        expect(host.calls[1].data).toBeUndefined();
    });

    it("test_actions_base: without an injection every command goes to the previous receiver", () => {
        const { sfsm, host, actions } = setUp();
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-ok");
        sfsm.receiveSignal("coin-ok");
        expect(hostCommands(host)).toEqual(["check-weight", "check-form", "unlock"]);
        expect(actions).toEqual([]);
    });

    it("test_actions_throw: an action that throws stops the remaining actions; the error propagates", () => {
        const { sfsm, actions, injector } = setUp({}, { display: () => { throw new Error("panel broken"); } });
        injector.apply(festival());
        sfsm.receiveSignal("coin");
        expect(() => sfsm.receiveSignal("weight-bad")).toThrow("panel broken");
        expect(actions).toEqual([]);   // "read-chip" did not run
    });

    it("test_actions_noRecv: without a previous receiver the other commands are dropped, as by the SFSM", () => {
        const sfsm = new Sfsm(TURNSTILE);
        const actions: string[] = [];
        const injector = new BehaviourInjector(sfsm, { actions: { display: ([text]) => { actions.push(text); }, "read-chip": () => { }, "count-visitor": () => { }, beep: () => { } } });
        expect(injector.apply(festival()).ok).toBe(true);
        sfsm.receiveSignal("start");
        sfsm.receiveSignal("coin");
        expect(() => sfsm.receiveSignal("weight-bad")).not.toThrow();
        expect(actions).toEqual(["Reading your festival chip ..."]);
    });

    it("test_actions_agent: the case of the frontend prototype", () => {
        const sfsm = new Sfsm(CONVERSATION);
        const host = hostReceiver([]);
        sfsm.setCommandReceiver(host);
        const contexts: string[] = [];
        const injector = new BehaviourInjector(sfsm, { actions: { useContext: ([coordinate]) => { contexts.push(coordinate); } } });
        expect(injector.apply(agent()).ok).toBe(true);
        sfsm.receiveSignal("CM>Ready");                // pushes TURNS and forwards "CM>Ready" into it
        expect(sfsm.getHeadState()).toBe("DR:A");
        sfsm.receiveSignal("DR>default");
        expect(sfsm.getHeadState()).toBe("DR:B");
        sfsm.receiveSignal("DR>cancel");
        expect(sfsm.getHeadState()).toBe("DR:Cancelled");
        expect(contexts).toEqual(["agents:a:processA", "agents:a:processB", "agent-types:t:y"]);
        expect(sfsm.getCurrentStack()).toEqual(["ROOT", "TURNS"]);
        expect(host.calls).toEqual([]);
    });
});

describe("BehaviourInjector – apply", () => {

    it("test_apply_inForce: getInjection returns the injection in force", () => {
        const { injector } = setUp();
        expect(injector.getInjection()).toBeNull();
        const injection = festival();
        injector.apply(injection);
        expect(injector.getInjection()).toEqual(festival());
        injector.apply(null);
        expect(injector.getInjection()).toBeNull();
    });

    it("test_apply_revert: apply(null) goes back to the base rows", () => {
        const { sfsm, actions, injector } = setUp();
        injector.apply(festival());
        expect(injector.apply(null)).toEqual({ ok: true, staleHistory: [] });
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-bad");
        expect(sfsm.getHeadState()).toBe("locked");
        expect(actions).toEqual([]);
    });

    it("test_apply_nullBase: apply(null) without an injection in force succeeds", () => {
        const { injector } = setUp();
        expect(injector.apply(null)).toEqual({ ok: true, staleHistory: [] });
    });

    it("test_apply_switch: switching A → B builds B on the base, not on A", () => {
        const { sfsm, actions, injector } = setUp();
        injector.apply(festival());
        expect(injector.apply(charity()).ok).toBe(true);
        expect(injector.getInjection()).toEqual(charity());

        // The festival rows are gone: a light chip is rejected again.
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-bad");
        expect(sfsm.getHeadState()).toBe("locked");

        // The charity row is in force.
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-ok");
        sfsm.receiveSignal("coin-ok");
        expect(sfsm.getHeadState()).toBe("unlocked");
        expect(actions).toEqual([["display", ["Thank you for your donation!"], undefined]]);
    });

    it("test_apply_onStack: refused while a replaced FA of the new injection is on the stack", () => {
        const { sfsm, injector } = setUp();
        sfsm.receiveSignal("coin");
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile", "CheckCoin"]);
        expect(injector.apply(festival())).toEqual({ ok: false, reason: 'the replaced FA "CheckCoin" is on the stack' });
        expect(injector.getInjection()).toBeNull();
        sfsm.receiveSignal("weight-bad");
        expect(sfsm.getHeadState()).toBe("locked");   // the base rows are still in force
    });

    it("test_apply_onStackOld: refused while a replaced FA of the injection in force is on the stack", () => {
        const { sfsm, injector } = setUp();
        injector.apply(festival());
        sfsm.receiveSignal("coin");
        expect(injector.apply(null)).toEqual({ ok: false, reason: 'the replaced FA "CheckCoin" is on the stack' });
        expect(injector.apply(charity())).toEqual({ ok: false, reason: 'the replaced FA "CheckCoin" is on the stack' });
        expect(injector.getInjection()).toEqual(festival());
        sfsm.receiveSignal("weight-bad");
        expect(sfsm.getHeadState()).toBe("FE:reading-chip");   // the festival is still in force
    });

    it("test_apply_root: the root FA is always on the stack and cannot be replaced", () => {
        const { injector } = setUp();
        const result = injector.apply({
            replacements: [{ fa: "Turnstile", substitutable: ["unlocked", "push", "locked"], substitute: [["unlocked", "push", "locked", "stop"]] }]
        });
        expect(result).toEqual({ ok: false, reason: 'the replaced FA "Turnstile" is on the stack' });
    });

    it("test_apply_invalid: an invalid injection is refused with the first error; the SFSM is unchanged", () => {
        const { sfsm, injector } = setUp();
        injector.apply(festival());
        const typo = festival();
        typo.replacements[0].substitutable = ["checking-weight", "weight-bad", "E_Reject"];
        const result = injector.apply(typo);
        expect(result.ok).toBe(false);
        expect(result.ok === false && result.reason).toMatch(/^I2: .*not found in FA "CheckCoin"/);
        expect(injector.getInjection()).toEqual(festival());
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-bad");
        expect(sfsm.getHeadState()).toBe("FE:reading-chip");
    });

    it("test_apply_actions: an action the injector does not have is refused (I7)", () => {
        const sfsm = new Sfsm(TURNSTILE);
        const injector = new BehaviourInjector(sfsm, { actions: { display: () => { } } });
        const result = injector.apply(festival());
        expect(result.ok === false && result.reason).toMatch(/^I7: /);
    });

    it("test_apply_known: the commands of the previous receiver are the known commands (I5, I11)", () => {
        const { injector } = setUp();
        const hostCommand: BehaviourInjection = {
            replacements: [{ fa: "CheckCoin", substitutable: ["checking-form", "coin-ok", "E_OK"], substitute: [["checking-form", "coin-ok", "E_OK", "check-form"]] }]
        };
        expect(injector.apply(hostCommand).ok).toBe(true);

        const nobody: BehaviourInjection = {
            replacements: [{ fa: "CheckCoin", substitutable: ["checking-form", "coin-ok", "E_OK"], substitute: [["checking-form", "coin-ok", "E_OK", "CH.ring"]] }]
        };
        expect(injector.apply(nobody)).toEqual({ ok: false, reason: expect.stringMatching(/^I5: .*CH\.ring/) });

        const clash: BehaviourInjection = {
            ...hostCommand,
            "sfsm-commands": [["check-form", [["beep", "1"]]]]
        };
        expect(injector.apply(clash)).toEqual({ ok: false, reason: expect.stringMatching(/^I11: .*check-form/) });
    });
});

describe("BehaviourInjector – stack and history", () => {

    it("test_apply_keep: the stack and the history are kept; <<<2 returns into the replaced FA", () => {
        const { sfsm, actions, injector } = setUp();
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-ok");
        sfsm.receiveSignal("service");                 // CheckCoin popped
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile"]);

        expect(injector.apply(charity())).toEqual({ ok: true, staleHistory: [] });
        sfsm.receiveSignal("service-done");
        sfsm.receiveSignal("test-ok");                 // <<<2: back into CheckCoin:checking-form
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile", "CheckCoin"]);
        expect(sfsm.getHeadState()).toBe("checking-form");

        sfsm.receiveSignal("coin-ok");                 // the charity row of the restored FA
        expect(sfsm.getHeadState()).toBe("unlocked");
        expect(actions).toEqual([["display", ["Thank you for your donation!"], undefined]]);
    });

    it("test_apply_keepLog: the log of the SFSM is kept", () => {
        const { sfsm, injector } = setUp();
        const before = sfsm.getLog();
        injector.apply(festival());
        expect(sfsm.getLog()).toEqual(before);
    });

    it("test_apply_stale: history entries with states missing in the new definition are reported", () => {
        const { sfsm, injector } = setUp();
        injector.apply(festival());
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-bad");              // CheckCoin: FE:reading-chip
        sfsm.receiveSignal("service");                 // Turnstile: maintenance

        expect(injector.apply(null)).toEqual({ ok: true, staleHistory: ["CheckCoin:FE:reading-chip"] });

        // Reported, not changed: <<<2 still leads back into the stale state.
        sfsm.receiveSignal("service-done");
        sfsm.receiveSignal("test-ok");
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile", "CheckCoin"]);
        expect(sfsm.getHeadState()).toBe("FE:reading-chip");
    });

    it("test_apply_clear: clearHistory clears the history; nothing is stale", () => {
        const { sfsm, injector } = setUp({ byMissingTransition: "ignore" });
        injector.apply(festival());
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-bad");
        sfsm.receiveSignal("service");

        expect(injector.apply(null, { clearHistory: true })).toEqual({ ok: true, staleHistory: [] });
        sfsm.receiveSignal("service-done");
        sfsm.receiveSignal("test-ok");                 // too little history: a missing transition
        expect(sfsm.getCurrentStack()).toEqual(["Turnstile"]);
        expect(sfsm.getHeadState()).toBe("testing");
    });

    it("test_apply_clearRefused: a refused apply does not clear the history", () => {
        const { sfsm, injector } = setUp();
        sfsm.receiveSignal("coin");
        sfsm.receiveSignal("weight-ok");
        sfsm.receiveSignal("service");
        const typo = festival();
        typo.replacements[0].fa = "Other";
        expect(injector.apply(typo, { clearHistory: true }).ok).toBe(false);
        sfsm.receiveSignal("service-done");
        sfsm.receiveSignal("test-ok");
        expect(sfsm.getHeadState()).toBe("checking-form");
    });
});

describe("BehaviourInjector – not while a signal is processed", () => {

    it("test_apply_inAction: apply from an action throws", () => {
        let injector!: BehaviourInjector;
        const sfsm = new Sfsm(TURNSTILE);
        injector = new BehaviourInjector(sfsm, {
            actions: { display: () => { injector.apply(null); }, "read-chip": () => { }, "count-visitor": () => { }, beep: () => { } }
        });
        injector.apply(festival());
        sfsm.receiveSignal("start");
        sfsm.receiveSignal("coin");
        expect(() => sfsm.receiveSignal("weight-bad")).toThrow(/while .*signal/);
        expect(injector.getInjection()).toEqual(festival());
    });

    it("test_apply_inCommand: apply from a command receiver throws", () => {
        const sfsm = new Sfsm(TURNSTILE);
        let injector!: BehaviourInjector;
        sfsm.setCommandReceiver({
            receiveCommand: (command) => { if (command === "check-weight") injector.apply(festival()); },
            getCommandNames: () => TURNSTILE_COMMANDS
        });
        injector = new BehaviourInjector(sfsm, { actions: {} });
        sfsm.receiveSignal("start");
        expect(() => sfsm.receiveSignal("coin")).toThrow(/while .*signal/);
        expect(injector.getInjection()).toBeNull();
    });
});
