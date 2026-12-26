// Labels, spoken descriptions and hints for whatever is on the wall.

import { nameOf } from '../core/names.js';
import { endsOf, isEnd } from '../core/wiring.js';

/** What a control says, which includes the state it is in. */
export function labelOf(job, state, { type, box }) {
  const name = job.boxes.find(({ id }) => id === box)?.name;
  switch (type) {
    case 'breaker': return { on: 'Breaker On', off: 'Breaker Off', tripped: 'Reset Breaker' }[state.breaker];
    case 'flip': return `${name} ${state.switches[box] ? 'Up' : 'Down'}`;
    case 'tab': return state.tabs[box] ? 'New Tab' : 'Snap Tab';
    case 'test': return 'Test';
    default: return 'Reset';
  }
}

/** A wire end or screw in words: its name, what it is on, and its reading when that is known. */
export function describe(job, { state, solution }, place, { target, known }) {
  const words = [nameOf(job, place)];
  if (isEnd(place)) words.push(state.wiring[place] ? `on ${nameOf(job, state.wiring[place])}` : 'loose');
  if (target) words.push('can connect here');
  if (known) words.push(solution.live(place) ? 'live' : 'dead');
  return words.join(', ');
}

/** One short line over the wall, or nothing. */
export function hintFor(job, state, { testing, picked, fresh, mystery }) {
  if (testing) return 'The pen lights up near a live wire';
  if (picked) return 'Take it to a blue ring';
  if (fresh && mystery) return 'Flip things, then take the tester to the wires';
  if (fresh && endsOf(job).some((end) => !state.wiring[end])) return 'Drag a copper end to a screw or another wire';
  return '';
}
