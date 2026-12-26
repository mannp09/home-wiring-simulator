// Goals are data: { text, rule, ... }. Each rule is a question for the solver, so
// any wiring that behaves correctly passes, whichever screws it uses.

import { isDark, isLit, LIVE_VOLTS } from './circuit.js';
import { survey } from './session.js';

const TINY_AMPS = 0.001;

const RULES = {
  // Flipping any one of the switches always changes the light.
  controls: ({ rows }, { load, by }) => rows.every((row) => {
    const now = row.solution.loads[load];
    if (row.tripped || !(isLit(now) || isDark(now))) return false;
    return by.every((id) => {
      const flipped = rows.find(({ switches }) => Object.keys(switches).every((key) => (switches[key] === row.switches[key]) !== (key === id)));
      return isLit(flipped.solution.loads[load]) !== isLit(now);
    });
  }),

  // On in every switch position.
  always: ({ rows }, { loads }) => rows.every(({ solution, tripped }) => !tripped && loads.every((id) => isLit(solution.loads[id]))),

  // The silver side never goes live, and with the load off neither does the brass side.
  safe: ({ rows }, { loads }) => loads.every((id) => rows.some(({ solution }) => isLit(solution.loads[id]))
    && rows.every(({ solution }) => {
      const { hot, neutral } = solution.loads[id];
      return neutral < LIVE_VOLTS && (isLit(solution.loads[id]) || hot < LIVE_VOLTS);
    })),

  // Something works, nothing trips, and the bare wire never carries current.
  quietGround: ({ rows }, { load }) => rows.some(({ solution }) => isLit(solution.loads[load]))
    && rows.every(({ solution, tripped }) => !tripped && solution.groundAmps < TINY_AMPS),

  // This wire has power whatever the switches are doing.
  feeds: ({ rows }, { wire }) => rows.every(({ solution }) => solution.live(wire)),

  // A leak at the job's leak point opens the GFCI.
  protects: ({ job, state }, { gfci, milliamps }) => survey(job, state, milliamps)
    .every((row) => row.state.gfci[gfci].why === 'leak' && row.state.breaker === 'on'),

  // The user has caused this trip.
  seen: ({ state }, { trip }) => state.done.includes(trip),
};

/** @returns {{text: string, met: boolean}[]} */
export function checkGoals(job, state, rows = survey(job, state)) {
  return job.goals.map(({ text, rule, ...options }) => ({ text, met: RULES[rule]({ job, state, rows }, options) }));
}
