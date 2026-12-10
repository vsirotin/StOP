#!/usr/bin/env node
/**
 * Render a draw.io diagram to PNG with draw.io's own viewer, for a visual check
 * by a human or an AI agent.
 *
 * Uses the viewer of the draw.io VS Code extension (hediet.vscode-drawio,
 * file drawio/src/main/webapp/js/viewer-static.min.js) in headless Chrome.
 * Nothing is downloaded. When the viewer or Chrome is not found, the script
 * exits with code 2 and says why, so that callers can skip the check.
 *
 * Usage: node render-drawio.js <input.drawio> <output.png> [--fa=<FA>] [--viewer=<viewer-static.min.js>] [--chrome=<chrome>]
 *        node render-drawio.js --check [--viewer=...] [--chrome=...]
 *
 * --fa=<FA>: render only the container of this FA (a diagram of json-to-drawio, sfsmRole=facontainer),
 * moved to the top left; for reading the labels of one FA of a large diagram.
 *
 * Environment: DRAWIO_VIEWER (path of viewer-static.min.js), CHROME_PATH (Chrome or Chromium executable).
 * Exit codes: 0 rendered (or, with --check, renderer available); 1 error; 2 viewer or Chrome not found.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const childProcess = require('child_process');
const xml2js = require('xml2js');

const EXIT_ERROR = 1;
const EXIT_SKIPPED = 2;
const VIEWER_IN_EXTENSION = path.join('drawio', 'src', 'main', 'webapp', 'js', 'viewer-static.min.js');
const MARGIN = 40;

// ============ MAIN ============
async function main() {
  const args = process.argv.slice(2);
  const options = Object.fromEntries(args.filter(a => a.startsWith('--') && a.includes('='))
    .map(a => [a.slice(2, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
  const check = args.includes('--check');
  const [inputPath, outputPath] = args.filter(a => !a.startsWith('--'));

  if (!check && (!inputPath || !outputPath)) {
    console.error('Usage: node render-drawio.js <input.drawio> <output.png> [--fa=<FA>] [--viewer=<viewer-static.min.js>] [--chrome=<chrome>]');
    console.error('       node render-drawio.js --check [--viewer=...] [--chrome=...]');
    process.exit(EXIT_ERROR);
  }

  // Read (and cut out the FA) before looking for the renderer: an unknown FA is an error everywhere
  let xml = null;
  if (!check) {
    try {
      xml = fs.readFileSync(inputPath, 'utf-8');
      if (options.fa !== undefined) xml = await onlyFa(xml, options.fa);
    } catch (err) {
      console.error('Error:', err.message);
      process.exit(EXIT_ERROR);
    }
  }

  const viewer = findViewer(options.viewer);
  if (!viewer) {
    skip('draw.io viewer not found (install the VS Code extension hediet.vscode-drawio, or set --viewer / DRAWIO_VIEWER)');
  }
  const chrome = findChrome(options.chrome);
  if (!chrome) {
    skip('Chrome or Chromium not found (set --chrome / CHROME_PATH)');
  }
  if (check) {
    console.log(`Renderer available: viewer ${viewer}, Chrome ${chrome}`);
    return;
  }

  try {
    const size = await diagramSize(xml);
    renderPng(xml, size, viewer, chrome, outputPath);
    console.log(`Rendered: ${outputPath} (${size.width}x${size.height})`);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(EXIT_ERROR);
  }
}

function skip(reason) {
  console.error(`render-drawio: skipped — ${reason}`);
  process.exit(EXIT_SKIPPED);
}

// ============ LOOKUP ============

/** The given viewer, DRAWIO_VIEWER, or the viewer of the newest installed draw.io VS Code extension. */
function findViewer(given) {
  const explicit = given || process.env.DRAWIO_VIEWER;
  if (explicit) return fs.existsSync(explicit) ? explicit : null;
  const candidates = [];
  for (const dir of ['.vscode', '.vscode-insiders', '.vscode-server', '.cursor']) {
    const extensions = path.join(os.homedir(), dir, 'extensions');
    if (!fs.existsSync(extensions)) continue;
    for (const name of fs.readdirSync(extensions)) {
      const viewer = path.join(extensions, name, VIEWER_IN_EXTENSION);
      if (name.startsWith('hediet.vscode-drawio-') && fs.existsSync(viewer)) candidates.push({ name, viewer });
    }
  }
  candidates.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return candidates.length > 0 ? candidates[candidates.length - 1].viewer : null;
}

/** The given Chrome, CHROME_PATH, the macOS applications, or a Chrome/Chromium on the PATH. */
function findChrome(given) {
  const explicit = given || process.env.CHROME_PATH;
  if (explicit) return fs.existsSync(explicit) ? explicit : null;
  const macApps = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ];
  const found = macApps.find(app => fs.existsSync(app));
  if (found) return found;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    const which = childProcess.spawnSync('which', [name], { encoding: 'utf-8' });
    if (which.status === 0 && which.stdout.trim()) return which.stdout.trim();
  }
  return null;
}

// ============ RENDERING ============

/**
 * The diagram with only the container of one FA (sfsmRole=facontainer, sfsmFa=<fa>) and the cells
 * in it (its states and transitions; transitions of older diagrams with parent "1" between its
 * states as well), the container moved to the top left.
 */
async function onlyFa(xml, fa) {
  const parsed = await new xml2js.Parser().parseStringPromise(xml);
  const root = parsed.mxfile.diagram[0].mxGraphModel[0].root[0];
  const cells = root.mxCell || [];
  const styleOf = (cell) => Object.fromEntries((cell.$.style || '').split(';').filter((p) => p.includes('='))
    .map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]));
  const containers = cells.filter((c) => styleOf(c).sfsmRole === 'facontainer');
  const container = containers.find((c) => styleOf(c).sfsmFa === fa);
  if (!container) {
    const names = containers.map((c) => styleOf(c).sfsmFa).join(', ');
    throw new Error(`FA "${fa}" not found in the diagram (FAs: ${names || 'none'})`);
  }

  const kept = new Set([container.$.id]);
  let grown = true;
  while (grown) {
    grown = false;
    for (const cell of cells) {
      const inside = kept.has(cell.$.parent) ||
        (cell.$.edge === '1' && kept.has(cell.$.source) && kept.has(cell.$.target));
      if (!kept.has(cell.$.id) && inside) {
        kept.add(cell.$.id);
        grown = true;
      }
    }
  }
  root.mxCell = cells.filter((c) => c.$.id === '0' || c.$.id === '1' || kept.has(c.$.id));
  const geometry = container.mxGeometry && container.mxGeometry[0].$;
  if (geometry) {
    geometry.x = '20';
    geometry.y = '20';
  }
  return new xml2js.Builder().buildObject(parsed);
}

/** The size of the drawing: the bounding box of the top-level cells plus a margin. */
async function diagramSize(xml) {
  const parsed = await new xml2js.Parser().parseStringPromise(xml);
  const cells = parsed.mxfile.diagram[0].mxGraphModel[0].root[0].mxCell || [];
  let width = 0;
  let height = 0;
  for (const cell of cells) {
    const geometry = cell.mxGeometry && cell.mxGeometry[0].$;
    if (!geometry || cell.$.parent !== '1' || geometry.relative === '1') continue;
    width = Math.max(width, Number(geometry.x || 0) + Number(geometry.width || 0));
    height = Math.max(height, Number(geometry.y || 0) + Number(geometry.height || 0));
  }
  return { width: Math.max(400, Math.ceil(width) + MARGIN), height: Math.max(300, Math.ceil(height) + MARGIN) };
}

/** Writes a page with the diagram and the viewer to a temporary directory and screenshots it with headless Chrome. */
function renderPng(xml, size, viewer, chrome, outputPath) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'render-drawio-'));
  try {
    const config = JSON.stringify({ xml, nav: false, resize: false, toolbar: '', 'auto-fit': false });
    const attribute = config.replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const page = path.join(tmpDir, 'diagram.html');
    fs.writeFileSync(page, `<!doctype html><html><head><meta charset="utf-8"></head>
<body style="margin:0;background:#ffffff">
<div class="mxgraph" data-mxgraph='${attribute}'></div>
<script src="${pathToFileUrl(viewer)}"></script>
</body></html>`);

    const output = path.resolve(outputPath);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.rmSync(output, { force: true });
    const result = childProcess.spawnSync(chrome, [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
      '--allow-file-access-from-files', '--virtual-time-budget=8000',
      `--user-data-dir=${path.join(tmpDir, 'profile')}`,
      `--window-size=${size.width},${size.height}`,
      `--screenshot=${output}`,
      pathToFileUrl(page),
    ], { encoding: 'utf-8', timeout: 60000 });

    if (!fs.existsSync(output)) {
      throw new Error(`Chrome did not write the PNG (exit ${result.status}): ${(result.stderr || result.error || '').toString().trim().split('\n').pop()}`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function pathToFileUrl(file) {
  return require('url').pathToFileURL(path.resolve(file)).href;
}

main();
