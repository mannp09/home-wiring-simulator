// Where every wire end is. A cable is already in the wall; what changes is what
// its ends touch inside each box.
//
// wire end   'c1.black@s1'   the black wire of cable c1, in box s1
// screw      's1.a'          one wire fits under it
// splice     's1#0'          two or more wire ends under one wire nut
//
// A wiring is a plain object from wire end to screw or splice. An end that is
// not in it hangs loose.

import { PARTS } from './parts.js';

const SPLICES = 3; // wire nuts a box has room for

export const boxOf = (place) => place.match(/^(?:.*@)?([^.#@]+)/)[1];
export const isEnd = (place) => place.includes('@');
export const isSplice = (place) => place.includes('#');

/** Every insulated wire in a job, with its two ends. */
export function wiresOf(job) {
  const runs = job.cables.flatMap(({ id, from, to, wires, taped }) => wires.map((color) => ({
    id: `${id}.${color}`,
    color,
    cable: id,
    taped: taped === color,
    ends: [`${id}.${color}@${from}`, `${id}.${color}@${to}`],
  })));
  const pigtails = (job.pigtails ?? []).map(({ id, box, color }) => ({
    id, color, cable: null, taped: false, ends: [`${id}.1@${box}`, `${id}.2@${box}`],
  }));
  return [...runs, ...pigtails];
}

/** Wire ends the user can move. The panel is made up already. */
export const endsOf = (job) => wiresOf(job).flatMap((wire) => wire.ends).filter((end) => boxOf(end) !== 'panel');

export function screwsOf(job, boxId) {
  const box = job.boxes.find(({ id }) => id === boxId);
  return PARTS[box.part].screws.map((screw) => `${boxId}.${screw.id}`);
}

/** The black feeds the breaker and the white lands on the neutral bar. */
export const panelWiring = (job) => {
  const { id } = job.cables.find(({ from }) => from === 'panel');
  return { [`${id}.black@panel`]: 'panel.breaker', [`${id}.white@panel`]: 'panel.neutral' };
};

/** Reads ['c1.black > a', 'c1.white + c2.white'] for each box. */
export function readPlan(job, plan) {
  const wiring = {};
  for (const [box, lines] of Object.entries(plan)) {
    let splice = 0;
    for (const line of lines) {
      if (line.includes('>')) {
        const [wire, screw] = line.split('>').map((part) => part.trim());
        wiring[`${wire}@${box}`] = `${box}.${screw}`;
      } else {
        for (const wire of line.split('+')) wiring[`${wire.trim()}@${box}`] = `${box}#${splice}`;
        splice += 1;
      }
    }
  }
  return wiring;
}

const endsAt = (wiring, place) => Object.keys(wiring).filter((end) => wiring[end] === place);

/** Where a wire end can go: every screw, splice and loose end in its own box. */
export function targetsFor(job, wiring, from) {
  const box = boxOf(from);
  const loose = endsOf(job).filter((end) => boxOf(end) === box && end !== from);
  if (!isEnd(from)) return loose;
  const splices = new Set(loose.map((end) => wiring[end]).filter((place) => place && isSplice(place)));
  return [
    ...screwsOf(job, box),
    ...splices,
    ...loose.filter((end) => !wiring[end]),
  ].filter((place) => place !== wiring[from]);
}

/** Moves a wire end. Returns the same wiring when the move makes no sense. */
export function join(job, wiring, from, to) {
  if (!targetsFor(job, wiring, from).includes(to)) return wiring;
  if (!isEnd(from)) return join(job, wiring, to, from);
  const next = release(wiring, from);
  if (!isEnd(to)) {
    // A screw holds one wire, so the old one comes off.
    if (!isSplice(to)) for (const end of endsAt(next, to)) delete next[end];
    next[from] = to;
    return next;
  }
  const box = boxOf(from);
  const free = Array.from({ length: SPLICES }, (_, i) => `${box}#${i}`).find((place) => endsAt(next, place).length === 0);
  if (!free) return wiring;
  next[from] = free;
  next[to] = free;
  return next;
}

/** Takes a wire end off whatever it is on. A splice of one is not a splice. */
export function release(wiring, end) {
  const next = { ...wiring };
  const place = next[end];
  delete next[end];
  if (place && isSplice(place)) {
    const left = endsAt(next, place);
    if (left.length === 1) delete next[left[0]];
  }
  return next;
}

// One character per wire end, in job order: '-' loose, a digit for a screw, a letter for a splice.
export function packWiring(job, wiring) {
  return endsOf(job).map((end) => {
    const place = wiring[end];
    if (!place) return '-';
    if (isSplice(place)) return 'abc'[Number(place.split('#')[1])];
    return String(screwsOf(job, boxOf(end)).indexOf(place));
  }).join('');
}

/** Reads a packed wiring. Returns null for anything that could not have been packed. */
export function unpackWiring(job, text) {
  const ends = endsOf(job);
  if (typeof text !== 'string' || text.length !== ends.length) return null;
  const wiring = {};
  for (const [i, end] of ends.entries()) {
    const mark = text[i];
    if (mark === '-') continue;
    const box = boxOf(end);
    const place = 'abc'.includes(mark) ? `${box}#${'abc'.indexOf(mark)}` : /\d/.test(mark) && screwsOf(job, box)[Number(mark)];
    if (!place || (!isSplice(place) && endsAt(wiring, place).length)) return null;
    wiring[end] = place;
  }
  const lonely = Object.values(wiring).some((place) => isSplice(place) && endsAt(wiring, place).length < 2);
  return lonely ? null : wiring;
}
