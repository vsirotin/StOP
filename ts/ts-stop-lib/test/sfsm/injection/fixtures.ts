import { FaDefinition, ICommandReceiver, Transition } from "../../../src/sfsm";
import { BehaviourInjection } from "../../../src/sfsm/injection";

// ---------------------------------------------------------------------------
// Fixtures of the behaviour injection tests.
//
// TURNSTILE / FESTIVAL: the example of tutorial chapter 6 (the turnstile of
// chapter 2 §4.2 and the festival chip injection).
// CONVERSATION / AGENT: the case of the aia-frontend prototype in the generic
// format (an agent replaces the idle row of the turns FA by its own states).
// ---------------------------------------------------------------------------

/** The base of tutorial chapter 6: the turnstile with CheckCoin and the service interrupt. */
export const TURNSTILE: FaDefinition = {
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

/** The commands of TURNSTILE, executed by the host. */
export const TURNSTILE_COMMANDS = ["unlock", "stop", "self-test", "resume", "check-weight", "check-form"];

/** The festival chip injection of tutorial chapter 6. */
export function festival(): BehaviourInjection {
    return {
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
}

/** The action names of the festival injection. */
export const FESTIVAL_ACTIONS = ["display", "read-chip", "count-visitor", "beep"];

/** A second injection for CheckCoin (switching A → B): a charity day, every coin-ok asks for a donation. */
export function charity(): BehaviourInjection {
    return {
        replacements: [
            {
                fa: "CheckCoin",
                substitutable: ["checking-form", "coin-ok", "E_OK"],
                substitute: [["checking-form", "coin-ok", "E_OK", "CH.thank"]]
            }
        ],
        "sfsm-commands": [["CH.thank", [["display", "Thank you for your donation!"]]]]
    };
}

/** A conversation: "CM>Ready" starts the turns FA; TURNS idles in I until an agent injects its states. */
export const CONVERSATION: FaDefinition = {
    ROOT: [
        ["I", "CM>Ready", "TURNS"],
        ["TURNS", "CM>Bye", "I"]
    ],
    TURNS: [
        ["I", "CM>Ready", "I"],
        ["I", "CM>Token renewed", "I"],
        ["*", "CM>Bye", "E_DONE"]
    ]
};

/** An agent's injection for CONVERSATION (the aia-frontend case in the generic format). */
export function agent(): BehaviourInjection {
    return {
        replacements: [
            {
                fa: "TURNS",
                substitutable: ["I", "CM>Ready", "I"],
                substitute: [
                    ["I", "CM>Ready", "DR:A", "DR.processA"],
                    ["DR:A", "DR>default", "DR:B", "DR.processB"],
                    ["*", "DR>cancel", "DR:Cancelled", "DR.processCancel"],
                    ["DR:B", "DR>default", "DR:A", "DR.processA"],
                    ["DR:Cancelled", "DR>default", "DR:A", "DR.processA"]
                ]
            }
        ],
        "sfsm-commands": [
            ["DR.processA", [["useContext", "agents:a:processA"]]],
            ["DR.processB", [["useContext", "agents:a:processB"], ["useContext", "agent-types:t:y"]]],
            ["DR.processCancel", []]
        ]
    };
}

/** A deep copy (the tests change fixtures without side effects). */
export function copy<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}

/** The rows of an FA of a compact definition. */
export function rows(definition: FaDefinition, fa: string): Transition[] {
    return definition[fa] as Transition[];
}

/** A command receiver of the host that records its commands and declares `names`. */
export function hostReceiver(names: readonly string[]): ICommandReceiver & { calls: Array<{ command: string; data?: unknown }> } {
    const calls: Array<{ command: string; data?: unknown }> = [];
    return {
        calls,
        receiveCommand: (command: string, data?: unknown) => { calls.push({ command, data }); },
        getCommandNames: () => names
    };
}
