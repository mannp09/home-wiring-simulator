// The same circuit as a flat drawing: same boxes, same sides, same joints.
// Live wires are outlined in amber and dots run where current runs.

import { isLit } from '../core/circuit.js';
import { boxOf, isSplice, panelWiring, wiresOf } from '../core/wiring.js';
import { PARTS } from '../core/parts.js';
import { SCREWS, tailOf } from './scene/layout.js';
import { svg } from './dom.js';

const WIDTH = 344;
const HEIGHT = 238;
const LANES = { black: 14, red: 30, white: 46 };
const BOX = { top: 70, bottom: 230 };
const MIDDLE = 146;
const ROW = 30; // pixels per scene unit of height
const LETTER = { black: 'B', red: 'R', white: 'W' };
const CORE = { black: '#000', red: '#e5383b', white: '#f5f5f7' };
const METAL = { brass: '#e2b04a', silver: '#d5d8dd', dark: '#6b4a3a', green: '#30a14e', steel: '#a9adb3' };

export class Schematic {
  constructor(host) {
    this.root = svg('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, role: 'img', 'aria-label': 'Wiring diagram of the current circuit' });
    host.append(this.root);
  }

  /** @param options live, flow, and `tested`: readings to pin on the drawing, place to live or not */
  draw(job, state, solution, { live, flow, tested = {} }) {
    this.job = job;
    this.pitch = WIDTH / job.boxes.length;
    this.half = Math.min(38, this.pitch / 2 - 7);
    this.wiring = { ...panelWiring(job), ...state.wiring };
    const wires = wiresOf(job).map((wire) => this.wire(wire, live && solution.live(wire.ends[0]), flow ? solution.amps[wire.id] : 0));
    const letters = job.cables.flatMap((cable) => cable.wires.map((color) => this.letter(cable, color)));
    this.root.replaceChildren(
      ...job.boxes.map((box) => this.box(box, state, solution)),
      ...wires, ...letters,
      ...job.boxes.map((box) => this.points(box)),
      ...Object.entries(tested).map(([place, isLive]) => this.reading(place, isLive)),
    );
  }

  centerX(boxId) {
    return (this.job.boxes.findIndex(({ id }) => id === boxId) + 0.5) * this.pitch;
  }

  /** The drawn position of a screw or splice. */
  spot(place) {
    const boxId = boxOf(place);
    const x = this.centerX(boxId);
    if (isSplice(place)) return [x + [0, -1, 1][Number(place.split('#')[1])] * this.half * 0.42, BOX.bottom - 16];
    const id = place.split('.')[1];
    const { part, mirror } = this.job.boxes.find((box) => box.id === boxId);
    if (part === 'panel') return { breaker: [x - this.half * 0.3, 112], neutral: [x + this.half * 0.45, 152], g: [x + this.half * 0.45, 194] }[id];
    const [side, height] = SCREWS[part][id];
    return [x + side * (mirror ? -1 : 1) * this.half * 0.5, MIDDLE - height * ROW];
  }

  // From the lane down to wherever this end is attached.
  tail(end) {
    const place = this.wiring[end];
    const { boxId, side, rank, pigtail, color } = tailOf(this.job, end);
    const center = this.centerX(boxId);
    if (pigtail) {
      const start = [center + this.half - 3, BOX.bottom - 34];
      if (!place) return [start, [start[0] - 8 - rank * 8, start[1] + 8]];
      const [x, y] = this.spot(place);
      return [start, [start[0], y], [x, y]];
    }
    if (boxId === 'panel') {
      const [x, y] = this.spot(place);
      return color === 'white' ? [[x + 8, LANES[color]], [x + 8, y], [x, y]] : [[x, LANES[color]], [x, y]];
    }
    const lane = color === 'white' ? this.half - 3 : this.half * 0.5 - (color === 'red' ? -3.5 : 1.5);
    const top = [center + side * lane, LANES[color]];
    if (!place) return [top, [top[0], BOX.top + 14 + rank * 9]];
    const [x, y] = this.spot(place);
    if (isSplice(place) || Math.sign(x - center) === side) return [top, [top[0], y], [x, y]];
    // Around the device: over it for upper screws, under it for the rest.
    const across = y < MIDDLE - 8 ? BOX.top + 11 + rank * 6 : 196 - rank * 5;
    const far = center - side * (this.half - 3 - rank * 3);
    return [top, [top[0], across], [far, across], [far, y], [x, y]];
  }

  wire({ id, ends, color, taped, cable }, isLive, amps) {
    const [first, second] = ends.map((end) => this.tail(end));
    const path = `M${[...first.reverse(), ...(cable ? second : second.slice(1))].map((point) => point.map((v) => v.toFixed(1)).join(' ')).join('L')}`;
    const line = (className, extra = {}) => svg('path', { d: path, class: className, ...extra });
    const group = svg('g', { class: 'wire', 'data-wire': id });
    if (isLive) group.append(line('w-live'));
    group.append(line('w-edge', { stroke: color === 'black' ? '#98989f' : '#161617' }), line('w-core', { stroke: CORE[color] }));
    if (taped) group.append(line('w-tape'));
    if (Math.abs(amps) > 0.0008) group.append(line(`w-flow ${amps > 0 ? 'out' : 'back'}`));
    for (const [i, end] of ends.entries()) {
      if (this.wiring[end]) continue;
      const [x, y] = [first[0], second.at(-1)][i];
      group.append(svg('circle', { cx: x, cy: y, r: 3, class: 'w-loose' }));
    }
    return group;
  }

  letter(cable, color) {
    const x = (this.centerX(cable.from) + this.centerX(cable.to)) / 2;
    const [w, y] = [cable.taped === color ? 21 : 12, LANES[color]];
    const text = svg('text', { x, y: y + 3.1, class: 'w-letter' }, cable.taped === color ? 'W tape' : LETTER[color]);
    return svg('g', {}, svg('rect', { x: x - w / 2 - (cable.taped === color ? 5 : 0), y: y - 6, width: w + (cable.taped === color ? 10 : 0), height: 12, rx: 6, class: 'w-chip' }), text);
  }

  box({ id, part }, state, solution) {
    const x = this.centerX(id);
    const half = this.half + 3;
    const group = svg('g', {}, svg('rect', { x: x - half, y: BOX.top, width: half * 2, height: BOX.bottom - BOX.top, rx: 9, class: part === 'panel' ? 's-panel' : 's-box' }));
    const at = (name) => this.spot(`${id}.${name}`);
    const line = ([x1, y1], [x2, y2], className = 's-metal') => svg('line', { x1, y1, x2, y2, class: className });
    if (part === 'panel') {
      const [bx, by] = at('breaker');
      const on = state.breaker === 'on';
      group.append(
        line([bx, by + 34], [on ? bx : bx - 13, by + 5], on ? 's-metal' : 's-metal s-open'),
        line([bx, by + 34], [bx, by + 84]),
        svg('text', { x: bx - 11, y: by + 52, class: 's-note' }, '15'),
        line(at('neutral'), at('g')),
      );
    }
    if (PARTS[part].throws) {
      const contacts = PARTS[part].links({ up: state.switches[id] });
      if (part === 'switch' && !contacts.length) {
        const [ax, ay] = at('b');
        group.append(line([ax, ay], [ax - this.half * 0.5, ay - 28], 's-metal s-open'));
      }
      for (const [, from, to] of contacts) group.append(line(at(from), at(to)));
    }
    if (PARTS[part].tab) {
      group.append(line(at('neutral1'), at('neutral2'), 's-tab'));
      if (!state.tabs[id]) group.append(line(at('hot1'), at('hot2'), 's-tab'));
    }
    if (part === 'gfci') {
      const [, y] = at('lineHot');
      const [, below] = at('loadHot');
      group.append(svg('text', { x, y: y + 3, class: 's-note' }, 'LINE'), svg('text', { x, y: below + 3, class: 's-note' }, 'LOAD'));
      if (state.gfci[id].closed) group.append(line(at('lineHot'), at('loadHot'), 's-tab'), line(at('lineNeutral'), at('loadNeutral'), 's-tab'));
    }
    for (const load of this.job.loads.filter(({ box }) => box === id)) group.append(this.lamp(load, solution.loads[load.id]));
    return group;
  }

  lamp({ box, hot, neutral }, load) {
    const face = hot === 'faceHot';
    const [hx, hy] = face ? [this.centerX(box), 0] : this.spot(`${box}.${hot}`);
    const [nx] = face ? [hx] : this.spot(`${box}.${neutral}`);
    const [x, y, r] = [(hx + nx) / 2, face ? 172 : hy, face ? 5 : 7.5];
    const group = svg('g', { class: isLit(load) ? 's-lamp on' : 's-lamp' });
    if (!face) group.append(svg('line', { x1: hx, y1: y, x2: nx, y2: y, class: 's-metal' }));
    const k = r * 0.7;
    group.append(svg('circle', { cx: x, cy: y, r }), svg('path', { d: `M${x - k} ${y - k}l${k * 2} ${k * 2}M${x + k} ${y - k}l${-k * 2} ${k * 2}` }));
    return group;
  }

  points({ id, part }) {
    const group = svg('g');
    const used = Object.values(this.wiring);
    for (const { id: screw, finish } of PARTS[part].screws) {
      // Grounds are made up in every box, so the green screw shows only when it matters.
      if (finish === 'green' && part !== 'panel' && !used.includes(`${id}.${screw}`)) continue;
      const [cx, cy] = this.spot(`${id}.${screw}`);
      group.append(svg('circle', { cx, cy, r: 3.2, fill: METAL[finish], class: 's-screw' }));
    }
    const splices = new Set(Object.values(this.wiring).filter((place) => isSplice(place) && boxOf(place) === id));
    for (const place of splices) {
      const [cx, cy] = this.spot(place);
      group.append(svg('circle', { cx, cy, r: 4.4, class: 's-nut' }));
    }
    return group;
  }

  reading(place, isLive) {
    const [x, y] = place.includes('@') ? this.tail(place).at(-1) : this.spot(place);
    return svg('circle', { cx: x, cy: y, r: 6.5, class: isLive ? 's-read live' : 's-read' });
  }
}
