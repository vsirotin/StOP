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
// "<<<2"), its variant with "<<<", a FA whose names need XML escaping, and
// target-initial.json with transitions back to the initial state "I" (from the
// joker "*", also with the signal "*", and self-loops of "I"), and
// sub-fa-shared.json with one sub-FA used in two FAs.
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
    /** The waypoints (Array as="points") of an edge. */
    points: Point[];
}

interface Point {
    x: number;
    y: number;
}

interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}

interface RawCell {
    $: Omit<Cell, "geometry" | "labelOffset" | "points">;
    mxGeometry?: {
        $: Record<string, string>;
        mxPoint?: { $: Record<string, string> }[];
        Array?: { mxPoint?: { $: Record<string, string> }[] }[];
    }[];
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
            points: (g?.Array?.[0]?.mxPoint ?? []).map(p => ({ x: num(p.$.x), y: num(p.$.y) })),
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

/**
 * The line of an edge as draw.io draws it (coordinates relative to the edge's parent, the FA
 * container): from exitX/exitY on the source over the waypoints to entryX/entryY on the target.
 */
function edgeRoute(edge: Cell, cells: Cell[]): Point[] {
    const at = (id: string | undefined, fx: string, fy: string): Point => {
        const g = cells.find(c => c.id === id)!.geometry;
        return {
            x: g.x + g.width * Number(styleAttr(edge.style, fx)),
            y: g.y + g.height * Number(styleAttr(edge.style, fy)),
        };
    };
    return [at(edge.source, "exitX", "exitY"), ...edge.points, at(edge.target, "entryX", "entryY")];
}

/**
 * The box of an edge label: centred at the middle of the line (by length) plus the label offset,
 * as draw.io places it. The size is a low estimate (5 px per character, 12 px per line), so that
 * an overlap found is a real one.
 */
function labelRect(edge: Cell, cells: Cell[]): Rect {
    const route = edgeRoute(edge, cells);
    const lengths = route.slice(1).map((p, i) => Math.hypot(p.x - route[i].x, p.y - route[i].y));
    let rest = lengths.reduce((a, b) => a + b, 0) / 2;
    let middle = route[route.length - 1];
    for (let i = 0; i < lengths.length; i++) {
        if (rest <= lengths[i] && lengths[i] > 0) {
            const t = rest / lengths[i];
            middle = { x: route[i].x + (route[i + 1].x - route[i].x) * t, y: route[i].y + (route[i + 1].y - route[i].y) * t };
            break;
        }
        rest -= lengths[i];
    }
    const lines = edge.value.split("\n");
    const width = Math.max(...lines.map(l => l.length)) * 5;
    const height = lines.length * 12;
    const center = { x: middle.x + (edge.labelOffset?.x ?? 0), y: middle.y + (edge.labelOffset?.y ?? 0) };
    return { x: center.x - width / 2, y: center.y - height / 2, width, height };
}

function overlaps(a: Rect, b: Rect): boolean {
    return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** The lightness (0…1, HSL) of a colour "#RRGGBB". */
function lightness(colour: string): number {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16) / 255);
    return (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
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
        it.each(["turnstile-service.json", "turnstile-service-short.json", "special-names.json", "target-initial.json", "sub-fa-shared.json"])(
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

        it("test_jsonToDrawio_targetInitial: a transition to I ends at the initial vertex of its FA", async () => {
            const definition = readJson(path.join(testDataDir, "target-initial.json"));
            const cells = await parseCells(toDrawio("target-initial.json"));
            for (const [fa, rows] of Object.entries(definition)) {
                const initial = cells.find(
                    c => styleAttr(c.style, "sfsmRole") === "initial" && styleAttr(c.style, "sfsmFa") === fa
                );
                expect(initial).toBeDefined();
                const toInitial = cells.filter(
                    c => c.edge === "1" && styleAttr(c.style, "sfsmFa") === fa && c.target === initial!.id
                );
                expect(toInitial).toHaveLength(rows.filter(([, , to]) => to === "I").length);
            }
        });

        it("test_jsonToDrawio_targetInitialLayout: the states of an FA with a transition to I are laid out (not all at one default position)", async () => {
            const cells = await parseCells(toDrawio("target-initial.json"));
            const container = cells.find(c => c.id === "container-Player")!;
            const states = cells.filter(c => c.vertex === "1" && c.parent === container.id);
            const positions = new Set(states.map(c => `${c.geometry.x},${c.geometry.y}`));
            expect(positions.size).toBe(states.length);
        });

        it.each(["turnstile-service.json", "special-names.json", "target-initial.json", "sub-fa-shared.json"])(
            "test_jsonToDrawio_layout: in %s no states overlap, no label covers a state, all lines and labels lie in their FA container",
            async jsonFile => {
                const cells = await parseCells(toDrawio(jsonFile));
                const containers = cells.filter(c => styleAttr(c.style, "sfsmRole") === "facontainer");
                for (const container of containers) {
                    const inside: Rect = { x: 0, y: 0, width: container.geometry.width, height: container.geometry.height };
                    const states = cells.filter(c => c.vertex === "1" && c.parent === container.id);
                    const edges = cells.filter(c => c.edge === "1" && styleAttr(c.style, "sfsmFa") === styleAttr(container.style, "sfsmFa"));
                    expect(edges.length).toBeGreaterThan(0);
                    states.forEach((a, i) =>
                        states.slice(i + 1).forEach(b => expect([a.id, b.id, overlaps(a.geometry, b.geometry)]).toEqual([a.id, b.id, false]))
                    );
                    for (const edge of edges) {
                        // The transitions are children of their FA container (they move with it)
                        expect(edge.parent).toBe(container.id);
                        for (const p of edgeRoute(edge, cells)) {
                            expect(overlaps({ ...p, width: 0.1, height: 0.1 }, inside)).toBe(true);
                        }
                        const label = labelRect(edge, cells);
                        expect(overlaps(label, inside)).toBe(true);
                        for (const state of states) {
                            expect([edge.value, state.id, overlaps(label, state.geometry)]).toEqual([edge.value, state.id, false]);
                        }
                    }
                }
            }
        );

        it("test_jsonToDrawio_selfLoops: the self-loops of a state are separate loops on its right, none encloses another", async () => {
            const cells = await parseCells(toDrawio("target-initial.json"));
            const initial = cells.find(c => c.id === "init-Turns")!;
            const loops = cells.filter(c => c.edge === "1" && c.source === initial.id && c.target === initial.id);
            expect(loops).toHaveLength(2);
            const bands = loops.map(loop => {
                expect(loop.points.length).toBeGreaterThanOrEqual(2);
                for (const p of loop.points) {
                    expect(p.x).toBeGreaterThan(initial.geometry.x + initial.geometry.width);
                }
                const ys = loop.points.map(p => p.y);
                return { top: Math.min(...ys), bottom: Math.max(...ys) };
            });
            bands.sort((a, b) => a.top - b.top);
            expect(bands[0].bottom).toBeLessThan(bands[1].top);
            const [first, second] = loops.map(loop => labelRect(loop, cells));
            expect(overlaps(first, second)).toBe(false);
        });

        it("test_jsonToDrawio_ellipseEnds: a line ends on the border of an ellipse, not on its bounding box", async () => {
            const cells = await parseCells(toDrawio("turnstile-service.json"));
            const ellipses = cells.filter(c => c.vertex === "1" && c.style.startsWith("ellipse;"));
            const ends = cells.filter(c => c.edge === "1" && ellipses.some(e => e.id === c.target));
            expect(ends.length).toBeGreaterThan(0);
            for (const edge of ends) {
                const g = ellipses.find(e => e.id === edge.target)!.geometry;
                const end = edgeRoute(edge, cells).pop()!;
                const nx = (end.x - (g.x + g.width / 2)) / (g.width / 2);
                const ny = (end.y - (g.y + g.height / 2)) / (g.height / 2);
                expect(Math.abs(Math.hypot(nx, ny) - 1)).toBeLessThan(0.02);
                expect(styleAttr(edge.style, "entryPerimeter")).toBe("0");
            }
        });

        it("test_jsonToDrawio_labelLines: a transition with a command has the label 'signal' / '/ target:command' on two lines", async () => {
            const edges = (await parseCells(toDrawio("turnstile-service.json"))).filter(c => c.edge === "1");
            const edge = edges.find(e => styleAttr(e.style, "sfsmSignal") === "test-ok")!;
            expect(edge.value).toBe("test-ok\n/ &lt;&lt;&lt;2:resume");
        });

        it("test_jsonToDrawio_subFaColour: a sub-FA box has the light colour of the body of its own FA container", async () => {
            const cells = await parseCells(toDrawio("target-initial.json"));
            const containerOf = (fa: string) =>
                cells.find(c => styleAttr(c.style, "sfsmRole") === "facontainer" && styleAttr(c.style, "sfsmFa") === fa)!;
            const colours = new Set<string>();
            for (const fa of ["Session", "Turns"]) {
                const box = cells.find(c => styleAttr(c.style, "sfsmRole") === "subfa" && styleAttr(c.style, "sfsmKey") === fa)!;
                const body = styleAttr(containerOf(fa).style, "swimlaneFillColor")!;
                expect(styleAttr(box.style, "fillColor")).toBe(body);
                expect(styleAttr(containerOf(fa).style, "fillColor")).toBe(body);
                expect(lightness(body)).toBeGreaterThan(0.8);
                colours.add(body);
            }
            // Different sub-FAs, different colours; an FA that is no sub-FA stays white
            expect(colours.size).toBe(2);
            expect(styleAttr(containerOf("Player").style, "swimlaneFillColor")).toBe("#FFFFFF");
        });

        it("test_jsonToDrawio_subFaColourShared: an FA used as sub-FA in several FAs has one colour", async () => {
            const cells = await parseCells(toDrawio("sub-fa-shared.json"));
            const boxes = cells.filter(c => styleAttr(c.style, "sfsmRole") === "subfa" && styleAttr(c.style, "sfsmKey") === "Pay");
            expect(boxes).toHaveLength(2);
            const body = styleAttr(
                cells.find(c => styleAttr(c.style, "sfsmRole") === "facontainer" && styleAttr(c.style, "sfsmFa") === "Pay")!.style,
                "swimlaneFillColor"
            );
            for (const box of boxes) {
                expect(styleAttr(box.style, "fillColor")).toBe(body);
            }
        });

        it("test_jsonToDrawio_whiteStates: states are white (not transparent) on a coloured FA, labels have the FA colour as background", async () => {
            const cells = await parseCells(toDrawio("target-initial.json"));
            const session = cells.find(c => c.id === "container-Session")!;
            const body = styleAttr(session.style, "swimlaneFillColor");
            const ready = cells.find(c => c.id === "state-Session-ready")!;
            expect(styleAttr(ready.style, "fillColor")).toBe("#FFFFFF");
            const exit = cells.find(c => c.id === "state-Session-E_Error")!;
            expect(styleAttr(exit.style, "fillColor")).toBe("#FFFFFF");
            const edges = cells.filter(c => c.edge === "1" && c.parent === session.id);
            expect(edges.length).toBeGreaterThan(0);
            for (const edge of edges) {
                expect(styleAttr(edge.style, "labelBackgroundColor")).toBe(body);
            }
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

        it("test_renderDrawio_faUnknown: --fa with an unknown FA exits with 1 and names the FAs of the diagram", () => {
            const result = runScript("render-drawio.js", [
                path.join(testDataDir, "turnstile-service.drawio"), path.join(tmpDir, "out.png"), "--fa=NoSuchFa",
            ]);
            expect(result.exitCode).toBe(1);
            expect(result.stderr).toContain("NoSuchFa");
            expect(result.stderr).toContain("Turnstile");
            expect(result.stderr).toContain("CheckCoin");
            expect(fs.existsSync(path.join(tmpDir, "out.png"))).toBe(false);
        });

        itWithRenderer("test_renderDrawio_fa: --fa renders only that FA container, moved to the top left", () => {
            const input = path.join(tmpDir, "rt.drawio");
            expect(runScript("json-to-drawio.js", [path.join(testDataDir, "turnstile-service.json"), input]).exitCode).toBe(0);
            const size = (stdout: string): number[] => stdout.match(/\((\d+)x(\d+)\)/)!.slice(1).map(Number);
            const whole = runScript("render-drawio.js", [input, path.join(tmpDir, "whole.png")]);
            const part = runScript("render-drawio.js", [input, path.join(tmpDir, "part.png"), "--fa=CheckCoin"]);
            expect(whole.exitCode).toBe(0);
            expect(part.exitCode).toBe(0);
            const [wholeWidth, wholeHeight] = size(whole.stdout);
            const [partWidth, partHeight] = size(part.stdout);
            expect(partWidth).toBeLessThanOrEqual(wholeWidth);
            expect(partHeight).toBeLessThan(wholeHeight / 2 + 100);
        }, 90000);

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
        it.each(["turnstile-service.json", "turnstile-service-short.json", "special-names.json", "target-initial.json", "sub-fa-shared.json"])(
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
