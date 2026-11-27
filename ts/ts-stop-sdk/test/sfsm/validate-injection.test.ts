import * as path from "path";
import * as fs from "fs";
import * as childProcess from "child_process";
import * as os from "os";

// ===========================================================================
// validate-injection CLI — integration tests
//
// `scripts/validate-injection.js` is the CLI counterpart of the
// InjectionValidator of @vsirotin/ts-stop: it validates a behaviour injection
// against its base FA definition (rules I1–I12) and prints a report in the
// format of validate-fa.js. Exit code 0 if there is no error, 1 otherwise.
//
// The test data (test-data/validate-injection/) is the festival example of
// tutorial chapter 6 and variants of it.
// ===========================================================================

const testDataDir = path.resolve(__dirname, "test-data/validate-injection");
const BASE = path.join(testDataDir, "turnstile-base.json");
const FESTIVAL = path.join(testDataDir, "festival.json");

interface Report {
    valid: boolean;
    errorCount: number;
    warningCount: number;
    errors: Array<{ rule: string; message: string; faName?: string; item?: string }>;
    warnings: Array<{ rule: string; message: string; faName?: string; item?: string }>;
}

function validateInjection(args: string[]): { stdout: string; stderr: string; exitCode: number } {
    const scriptPath = path.resolve(__dirname, "../../scripts/validate-injection.js");
    const result = childProcess.spawnSync(process.execPath, [scriptPath, ...args], { encoding: "utf-8" });
    return { stdout: result.stdout, stderr: result.stderr, exitCode: result.status ?? -1 };
}

/** The JSON report at the start of stdout (followed by the summary line). */
function reportOf(stdout: string): Report {
    return JSON.parse(stdout.slice(0, stdout.lastIndexOf("}") + 1)) as Report;
}

describe("validate-injection CLI", () => {
    let tmpDir: string;

    beforeEach(() => {
        tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "validate-injection-test-"));
    });

    afterEach(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("test_validateInjectionCli_valid: the festival injection is valid, exit code 0", () => {
        const { stdout, exitCode } = validateInjection([BASE, FESTIVAL, "--actions=display,read-chip,count-visitor,beep"]);
        expect(exitCode).toBe(0);
        expect(reportOf(stdout)).toEqual({ valid: true, errorCount: 0, warningCount: 0, errors: [], warnings: [] });
        expect(stdout).toContain("Validation PASSED: 0 warning(s).");
    });

    it("test_validateInjectionCli_error: a typo in the substitutable row is error I2, exit code 1", () => {
        const { stdout, stderr, exitCode } = validateInjection([BASE, path.join(testDataDir, "festival-typo.json")]);
        expect(exitCode).toBe(1);
        const report = reportOf(stdout);
        expect(report.valid).toBe(false);
        expect(report.errorCount).toBe(1);
        expect(report.errors[0]).toMatchObject({ rule: "I2", faName: "CheckCoin" });
        expect(report.errors[0].message).toMatch(/not found in FA "CheckCoin"/);
        expect(stderr).toContain("Validation FAILED: 1 error(s), 0 warning(s).");
    });

    it("test_validateInjectionCli_warning: an unused command is warning I6, exit code 0", () => {
        const { stdout, exitCode } = validateInjection([BASE, path.join(testDataDir, "festival-unused-command.json")]);
        expect(exitCode).toBe(0);
        const report = reportOf(stdout);
        expect(report.valid).toBe(true);
        expect(report.warnings.map(w => w.rule)).toEqual(["I6"]);
        expect(stdout).toContain("Validation PASSED: 1 warning(s).");
    });

    it("test_validateInjectionCli_malformed: a malformed injection is error I4", () => {
        const { stdout, exitCode } = validateInjection([BASE, path.join(testDataDir, "malformed.json")]);
        expect(exitCode).toBe(1);
        expect(new Set(reportOf(stdout).errors.map(e => e.rule))).toEqual(new Set(["I4"]));
    });

    it("test_validateInjectionCli_actions: --actions checks the action names (I7)", () => {
        const { stdout, exitCode } = validateInjection([BASE, FESTIVAL, "--actions=display,read-chip,count-visitor"]);
        expect(exitCode).toBe(1);
        const report = reportOf(stdout);
        expect(report.errors.map(e => e.rule)).toEqual(["I7"]);
        expect(report.errors[0].message).toMatch(/beep/);
    });

    it("test_validateInjectionCli_known: --known-commands replaces the commands of the base (I11)", () => {
        const { stdout, exitCode } = validateInjection([BASE, FESTIVAL, "--known-commands=unlock,FE.welcome$"]);
        expect(exitCode).toBe(1);
        expect(reportOf(stdout).errors.map(e => e.rule)).toEqual(["I11"]);
    });

    it("test_validateInjectionCli_output: the report is written to the output file", () => {
        const output = path.join(tmpDir, "reports", "festival-report.json");
        const { stdout, exitCode } = validateInjection([BASE, path.join(testDataDir, "festival-typo.json"), output]);
        expect(exitCode).toBe(1);
        expect(stdout).toContain(`Validation report written to: ${output}`);
        const report = JSON.parse(fs.readFileSync(output, "utf-8")) as Report;
        expect(report.errors[0].rule).toBe("I2");
    });

    it("test_validateInjectionCli_noArgs: without the two files it prints the usage, exit code 1", () => {
        for (const args of [[], [BASE]]) {
            const { stderr, exitCode } = validateInjection(args);
            expect(exitCode).toBe(1);
            expect(stderr).toMatch(/Usage: node validate-injection\.js <base\.json> <injection\.json>/);
        }
    });

    it("test_validateInjectionCli_noFile: a missing file, exit code 1", () => {
        const { stderr, exitCode } = validateInjection([BASE, path.join(tmpDir, "missing.json")]);
        expect(exitCode).toBe(1);
        expect(stderr).toMatch(/not found: .*missing\.json/);
    });

    it("test_validateInjectionCli_badJson: a file that is not JSON, exit code 1", () => {
        const { stderr, exitCode } = validateInjection([BASE, path.join(testDataDir, "not-json.json")]);
        expect(exitCode).toBe(1);
        expect(stderr).toMatch(/Failed to parse .*not-json\.json/);
    });

    it("test_validateInjectionCli_badBase: an invalid base, exit code 1", () => {
        const { stderr, exitCode } = validateInjection([path.join(testDataDir, "not-json.json"), FESTIVAL]);
        expect(exitCode).toBe(1);
        expect(stderr).toMatch(/Failed to parse .*not-json\.json/);
    });
});
