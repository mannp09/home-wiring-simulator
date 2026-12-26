// Where everything stands, in scene units. Plain arithmetic: no three.js here.
// The wall faces +z, the floor is y = 0, and each box owns one column.

import { boxOf, isSplice, wiresOf } from '../../core/wiring.js';

export const PITCH = 5.9;
export const BOX = { width: 4, height: 5.2, depth: 1.9, front: 0.95 };
export const PANEL = { width: 4.1, height: 6.8 };
export const STUD = { width: 0.95, depth: 2.3, height: 12.3 };
const LANE = 11.2; // height at which cables cross the studs
const ENTRY = 1.15; // how far off center a cable enters a box
const CABLE_Z = -0.25;
const SCREW_X = 1;
const SCREW_Z = 0.72;

/** [side, height] of each screw from the box center. A mirrored box swaps sides. */
export const SCREWS = {
  switch: { a: [1, 1], b: [1, -0.25], g: [-1, -0.8] },
  threeWay: { com: [-1, -0.05], t1: [1, 1], t2: [1, -0.25], g: [-1, -0.8] },
  fourWay: { a1: [-1, 1], a2: [-1, 0], b1: [1, 1], b2: [1, 0], g: [-1, -0.8] },
  light: { hot: [-1, 0.9], neutral: [1, 0.9], g: [-1, -0.2] },
  outlet: { hot1: [1, 1], hot2: [1, -0.1], neutral1: [-1, 1], neutral2: [-1, -0.1], g: [-1, -0.8] },
  gfci: { lineHot: [1, 1], lineNeutral: [-1, 1], loadHot: [1, -0.1], loadNeutral: [-1, -0.1], g: [-1, -0.8] },
};
const PANEL_SPOTS = { breaker: [-0.55, 0.55, 0.62], neutral: [1.02, 0.6, 0.5], g: [1.02, -1.5, 0.5] };
const NUTS = {
  light: [[-1.25, -1.45], [1.25, -1.45], [-1.25, -0.5]],
  other: [[0, -1.72], [-1.3, -1.72], [1.3, -1.72]],
};

/** Columns, left to right. A table lamp gets one of its own. */
export function columnsOf(job) {
  const ids = job.boxes.map(({ id }) => id);
  if (job.loads.some(({ kind }) => kind === 'tableLamp')) ids.push('lamp');
  return ids;
}

export function centerOf(job, boxId) {
  const columns = columnsOf(job);
  const x = (columns.indexOf(boxId) - (columns.length - 1) / 2) * PITCH;
  const part = job.boxes.find(({ id }) => id === boxId)?.part;
  return [x, { panel: 5.3, light: 7.7 }[part] ?? 4.5, 0];
}

export const wallWidth = (job) => columnsOf(job).length * PITCH + STUD.width;

const partOf = (job, boxId) => job.boxes.find(({ id }) => id === boxId);
const add = ([ax, ay, az], [bx, by, bz]) => [ax + bx, ay + by, az + bz];

/** A screw's place relative to its box center. */
export function screwSpot(job, boxId, screw) {
  const { part, mirror } = partOf(job, boxId);
  if (part === 'panel') return PANEL_SPOTS[screw];
  const [side, y] = SCREWS[part][screw];
  return [side * (mirror ? -1 : 1) * SCREW_X, y, SCREW_Z];
}

function nutSpot(job, place) {
  const boxId = boxOf(place);
  const [x, y] = (NUTS[partOf(job, boxId).part] ?? NUTS.other)[Number(place.split('#')[1])];
  return [x, y, 0.85];
}

/** World position of a screw or splice. */
export function spotOf(job, place) {
  const boxId = boxOf(place);
  return add(centerOf(job, boxId), isSplice(place) ? nutSpot(job, place) : screwSpot(job, boxId, place.split('.')[1]));
}

// ------------------------------------------------------------------ cables

const RADIUS = 0.75;
const ARC = 6;

/** The path of a cable between two boxes, moved sideways by `offset` in its own plane. */
export function cablePath(job, cable, offset) {
  const top = (boxId, side) => {
    const [x, y] = centerOf(job, boxId);
    const height = partOf(job, boxId).part === 'panel' ? PANEL.height : BOX.height;
    return [x + side * ENTRY, y + height / 2 - 0.12];
  };
  const [ax, ay] = top(cable.from, 1);
  const [bx, by] = top(cable.to, -1);
  const points = [[ax - offset, ay], [ax - offset, (ay + LANE - RADIUS) / 2]];
  // Two quarter turns: up into the lane, then down out of it.
  for (let i = 0; i <= ARC; i++) {
    const angle = Math.PI - (i / ARC) * (Math.PI / 2);
    points.push([ax + RADIUS + Math.cos(angle) * (RADIUS + offset), LANE - RADIUS + Math.sin(angle) * (RADIUS + offset)]);
  }
  points.push([(ax + bx) / 2, LANE + offset]);
  for (let i = 0; i <= ARC; i++) {
    const angle = Math.PI / 2 - (i / ARC) * (Math.PI / 2);
    points.push([bx - RADIUS + Math.cos(angle) * (RADIUS + offset), LANE - RADIUS + Math.sin(angle) * (RADIUS + offset)]);
  }
  points.push([bx + offset, (by + LANE - RADIUS) / 2], [bx + offset, by]);
  return points.map(([x, y]) => [x, y, CABLE_Z]);
}

/** Black sits nearest the device at both ends of a cable, white farthest. */
export function laneOffsets(cable) {
  const order = [...cable.wires.filter((color) => color !== 'white'), 'bare', 'white'];
  return Object.fromEntries(order.map((color, i) => [color, ((order.length - 1) / 2 - i) * 0.21]));
}

// -------------------------------------------------------------- wire tails

/** Every tail has this many points, so one shape can glide into another. */
export const TAIL_POINTS = 7;

/** Facts about a wire end that do not depend on where it is attached. */
export function tailOf(job, end) {
  const boxId = boxOf(end);
  const wire = wiresOf(job).find(({ ends }) => ends.includes(end));
  if (!wire.cable) return { boxId, side: 1, rank: end === wire.ends[0] ? 0 : 1, pigtail: true, color: wire.color };
  const cable = job.cables.find(({ id }) => id === wire.cable);
  return { boxId, side: cable.from === boxId ? 1 : -1, rank: cable.wires.indexOf(wire.color), color: wire.color, offset: laneOffsets(cable)[wire.color] };
}

/** Where a loose end hangs, out in front of the box. */
export function looseSpot(job, end) {
  const { boxId, side, rank, pigtail } = tailOf(job, end);
  const spot = pigtail ? [0.75, -1.45 - rank * 0.2, 1.5] : [side * (1.34 + rank * 0.2), 0.5 - rank * 0.5, 1.6 - rank * 0.14];
  return add(centerOf(job, boxId), spot);
}

/**
 * Points from the cable entry to the tip of a wire end, in world space.
 * `free` is a world position when the end is loose or in the user's hand.
 */
export function tailPath(job, end, place, free, seat = 0) {
  const tail = tailOf(job, end);
  const center = centerOf(job, tail.boxId);
  const local = tail.boxId === 'panel' ? panelTail(tail, job, place)
    : tail.pigtail ? pigtailTail(job, tail, place, free, center, seat)
      : place ? seatedTail(job, tail, place, seat) : looseTail(tail, free.map((v, i) => v - center[i]));
  return local.map((point) => add(center, point));
}

const entryOf = ({ side, offset }) => [side * ENTRY - side * offset, BOX.height / 2 - 0.12, CABLE_Z];

function panelTail({ color, offset }, job, place) {
  const [x, y, z] = screwSpot(job, 'panel', place.split('.')[1]);
  const top = [ENTRY - offset, PANEL.height / 2 - 0.12, CABLE_Z];
  if (color === 'white') return [top, [top[0] + 0.1, 2.6, 0], [1.6, 2, 0.3], [1.72, 1.4, 0.5], [1.62, 0.85, 0.56], [1.4, 0.64, 0.54], [x, y, z]];
  return [top, [0.85, 2.5, 0], [0.45, 1.9, 0.35], [0.3, 1.35, 0.6], [0.2, 0.85, 0.66], [-0.1, 0.6, 0.66], [x, y, z]];
}

function looseTail(tail, tip) {
  const [ex, ey, ez] = entryOf(tail);
  const reach = (t, lift, forward) => [ex + (tip[0] - ex) * t, ey + (tip[1] - ey) * t + lift, ez + (tip[2] - ez) * forward];
  return [[ex, ey, ez], reach(0.16, 0, 0.12), reach(0.32, 0.05, 0.36), reach(0.5, 0.1, 0.66), reach(0.68, 0.12, 0.88), reach(0.85, 0.08, 0.98), tip];
}

function seatedTail(job, tail, place, seat) {
  const { side, rank } = tail;
  const [ex, ey, ez] = entryOf(tail);
  const start = [ex, ey, ez];
  if (isSplice(place)) {
    const [x, y, z] = nutSpot(job, place);
    const spread = (seat - 1) * 0.13;
    const wall = side * (1.62 - rank * 0.08);
    // Straight down for a nut on this wire's own side, otherwise along the outer wall.
    if (Math.sign(x) === side) {
      return [start, [wall, 1.75, -0.2], [wall, 0.9, 0.05], [wall, 0.1, 0.35], [x + side * 0.2, y + 0.95, 0.65], [x + spread, y + 0.5, z], [x + spread * 0.5, y + 0.12, z]];
    }
    if (partOf(job, tail.boxId).part === 'light') {
      // The lampholder fills the middle of its box, so cross in front of it.
      return [start, [wall, 1.75, -0.1], [wall, 0.5, 0.1], [wall, -0.45, 0.45], [side * 0.7, -1.02, 0.95], [x + side * 0.42, y + 0.72, 1], [x + spread * 0.5, y + 0.12, z]];
    }
    return [start, [wall, 1.75, -0.35], [wall, 0.6, -0.4], [wall, -0.55, -0.2], [side * 1.05 + x * 0.4, y + 0.62, 0.35], [x + spread + side * 0.16, y + 0.56, z - 0.12], [x + spread * 0.5, y + 0.12, z]];
  }
  const [x, y, z] = screwSpot(job, tail.boxId, place.split('.')[1]);
  const out = Math.sign(x);
  if (out === side) {
    const drop = Math.max(y + 0.55, (ey + y) / 2 - 0.2);
    return [start, [x + out * 0.52, 2, 0], [x + out * 0.66, drop + 0.25, 0.3], [x + out * 0.68, y + 0.4, 0.55], [x + out * 0.6, y + 0.12, 0.7], [x + out * 0.34, y - 0.02, 0.76], [x, y, z]];
  }
  const back = -0.45 - rank * 0.18;
  // Behind the device: over the top for the upper screws, under the bottom for the rest.
  if (y > 0.5) {
    const over = 2.2 - rank * 0.17;
    return [start, [side * 0.7, over, back], [out * 0.5, over, back], [out * 1.45, over - 0.35, -0.05], [out * 1.68, y + 0.3, 0.5], [out * 1.4, y, 0.72], [x, y, z]];
  }
  return [start, [side * 0.85, 1.3, back - 0.1], [side * 0.6, -0.2, back - 0.15], [out * 0.7, -1.05, back], [out * 1.6, -0.95, 0.15], [out * 1.55, y - 0.18, 0.62], [x, y, z]];
}

// A jumper starts in the middle of the box, where its two halves meet.
function pigtailTail(job, tail, place, free, center, seat) {
  const middle = [1.35, -0.95, 0.35];
  let tip = free?.map((v, i) => v - center[i]);
  let near;
  if (place && isSplice(place)) {
    const [x, y, z] = nutSpot(job, place);
    const spread = (seat - 1) * 0.13;
    tip = [x + spread * 0.5, y + 0.12, z];
    near = [x + spread + 0.12, y + 0.55, z - 0.05];
  } else if (place) {
    tip = screwSpot(job, tail.boxId, place.split('.')[1]);
    near = [tip[0] + Math.sign(tip[0]) * 0.5, tip[1] - 0.05, tip[2] + 0.02];
  } else {
    near = [tip[0] + 0.1, tip[1] + 0.25, tip[2] - 0.1];
  }
  const mix = (t) => middle.map((v, i) => v + (near[i] - v) * t);
  return [middle, mix(0.2), mix(0.4), mix(0.6), mix(0.8), near, tip];
}

/** The bare wire's way from its cable to the ground nut at the back of a box. */
export function bareTail(job, cable, boxId) {
  const side = cable.from === boxId ? 1 : -1;
  const center = centerOf(job, boxId);
  const offset = laneOffsets(cable).bare;
  if (boxId === 'panel') {
    const [x, y, z] = PANEL_SPOTS.g;
    return [[ENTRY - offset, PANEL.height / 2 - 0.12, CABLE_Z], [1.3, 2.4, -0.3], [1.85, 1.6, -0.25], [1.88, 0, -0.1], [1.8, -1.1, 0.3], [1.5, -1.46, 0.52], [x, y, z]].map((p) => add(center, p));
  }
  const [x, y, z] = groundNut(job, boxId);
  const [ex, ey, ez] = entryOf({ side, offset });
  return [[ex, ey, ez], [ex, 1.8, -0.7], [side * 0.9, 1, -0.75], [side * 0.7, 0.1, -0.72], [x + side * 0.12, y + 1.1, z - 0.02], [x + side * 0.08, y + 0.5, z], [x, y + 0.1, z]].map((p) => add(center, p));
}

export const groundNut = (job, boxId) => [partOf(job, boxId).mirror ? 0.55 : -0.55, -1.75, -0.5];
