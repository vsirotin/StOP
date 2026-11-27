import * as path from "path";
import * as fs from "fs";
import * as childProcess from "child_process";
import * as os from "os";
import { DOMParser } from "@xmldom/xmldom";
// eslint-disable-next-line @typescript-eslint/no-var-requires
const xml2js = require("xml2js");

// ===========================================================================
// json-to-drawio / drawio-to-json CLI — integration tests
//
// `scripts/json-to-drawio.js` draws a compact FA definition as a draw.io UML
// state diagram; `scripts/drawio-to-json.js` reads such a diagram back. The
// SFSM metadata travels in the cell styles (sfsmRole, sfsmFa, sfsmKey,
// sfsmSignal, sfsmCommand), so a round trip returns the same rows.
//
// The test data (test/sfsm/test-data/drawio/) is the turnstile with the
// CheckCoin sub-FA and a service interrupt from the tutorial (history target
// "<<<2"), its variant with "<<<", and a FA whose names need XML escaping.
// turnstile-service.drawio is a prepared diagram of turnstile-service.json.
// ===========================================================================

const scriptsDir = path.resolve(__dirname, "../../scripts");
const testDataDir = path.resolve(__dirname, "test-data/drawio");

interface Cell {
    id: string;
    value: string;
    style: string;
    vertex?: string;
    edge?: string;
    source?: string;
    target?: string;
    parent?: string;
    /** x, y, width, height of mxGeometry (vertices). */
    geometry: { x: number; y: number; width: number; height: number };
    /** The label offset (mxPoint as="offset") of an edge, if any. */
    labelOffset?: { x: number; y: number };
}

interface RawCell {
    $: Omit<Cell, "geometry" | "labelOffset">;
    mxGeometry?: { $: Record<string, string>; mxPoint?: { $: Record<string, string> }[] }[];
}

/** Runs a script of scripts/ and returns its output and exit code. */
function runScript(script: string, args: string[]): { stdout: string; stderr: string; exitCode: number } {
    const result = childProcess.spawnSync(process.execPath, [path.join(scriptsDir, script), ...args], {
        encoding: "utf-8",
    });
    return { stdout: result.stdout, stderr: result.stderr, exitCode: result.status ?? -1 };
}

/**
 * Checks that the XML is well-formed (xmldom throws like xmllint, e.g. on an
 * unescaped "<" in an attribute, which xml2js accepts) and returns its cells.
 */
async function parseCells(xml: string): Promise<Cell[]> {
    new DOMParser().parseFromString(xml, "text/xml");
    const parsed = await new xml2js.Parser({ strict: true }).parseStringPromise(xml);
    return parsed.mxfile.diagram[0].mxGraphModel[0].root[0].mxCell.map((c: RawCell): Cell => {
        const g = c.mxGeometry?.[0];
        const num = (v?: string): number => Number(v ?? 0);
        const offset = g?.mxPoint?.find(p => p.$.as === "offset");
        return {
            ...c.$,
            geometry: { x: num(g?.$.x), y: num(g?.$.y), width: num(g?.$.width), height: num(g?.$.height) },
            labelOffset: offset ? { x: num(offset.$.x), y: num(offset.$.y) } : undefined,
        };
    });
}

/** The value of a key in a draw.io style ("a=1;b=2;"); the root cells have no style. */
function styleAttr(style: string | undefined, key: string): string | undefined {
    return (style ?? "").split(";").find(part => part.startsWith(`${key}=`))?.slice(key.length + 1);
}

/** The rows of a compact definition, one string per row, sorted (order-independent comparison). */
function sortedRows(definition: Record<string, string[][]>): Record<string, string[]> {
    const result: Record<string, string[]> = {};
    for (const [fa, rows] of Object.entries(definition)) {
        result[fa] = rows.map(row => JSON.stringify(row)).sort();
    }
    return result;
}

function readJson(file: string): Record<string, string[][]> {
    return JSON.parse(fs.readFileSync(file, "utf-8"));
}

describe("json-to-drawio / drawio-to-json CLI", () => {
    let tmpDir: string;

    beforeEach(() => {
        tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "drawio-test-"));
    });

    afterEach(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    /** Converts a test-data JSON file to draw.io and returns the XML. */
    function toDrawio(jsonFile: string): string {
        const out = path.join(tmpDir, "out.drawio");
        const result = runScript("json-to-drawio.js", [path.join(testDataDir, jsonFile), out]);
        expect(result.stderr).toBe("");
        expect(result.exitCode).toBe(0);
        return fs.readFileSync(out, "utf-8");
    }

    // ── json-to-drawio ─────────────────────────────────────────────────────

    describe("json-to-drawio", () => {
        it.each(["turnstile-service.json", "turnstile-service-short.json", "special-names.json"])(
            "test_jsonToDrawio_wellForm: %s gives well-formed XML",
            async jsonFile => {
                await expect(parseCells(toDrawio(jsonFile))).resolves.toBeDefined();
            }
        );

        it.each(["turnstile-service.json", "special-names.json"])(
            "test_jsonToDrawio_allStates: every state of %s is a vertex with its sfsmKey",
            async jsonFile => {
                const definition = readJson(path.join(testDataDir, jsonFile));
                const cells = await parseCells(toDrawio(jsonFile));
                for (const [fa, rows] of Object.entries(definition)) {
                    const keys = cells
                        .filter(c => c.vertex === "1" && styleAttr(c.style, "sfsmFa") === fa)
                        .map(c => styleAttr(c.style, "sfsmKey"));
                    const states = new Set(rows.flatMap(([from, , to]) => [from, to]).filter(s => s !== "I"));
                    for (const state of states) {
                        expect(keys).toContain(state);
                    }
                }
            }
        );

        it("test_jsonToDrawio_allRows: every row is an edge with signal and command", async () => {
            const definition = readJson(path.join(testDataDir, "turnstile-service.json"));
            const edges = (await parseCells(toDrawio("turnstile-service.json"))).filter(c => c.edge === "1");
            const rows = Object.values(definition).flat();
            expect(edges).toHaveLength(rows.length);
            const history = edges.find(e => styleAttr(e.style, "sfsmSignal") === "test-ok");
            expect(history && styleAttr(history.style, "sfsmCommand")).toBe("resume");
        });

        it.each([
            ["turnstile-service.json", "<<<2", "↶2"],
            ["turnstile-service-short.json", "<<<", "↶"],
        ])("test_jsonToDrawio_history: %s draws %s as a circle labelled %s", async (jsonFile, target, label) => {
            const cells = await parseCells(toDrawio(jsonFile));
            const node = cells.find(c => c.vertex === "1" && styleAttr(c.style, "sfsmKey") === target);
            expect(node).toBeDefined();
            expect(styleAttr(node!.style, "sfsmRole")).toBe("history");
            expect(node!.style.startsWith("ellipse;")).toBe(true);
            expect(node!.value).toBe(label);
            expect(Number(styleAttr(node!.style, "fontSize"))).toBeGreaterThanOrEqual(16);
        });

        it("test_jsonToDrawio_htmlLabel: labels are HTML-escaped, so draw.io (html=1) shows <loud> as text", async () => {
            const edges = (await parseCells(toDrawio("special-names.json"))).filter(c => c.edge === "1");
            const greet = edges.find(e => styleAttr(e.style, "sfsmCommand") === "Shop.greet <loud>");
            expect(greet).toBeDefined();
            expect(greet!.style).toContain("html=1");
            expect(greet!.value).toContain("Shop.greet &lt;loud&gt;");
            expect(greet!.value).not.toContain("<loud>");
        });

        it.each(["turnstile-service.json", "special-names.json"])(
            "test_jsonToDrawio_header: in %s no state lies in the title bar of its FA container",
            async jsonFile => {
                const cells = await parseCells(toDrawio(jsonFile));
                const containers = cells.filter(c => styleAttr(c.style, "sfsmRole") === "facontainer");
                expect(containers.length).toBeGreaterThan(0);
                for (const container of containers) {
                    const titleHeight = Number(styleAttr(container.style, "startSize"));
                    const children = cells.filter(c => c.vertex === "1" && c.parent === container.id);
                    expect(children.length).toBeGreaterThan(0);
                    for (const child of children) {
                        expect(child.geometry.y).toBeGreaterThanOrEqual(titleHeight);
                        expect(child.geometry.y + child.geometry.height).toBeLessThanOrEqual(container.geometry.height);
                    }
                }
            }
        );

        it("test_jsonToDrawio_parallel: parallel transitions have separate label positions", async () => {
            const edges = (await parseCells(toDrawio("turnstile-service.json")))
                .filter(c => c.edge === "1" && c.source === "state-Turnstile-CheckCoin" && c.target === "state-Turnstile-locked");
            expect(edges.map(e => styleAttr(e.style, "sfsmSignal")).sort()).toEqual(["form-bad", "weight-bad"]);
            const positions = edges.map(e => JSON.stringify(e.labelOffset ?? { x: 0, y: 0 }));
            expect(new Set(positions).size).toBe(edges.length);
        });

        it("test_jsonToDrawio_joker: the joker * is a dashed box labelled as any state, its key stays *", async () => {
            const cells = await parseCells(toDrawio("turnstile-service.json"));
            const joker = cells.find(c => c.vertex === "1" && styleAttr(c.style, "sfsmKey") === "*");
            expect(joker).toBeDefined();
            expect(styleAttr(joker!.style, "sfsmRole")).toBe("joker");
            expect(styleAttr(joker!.style, "dashed")).toBe("1");
            expect(joker!.value).toContain("any state");
        });

        it("test_jsonToDrawio_noArgs: exits with 1 and the usage", () => {
            const result = runScript("json-to-drawio.js", []);
            expect(result.exitCode).toBe(1);
            expect(result.stderr).toContain("Usage");
        });

        it("test_jsonToDrawio_noInput: exits with 1 for a missing input file", () => {
            const result = runScript("json-to-drawio.js", [path.join(tmpDir, "missing.json"), path.join(tmpDir, "x.drawio")]);
            expect(result.exitCode).toBe(1);
            expect(result.stderr).toContain("Error");
        });
    });

    // ── drawio-to-json ─────────────────────────────────────────────────────

    describe("drawio-to-json", () => {
        it("test_drawioToJson_prepared: reads the prepared diagram with <<<2 back to its rows", () => {
            const out = path.join(tmpDir, "out.json");
            const result = runScript("drawio-to-json.js", [path.join(testDataDir, "turnstile-service.drawio"), out]);
            expect(result.exitCode).toBe(0);
            expect(sortedRows(readJson(out))).toEqual(sortedRows(readJson(path.join(testDataDir, "turnstile-service.json"))));
        });

        it("test_drawioToJson_noArgs: exits with 1 and the usage", () => {
            const result = runScript("drawio-to-json.js", []);
            expect(result.exitCode).toBe(1);
            expect(result.stderr).toContain("Usage");
        });

        it("test_drawioToJson_badXml: exits with 1 for malformed XML", () => {
            const bad = path.join(tmpDir, "bad.drawio");
            fs.writeFileSync(bad, '<mxfile><diagram><mxCell id="a<b"/></diagram></mxfile>');
            const result = runScript("drawio-to-json.js", [bad, path.join(tmpDir, "out.json")]);
            expect(result.exitCode).toBe(1);
            expect(result.stderr).toContain("Error");
        });
    });

    // ── render-drawio ──────────────────────────────────────────────────────

    describe("render-drawio", () => {
        // The real rendering needs the draw.io VS Code extension and Chrome; it is
        // skipped where they are missing (e.g. in CI). The exit codes are always tested.
        const rendererAvailable = runScript("render-drawio.js", ["--check"]).exitCode === 0;
        const itWithRenderer = rendererAvailable ? it : it.skip;

        it("test_renderDrawio_noArgs: exits with 1 and the usage", () => {
            const result = runScript("render-drawio.js", []);
            expect(result.exitCode).toBe(1);
            expect(result.stderr).toContain("Usage");
        });

        it("test_renderDrawio_noViewer: exits with 2 (skipped) when the viewer is missing", () => {
            const result = runScript("render-drawio.js", [
                path.join(testDataDir, "turnstile-service.drawio"), path.join(tmpDir, "out.png"),
                `--viewer=${path.join(tmpDir, "missing.js")}`,
            ]);
            expect(result.exitCode).toBe(2);
            expect(result.stderr).toContain("skipped");
            expect(fs.existsSync(path.join(tmpDir, "out.png"))).toBe(false);
        });

        it("test_renderDrawio_noChrome: exits with 2 (skipped) when Chrome is missing", () => {
            const result = runScript("render-drawio.js", [
                "--check", `--viewer=${path.join(scriptsDir, "render-drawio.js")}`, `--chrome=${path.join(tmpDir, "missing")}`,
            ]);
            expect(result.exitCode).toBe(2);
            expect(result.stderr).toContain("Chrome");
        });

        itWithRenderer("test_renderDrawio_png: renders the prepared diagram to a PNG", () => {
            const out = path.join(tmpDir, "out.png");
            const result = runScript("render-drawio.js", [path.join(testDataDir, "turnstile-service.drawio"), out]);
            expect(result.exitCode).toBe(0);
            const png = fs.readFileSync(out);
            expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
            expect(png.length).toBeGreaterThan(10000);
        }, 90000);

        itWithRenderer("test_renderDrawio_badXml: exits with 1 for a file that is not a diagram", () => {
            const bad = path.join(tmpDir, "bad.drawio");
            fs.writeFileSync(bad, "not xml");
            const result = runScript("render-drawio.js", [bad, path.join(tmpDir, "out.png")]);
            expect(result.exitCode).toBe(1);
            expect(result.stderr).toContain("Error");
        });
    });

    // ── compare-compact-jsons ──────────────────────────────────────────────

    describe("compare-compact-jsons", () => {
        it("test_compareJsons_differ: exits with 1 and names the row when a history target differs", () => {
            const changed = readJson(path.join(testDataDir, "turnstile-service.json"));
            changed.Turnstile = changed.Turnstile.map(row => (row[2] === "<<<2" ? [row[0], row[1], "<<<", row[3]] : row));
            const other = path.join(tmpDir, "changed.json");
            fs.writeFileSync(other, JSON.stringify(changed));
            const result = runScript("compare-compact-jsons.js", [path.join(testDataDir, "turnstile-service.json"), other]);
            expect(result.exitCode).toBe(1);
            expect(result.stdout).toContain("FILES DIFFER");
            expect(result.stdout).toContain('"<<<2"');
        });

        it("test_compareJsons_faName: exits with 1 when an FA is renamed (same number of FAs)", () => {
            const a = path.join(tmpDir, "a.json");
            const b = path.join(tmpDir, "b.json");
            fs.writeFileSync(a, JSON.stringify({ X: [["I", "go", "E_done"]] }));
            fs.writeFileSync(b, JSON.stringify({ Y: [["I", "go", "E_done"]] }));
            const result = runScript("compare-compact-jsons.js", [a, b]);
            expect(result.exitCode).toBe(1);
            expect(result.stdout).toContain("FILES DIFFER");
        });

        it("test_compareJsons_noArgs: exits with 1 and the usage", () => {
            const result = runScript("compare-compact-jsons.js", []);
            expect(result.exitCode).toBe(1);
            expect(result.stderr).toContain("Usage");
        });
    });

    // ── Round trip ─────────────────────────────────────────────────────────

    describe("round trip json-to-drawio → drawio-to-json → compare-compact-jsons", () => {
        it.each(["turnstile-service.json", "turnstile-service-short.json", "special-names.json"])(
            "test_roundTrip_identic: %s comes back identical",
            jsonFile => {
                const input = path.join(testDataDir, jsonFile);
                const drawio = path.join(tmpDir, "rt.drawio");
                const back = path.join(tmpDir, "rt.json");
                expect(runScript("json-to-drawio.js", [input, drawio]).exitCode).toBe(0);
                expect(runScript("drawio-to-json.js", [drawio, back]).exitCode).toBe(0);
                const compare = runScript("compare-compact-jsons.js", [input, back]);
                expect(compare.exitCode).toBe(0);
                expect(compare.stdout).toContain("FILES ARE IDENTICAL");
                expect(sortedRows(readJson(back))).toEqual(sortedRows(readJson(input)));
            }
        );
    });
});
