#!/usr/bin/env node
/**
 * Convert SFSM compact-format FA JSON to draw.io UML state diagram
 * Each FA is a separate container, sub-FAs are boxes in it; a sub-FA box and the body of the
 * sub-FA's own container have the same light colour. ELK lays out each FA:
 * states, orthogonal routes and the places of the transition labels (no label covers a state)
 * A history target ("<<<" or "<<<n") is drawn as a small circle labelled "↶" or "↶n" (sfsmRole=history)
 * The joker from-state "*" is a dashed box "any state (*)" (sfsmRole=joker)
 * Usage: node json-to-drawio.js <input-json> <output-drawio>
 */

const fs = require('fs');
const path = require('path');
const ELK = require('elkjs').default;

const elk = new ELK();

/** Height of the title bar of an FA container (draw.io swimlane "startSize"); states are placed below it. */
const CONTAINER_TITLE_HEIGHT = 35;
/** Font size of the state names (draw.io's default) and of the transition labels. */
const STATE_FONT_SIZE = 12;
const EDGE_FONT_SIZE = 11;
/** Line height and padding of a transition label, for the label sizes given to ELK. */
const EDGE_LINE_HEIGHT = 14;
const EDGE_LABEL_PADDING = 3;
/** A "/ target:command" line longer than this (characters) is broken after the colon. */
const MAX_LABEL_LINE = 36;
/** Self-loops: horizontal reach out of the state, minimal height of a loop, gap between loops and to the label. */
const SELF_LOOP_REACH = 30;
const SELF_LOOP_MIN_HEIGHT = 18;
const SELF_LOOP_GAP = 6;
/** A state name wider than this is wrapped at its spaces. */
const MAX_BOX_WIDTH = 170;
/** ELK "layered", top-down, orthogonal routing; labels are placed by ELK and get space of their own. */
const ELK_LAYOUT_OPTIONS = {
  'elk.algorithm': 'layered',
  'elk.direction': 'DOWN',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.padding': '[top=20,left=20,bottom=20,right=20]',
  'elk.spacing.nodeNode': '40',
  'elk.spacing.edgeNode': '20',
  'elk.spacing.edgeEdge': '12',
  'elk.spacing.edgeLabel': '4',
  'elk.spacing.labelLabel': '6',
  'elk.layered.spacing.nodeNodeBetweenLayers': '40',
  'elk.layered.spacing.edgeNodeBetweenLayers': '20',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '12',
  'elk.edgeLabels.placement': 'CENTER',
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES'
};
/**
 * Light colours for sub-FAs (draw.io's pastel fills, with a darker border): the box of a sub-FA
 * in its parents and the body of its own FA container have the same colour; black text stays
 * readable. Assigned in the order of first use as sub-FA, repeated after the last.
 */
const SUB_FA_COLOURS = [
  { fill: '#DAE8FC', stroke: '#6C8EBF' }, // blue
  { fill: '#D5E8D4', stroke: '#82B366' }, // green
  { fill: '#FFE6CC', stroke: '#D79B00' }, // orange
  { fill: '#E1D5E7', stroke: '#9673A6' }, // purple
  { fill: '#FFF2CC', stroke: '#D6B656' }, // yellow
  { fill: '#F8CECC', stroke: '#B85450' }, // red
  { fill: '#D4EFEF', stroke: '#4A9A9A' }  // teal
];
/** The colour of an FA that is no sub-FA (e.g. the root FA). */
const PLAIN_FA_COLOUR = { fill: '#FFFFFF', stroke: '#000000' };
/** The joker from-state: a row from "*" applies in every state of its FA. */
const JOKER_STATE = '*';

// ============ MAIN ============
async function main() {
  const [inputJsonPath, outputDrawioPath] = process.argv.slice(2);
  
  if (!inputJsonPath || !outputDrawioPath) {
    console.error('Usage: node json-to-drawio.js <input-json> <output-drawio>');
    process.exit(1);
  }

  try {
    const faData = JSON.parse(fs.readFileSync(inputJsonPath, 'utf-8'));
    const drawio = await generateDrawio(faData);
    
    // Ensure output directory exists
    const outputDir = path.dirname(outputDrawioPath);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    
    fs.writeFileSync(outputDrawioPath, drawio);
    console.log(`Generated: ${outputDrawioPath}`);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

// ============ CONVERSION LOGIC ============

async function generateDrawio(faData) {
  const allFaNames = Object.keys(faData);
  const cellsMap = new Map();
  const edgeList = [];
  const stateNodeMap = new Map(); // `${faKey}:${state}` -> nodeId
  
  let containerYOffset = 20; // Track vertical position of containers
  
  const faColours = subFaColours(faData);

  // Process each FA and create its container with nested states
  for (const faName of allFaNames) {
    containerYOffset = await processFAWithContainer(faName, faData, allFaNames, faColours, cellsMap, edgeList, stateNodeMap, containerYOffset);
  }
  
  // Convert to drawio
  return buildDrawioXml(cellsMap, edgeList);
}

/** The colour of every FA used as sub-FA (target of a row in another FA), in the order of first use. */
function subFaColours(faData) {
  const colours = new Map();
  for (const [faKey, transitions] of Object.entries(faData)) {
    for (const [, , to] of transitions) {
      if (to !== faKey && Object.prototype.hasOwnProperty.call(faData, to) && !colours.has(to)) {
        colours.set(to, SUB_FA_COLOURS[colours.size % SUB_FA_COLOURS.length]);
      }
    }
  }
  return colours;
}

async function processFAWithContainer(faKey, faData, allFaNames, faColours, cellsMap, edgeList, stateNodeMap, containerYPos) {
  const transitions = faData[faKey];
  const colour = faColours.get(faKey) || PLAIN_FA_COLOUR;
  const containerId = `container-${faKey}`;
  const initId = `init-${faKey}`;
  const nodeIdOf = (state) => (state === 'I' ? initId : `state-${faKey}-${state}`);

  // The states in the order of their first appearance (ELK keeps this order where it can).
  // A from-state is only a joker if it is "*"; a target "I" ends at the initial vertex.
  const targets = new Set(transitions.map((tr) => tr[2]));
  const states = [];
  for (const [from, , to] of transitions) {
    for (const state of [from, to]) {
      if (state !== 'I' && !states.includes(state)) states.push(state);
    }
  }

  const vertices = [{
    id: initId,
    state: 'I',
    value: '',
    style: `ellipse;whiteSpace=wrap;html=1;aspect=fixed;fillColor=#000000;strokeColor=#000000;sfsmRole=initial;sfsmFa=${faKey};`,
    width: 20,
    height: 20
  }];
  for (const state of states) {
    vertices.push({ id: nodeIdOf(state), state, ...vertexFor(state, faKey, allFaNames, targets, faColours) });
  }

  // ELK lays out the states, routes the transitions orthogonally and places their labels,
  // so that no label covers a state or another label. The label sizes are estimated.
  // Self-loops are not given to ELK: they are drawn on the right of their state, in an area
  // that ELK keeps free (a node label of that size, placed outside on the right; not drawn).
  const labels = transitions.map(([, signal, to, command]) => edgeLabelLines(signal, to, command));
  const labelSizes = labels.map((lines) => ({
    width: Math.ceil(Math.max(...lines.map((line) => textWidth(line, EDGE_FONT_SIZE)))) + 2 * EDGE_LABEL_PADDING,
    height: lines.length * EDGE_LINE_HEIGHT + 2 * EDGE_LABEL_PADDING
  }));
  const isSelfLoop = ([from, , to]) => from === to;
  const loopAreas = new Map(); // vertex id -> { width, height, loops: [{ index, height }] }
  transitions.forEach((tr, index) => {
    if (!isSelfLoop(tr)) return;
    const id = nodeIdOf(tr[0]);
    if (!loopAreas.has(id)) loopAreas.set(id, { width: 0, height: 0, loops: [] });
    const area = loopAreas.get(id);
    const height = Math.max(labelSizes[index].height, SELF_LOOP_MIN_HEIGHT);
    area.height += (area.loops.length ? SELF_LOOP_GAP : 0) + height;
    area.width = Math.max(area.width, SELF_LOOP_REACH + SELF_LOOP_GAP + labelSizes[index].width);
    area.loops.push({ index, height });
  });
  const graph = {
    id: `graph-${faKey}`,
    layoutOptions: ELK_LAYOUT_OPTIONS,
    children: vertices.map((v) => {
      const child = { id: v.id, width: v.width, height: v.height };
      const area = loopAreas.get(v.id);
      if (area) {
        child.labels = [{ text: 'self-loops', width: area.width, height: area.height }]; // ELK ignores a label without text
        child.layoutOptions = { 'elk.nodeLabels.placement': 'OUTSIDE V_CENTER H_RIGHT' };
      }
      return child;
    }),
    edges: transitions.flatMap((tr, index) => (isSelfLoop(tr) ? [] : [{
      id: `tr-${faKey}-${index}`,
      sources: [nodeIdOf(tr[0])],
      targets: [nodeIdOf(tr[2])],
      labels: [{ text: labels[index].join('\n'), ...labelSizes[index] }]
    }]))
  };

  let layout = null;
  try {
    layout = await elk.layout(graph);
  } catch (err) {
    console.warn(`Warning: ELK layout failed for ${faKey} (${err.message}), using a simple grid`);
  }

  // Node boxes in ELK coordinates (relative to the container, without its title bar)
  const boxes = new Map();
  if (layout) {
    for (const node of layout.children) {
      boxes.set(node.id, { x: node.x, y: node.y, width: node.width, height: node.height });
    }
  } else {
    vertices.forEach((v, i) => {
      boxes.set(v.id, { x: 20 + (i % 4) * 200, y: 20 + Math.floor(i / 4) * 120, width: v.width, height: v.height });
    });
  }

  // The states: ELK positions are moved below the title bar of the container (CONTAINER_TITLE_HEIGHT)
  for (const v of vertices) {
    const box = boxes.get(v.id);
    cellsMap.set(v.id, {
      id: v.id,
      value: v.value,
      style: v.style,
      x: Math.round(box.x),
      y: Math.round(box.y) + CONTAINER_TITLE_HEIGHT,
      width: v.width,
      height: v.height,
      parent: containerId
    });
    stateNodeMap.set(`${faKey}:${v.state}`, v.id);
  }

  let contentWidth = layout ? layout.width : 0;
  let contentHeight = layout ? layout.height : 0;
  for (const [id, box] of boxes) {
    const area = loopAreas.get(id) || { width: 0, height: 0 };
    contentWidth = Math.max(contentWidth, box.x + box.width + area.width + 20);
    contentHeight = Math.max(contentHeight, box.y + (box.height + area.height) / 2 + 20);
  }
  const containerWidth = Math.ceil(Math.max(280, contentWidth, textWidth(faKey, 12) + 40));
  const containerHeight = Math.ceil(Math.max(100, contentHeight)) + CONTAINER_TITLE_HEIGHT;

  cellsMap.set(containerId, {
    id: containerId,
    value: faKey,
    // Title bar and body in the colour of the FA (white if it is no sub-FA), never transparent
    style: `swimlane;whiteSpace=wrap;html=1;startSize=${CONTAINER_TITLE_HEIGHT};fontStyle=1;rounded=1;arcSize=4;fillColor=${colour.fill};swimlaneFillColor=${colour.fill};strokeColor=${colour.stroke};sfsmRole=facontainer;sfsmFa=${faKey};`,
    x: 20,
    y: containerYPos,
    width: containerWidth,
    height: containerHeight,
    parent: '1'
  });

  // The transitions: children of the container (they move with it), drawn along ELK's route.
  // Start and end are fixed on the borders of the states (exitX/exitY, entryX/entryY);
  // the label is put where ELK placed it (an offset from the middle of the line).
  const layoutEdges = new Map((layout ? layout.edges : []).map((e) => [e.id, e]));
  for (const [id, area] of loopAreas) {
    routeSelfLoops(boxes.get(id), area, labelSizes).forEach((section, i) => {
      layoutEdges.set(`tr-${faKey}-${area.loops[i].index}`, section);
    });
  }
  transitions.forEach(([from, signal, to, command], index) => {
    const edgeId = `tr-${faKey}-${index}`;
    const sourceId = nodeIdOf(from);
    const targetId = nodeIdOf(to);
    let style = `html=1;rounded=1;endArrow=block;endFill=1;fontSize=${EDGE_FONT_SIZE};labelBackgroundColor=${colour.fill};`;
    let points = [];
    let labelOffset = null;

    const routed = layoutEdges.get(edgeId);
    const section = routed && routed.sections && routed.sections[0];
    if (section) {
      // ELK ends a route on the bounding box; on an ellipse it is moved onto the ellipse along
      // the last segment, and draw.io's own projection (towards the centre) is switched off.
      const src = boxes.get(sourceId);
      const trg = boxes.get(targetId);
      const start = onShape(section.startPoint, src, isEllipse(cellsMap.get(sourceId)));
      const end = onShape(section.endPoint, trg, isEllipse(cellsMap.get(targetId)));
      const route = [start, ...(section.bendPoints || []), end]
        .map((p) => ({ x: p.x, y: p.y + CONTAINER_TITLE_HEIGHT }));
      style += `exitX=${ratio(start.x - src.x, src.width)};exitY=${ratio(start.y - src.y, src.height)};exitDx=0;exitDy=0;exitPerimeter=0;`;
      style += `entryX=${ratio(end.x - trg.x, trg.width)};entryY=${ratio(end.y - trg.y, trg.height)};entryDx=0;entryDy=0;entryPerimeter=0;`;
      points = route.slice(1, -1);
      const label = routed.labels && routed.labels[0];
      if (label) {
        const middle = pointAtHalfLength(route);
        labelOffset = {
          x: Math.round(label.x + label.width / 2 - middle.x),
          y: Math.round(label.y + label.height / 2 + CONTAINER_TITLE_HEIGHT - middle.y)
        };
      }
    } else {
      style += 'edgeStyle=orthogonalEdgeStyle;';
    }
    style += `sfsmRole=transition;sfsmFa=${faKey};sfsmSignal=${signal};sfsmCommand=${command || ''};`;

    edgeList.push({
      id: edgeId,
      value: labels[index].join('\n'),
      style,
      source: sourceId,
      target: targetId,
      parent: containerId,
      points: points.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
      labelOffset
    });
  });

  // Return next Y position for next container (with some spacing)
  return containerYPos + containerHeight + 30;
}

/**
 * The shape of a state: exit states (E_…) are ellipses with a thick border, history
 * targets small circles, sub-FAs grey boxes, the joker "*" a dashed box, others rounded
 * boxes. Every shape is big enough for its (estimated) text. States are white (not transparent),
 * also on a coloured FA; a sub-FA box has the colour of its FA (faColours).
 */
function vertexFor(state, faKey, allFaNames, targets, faColours) {
  const meta = `sfsmFa=${faKey};sfsmKey=${state};`;
  if (state.startsWith('E_') && targets.has(state)) {
    const w = textWidth(state, STATE_FONT_SIZE);
    const circle = w + 20 <= 60;
    return {
      value: state,
      style: `ellipse;whiteSpace=wrap;html=1;strokeWidth=3;fillColor=#FFFFFF;sfsmRole=exit;${meta}`,
      width: circle ? 60 : Math.ceil(w * 1.15 + 30),
      height: circle ? 60 : 50
    };
  }
  if (isHistoryTarget(state)) {
    // History target "<<<n": n transitions back (not the UML "H", which means the last active substate)
    return {
      value: historyLabel(state),
      style: `ellipse;whiteSpace=wrap;html=1;aspect=fixed;strokeWidth=2;fillColor=#FFFFFF;fontStyle=1;fontSize=18;sfsmRole=history;${meta}`,
      width: 40,
      height: 40
    };
  }
  if (allFaNames.includes(state) && targets.has(state)) {
    // Sub-FA: a box in the colour of its own FA container
    const colour = faColours.get(state) || PLAIN_FA_COLOUR;
    return {
      value: state,
      style: `rounded=0;whiteSpace=wrap;html=1;fillColor=${colour.fill};strokeColor=${colour.stroke};strokeWidth=2;sfsmRole=subfa;${meta}`,
      ...boxSize(state, 100)
    };
  }
  if (state === JOKER_STATE) {
    // Joker from-state "*": the row applies in every state of this FA; not a state of its own
    const value = `any state (${state})`;
    return {
      value,
      style: `rounded=1;whiteSpace=wrap;html=1;arcSize=20;dashed=1;fillColor=#F5F5F5;fontColor=#666666;sfsmRole=joker;${meta}`,
      ...boxSize(value, 100)
    };
  }
  return {
    value: state,
    style: `rounded=1;whiteSpace=wrap;html=1;arcSize=20;fillColor=#FFFFFF;sfsmRole=state;${meta}`,
    ...boxSize(state, 100)
  };
}

/** The size of a box for a text that draw.io wraps at spaces (whiteSpace=wrap). */
function boxSize(text, minWidth) {
  const words = text.split(/\s+/).filter(Boolean);
  const longest = Math.max(...words.map((w) => textWidth(w, STATE_FONT_SIZE)));
  const width = Math.ceil(Math.max(minWidth, Math.min(MAX_BOX_WIDTH, textWidth(text, STATE_FONT_SIZE) + 24), longest + 24));
  const space = textWidth(' ', STATE_FONT_SIZE);
  let lines = 1;
  let line = 0;
  for (const word of words) {
    const w = textWidth(word, STATE_FONT_SIZE);
    if (line > 0 && line + space + w > width - 16) {
      lines++;
      line = w;
    } else {
      line += (line > 0 ? space : 0) + w;
    }
  }
  return { width, height: Math.max(40, lines * 15 + 22) };
}

/**
 * The lines of a transition label: the signal, then "/ target:command" if there is a command;
 * a long "/ target:command" is broken after the colon.
 */
function edgeLabelLines(signal, to, command) {
  if (!command) return [signal];
  const effect = `/ ${to}:${command}`;
  if (effect.length <= MAX_LABEL_LINE) return [signal, effect];
  return [signal, `/ ${to}:`, command];
}

/**
 * The estimated width of a text in draw.io's default font (Helvetica), in px.
 * Rather too wide than too narrow: a label wider than estimated may touch a line.
 */
function textWidth(text, fontSize) {
  let em = 0;
  for (const ch of String(text)) {
    if (/[MWmw@%]/.test(ch)) em += 0.9;
    else if (/[A-Z]/.test(ch)) em += 0.72;
    else if (/[0-9_?#$&+=<>~^"]/.test(ch)) em += 0.6;
    else if (/[ijlIft.,:;'|!()\[\]\/\\ -]/.test(ch)) em += 0.32;
    else if (/[a-z]/.test(ch)) em += 0.56;
    else em += 0.75;
  }
  return em * fontSize;
}

/**
 * The routes of the self-loops of a state, in ELK's form ({ sections, labels }): one band per
 * loop, stacked from top to bottom in the area on the right of the state; no loop encloses another.
 * A loop leaves the right side of the state, goes out SELF_LOOP_REACH and comes back; its label
 * is on its right. On a state lower than the area the loops fan out from the state's right side.
 */
function routeSelfLoops(box, area, labelSizes) {
  const right = box.x + box.width;
  const middle = box.y + box.height / 2;
  const count = area.loops.length;
  let top = middle - area.height / 2;
  return area.loops.map(({ index, height }, i) => {
    const bandTop = top;
    const bandBottom = top + height;
    top = bandBottom + SELF_LOOP_GAP;
    // Attach points on the right side: within the band if the state is high enough, else spread evenly
    const clampY = (y) => Math.min(box.y + box.height, Math.max(box.y, y));
    const outY = box.height >= area.height ? clampY(bandTop + 3) : box.y + (box.height * (2 * i + 1)) / (2 * count + 1);
    const inY = box.height >= area.height ? clampY(bandBottom - 3) : box.y + (box.height * (2 * i + 2)) / (2 * count + 1);
    const near = right + SELF_LOOP_REACH / 3;
    const far = right + SELF_LOOP_REACH;
    const label = labelSizes[index];
    return {
      sections: [{
        startPoint: { x: right, y: outY },
        bendPoints: [{ x: near, y: bandTop + 3 }, { x: far, y: bandTop + 3 }, { x: far, y: bandBottom - 3 }, { x: near, y: bandBottom - 3 }],
        endPoint: { x: right, y: inY }
      }],
      labels: [{ x: far + SELF_LOOP_GAP, y: (bandTop + bandBottom) / 2 - label.height / 2, width: label.width, height: label.height }]
    };
  });
}

/** True for a state drawn as an ellipse (initial, exit and history states). */
function isEllipse(cell) {
  return Boolean(cell && cell.style.startsWith('ellipse;'));
}

/**
 * The end of a route on the drawn shape. ELK's end point lies on the bounding box; on an
 * ellipse it is moved vertically (top or bottom side) or horizontally (left or right side)
 * onto the ellipse, so that the last segment keeps its direction.
 */
function onShape(point, box, ellipse) {
  if (!ellipse) return point;
  const a = box.width / 2;
  const b = box.height / 2;
  const cx = box.x + a;
  const cy = box.y + b;
  const near = (u, v) => Math.abs(u - v) < 0.5;
  if (near(point.y, box.y) || near(point.y, box.y + box.height)) {
    const dx = Math.min(1, Math.abs(point.x - cx) / a);
    const dy = b * Math.sqrt(1 - dx * dx);
    return { x: point.x, y: point.y < cy ? cy - dy : cy + dy };
  }
  const dy = Math.min(1, Math.abs(point.y - cy) / b);
  const dx = a * Math.sqrt(1 - dy * dy);
  return { x: point.x < cx ? cx - dx : cx + dx, y: point.y };
}

/** A position on a box border as a fraction of its size (draw.io's exitX/entryX…), clamped to 0…1. */
function ratio(offset, size) {
  if (!size) return 0.5;
  return Math.round(Math.min(1, Math.max(0, offset / size)) * 10000) / 10000;
}

/** The point in the middle of a polyline (by length): where draw.io anchors an edge label. */
function pointAtHalfLength(route) {
  const lengths = [];
  let total = 0;
  for (let i = 1; i < route.length; i++) {
    const l = Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y);
    lengths.push(l);
    total += l;
  }
  let rest = total / 2;
  for (let i = 1; i < route.length; i++) {
    const l = lengths[i - 1];
    if (rest <= l && l > 0) {
      const t = rest / l;
      return {
        x: route[i - 1].x + (route[i].x - route[i - 1].x) * t,
        y: route[i - 1].y + (route[i].y - route[i - 1].y) * t
      };
    }
    rest -= l;
  }
  return route[route.length - 1];
}

function buildDrawioXml(cellsMap, edgeList) {
  let xml = `<?xml version="1.0" encoding="UTF-8"?>
<mxfile host="Electron">
  <diagram id="sfsm-diagram" name="Page-1">
    <mxGraphModel dx="800" dy="600" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827" math="0" shadow="0">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
`;
  
  // Every attribute is XML-escaped: ids and styles contain state names (e.g. "<<<2").
  // Labels are HTML-escaped first, because the cells use html=1 and draw.io renders the label as HTML.
  for (const [cellId, cell] of cellsMap) {
    xml += `        <mxCell id="${escapeXml(cell.id)}" value="${escapeXml(escapeHtml(cell.value))}" style="${escapeXml(cell.style)}" vertex="1" parent="${escapeXml(cell.parent)}">
          <mxGeometry x="${cell.x}" y="${cell.y}" width="${cell.width}" height="${cell.height}" as="geometry"/>
        </mxCell>
`;
  }

  for (const edge of edgeList) {
    xml += `        <mxCell id="${escapeXml(edge.id)}" value="${escapeXml(escapeHtml(edge.value))}" style="${escapeXml(edge.style)}" edge="1" parent="${escapeXml(edge.parent)}" source="${escapeXml(edge.source)}" target="${escapeXml(edge.target)}">
          ${edgeGeometry(edge)}
        </mxCell>
`;
  }
  
  xml += `      </root>
    </mxGraphModel>
  </diagram>
</mxfile>`;
  
  return xml;
}

function escapeXml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/\n/g, '&#xa;');
}

/** Escapes a label for draw.io's html=1 rendering (applied before escapeXml). */
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** The geometry of an edge: ELK's bend points and the offset of its label from the middle of the line. */
function edgeGeometry(edge) {
  const points = edge.points && edge.points.length
    ? `<Array as="points">${edge.points.map((p) => `<mxPoint x="${p.x}" y="${p.y}"/>`).join('')}</Array>`
    : '';
  const offset = edge.labelOffset ? `<mxPoint x="${edge.labelOffset.x}" y="${edge.labelOffset.y}" as="offset"/>` : '';
  if (!points && !offset) return '<mxGeometry relative="1" as="geometry"/>';
  return `<mxGeometry relative="1" as="geometry">${points}${offset}</mxGeometry>`;
}

/** True for a history target: "<<<" or "<<<n" (n transitions back). */
function isHistoryTarget(state) {
  return /^<<<\d*$/.test(state);
}

/** The label of a history target: "↶" for "<<<", "↶n" for "<<<n". */
function historyLabel(state) {
  return `↶${state.slice(3)}`;
}

main();
