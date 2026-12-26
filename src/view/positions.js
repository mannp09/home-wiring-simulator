// The results table: what the current wiring does in every switch position, or
// for a GFCI, at a range of leaks. A row can be tried on the wall.

import { isDark, isLit, LIVE_VOLTS } from '../core/circuit.js';
import { GFCI_MUST_HOLD, GFCI_MUST_TRIP, slowestTrip } from '../core/protection.js';
import { survey } from '../core/session.js';
import { $, make } from './dom.js';

const LEAKS = [1, 3, 6, 10, 20, 30];
const mark = (text, className = '') => make('span', { className: `mark ${className}` }, text);

export class Positions {
  constructor(onTry) {
    this.onTry = onTry;
  }

  /** @param hidden true while a fault is unsolved: show only what a person could see */
  draw(job, state, rows, hidden) {
    const ids = Object.keys(state.switches);
    const [title, text] = ids.length
      ? ['Every Switch Position', 'Solved from the wiring above, as it is right now.']
      : ['Every Size Of Leak', 'What gets away at the next outlet, and which device notices.'];
    $('positions-title').textContent = title;
    $('positions-text').textContent = text;
    const { head, body } = ids.length ? this.switchTable(job, state, rows, ids, hidden) : this.leakTable(job, state);
    $('table').replaceChildren(
      make('thead', {}, make('tr', {}, ...head.map((name) => make('th', { scope: 'col' }, name)))),
      make('tbody', {}, ...body),
    );
  }

  row(cells, now, onTry, label) {
    const last = now ? 'Now' : make('button', { type: 'button', className: 'try', onclick: onTry }, 'Try It');
    if (!now) last.setAttribute('aria-label', `Try it: ${label}`);
    return make('tr', { className: now ? 'now' : '' }, ...[...cells, last].map((cell) => make('td', {}, cell)));
  }

  switchTable(job, state, rows, ids, hidden) {
    const lamp = job.loads.find(({ id }) => id === 'lamp');
    const names = ids.map((id) => job.boxes.find((box) => box.id === id).name);
    const body = rows.map(({ switches, solution, tripped }) => {
      const load = solution.loads.lamp;
      const live = load.hot > LIVE_VOLTS || load.neutral > LIVE_VOLTS;
      const socket = hidden ? 'Test It' : !live ? 'Dead' : isLit(load) ? 'Live' : mark('Still Live', 'live');
      const light = isLit(load) ? mark('On', 'lit') : mark(isDark(load) ? 'Off' : 'Dim');
      const now = ids.every((id) => switches[id] === state.switches[id]);
      const words = ids.map((id) => (switches[id] ? 'Up' : 'Down'));
      return this.row([...words, light, socket, tripped ? mark('Trips', 'live') : 'Holds'], now, () => this.onTry({ switches }), names.map((name, i) => `${name} ${words[i]}`).join(', '));
    });
    return { head: [...names, lamp.name[0].toUpperCase() + lamp.name.slice(1), 'Its Socket', 'Breaker', ''], body };
  }

  leakTable(job, state) {
    const body = LEAKS.map((milliamps) => {
      const [row] = survey(job, state, milliamps);
      const gfci = Object.values(row.state.gfci)[0];
      const verdict = gfci.why === 'leak' ? mark('Trips', 'lit') : gfci.closed ? 'Holds' : 'Not Set';
      const amps = milliamps / 1000;
      const rule = amps < GFCI_MUST_HOLD ? 'Must Hold' : amps >= GFCI_MUST_TRIP ? `Must Trip Within ${slowestTrip(milliamps).toFixed(1)} Seconds` : 'May Trip';
      return this.row([`${milliamps} mA`, verdict, row.tripped ? 'Trips' : 'Never Notices', rule], state.leak === milliamps, () => this.onTry({ milliamps }), `${milliamps} milliamps`);
    });
    return { head: ['Leak', 'GFCI', 'Breaker', 'Class A Rule', ''], body };
  }
}
