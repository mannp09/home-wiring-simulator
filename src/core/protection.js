// The two devices that open a circuit on their own.
//
// A breaker protects the wire: it opens on too much current. A GFCI protects a
// person: it opens when a few thousandths of an amp go out and do not come back.

import { solveCircuit, SUPPLY_VOLTS } from './circuit.js';

export const BREAKER_AMPS = 15;
// Class A devices must not trip below 4 mA and must trip at 6 mA. This one sits in the middle.
export const GFCI_AMPS = 0.005;
export const GFCI_MUST_HOLD = 0.004;
export const GFCI_MUST_TRIP = 0.006;

/** Longest trip time a Class A GFCI is allowed, in seconds: (20 / mA) ^ 1.43, from 6 to 264 mA. */
export const slowestTrip = (milliamps) => (20 / Math.min(Math.max(milliamps, 6), 264)) ** 1.43;

const gfcisOf = (job) => job.boxes.filter(({ part }) => part === 'gfci').map(({ id }) => id);

/** True when the LINE screws have power to close the device with. */
const lineIsFed = (solution, id) => Math.abs(solution.volts(`${id}.lineHot`) - solution.volts(`${id}.lineNeutral`)) > SUPPLY_VOLTS * 0.8;

const open = (state, id, why, milliamps = 0) => ({
  ...state, gfci: { ...state.gfci, [id]: { closed: false, why, milliamps } },
});

/**
 * Solves the circuit, lets anything that should trip do so, and solves again.
 * Every overcurrent this wall can produce is a short circuit, hundreds of amps,
 * so the breaker opens at once. The slow heating of a mild overload is left out.
 */
export function settle(job, state, testing) {
  const trips = [];
  let solution = solveCircuit(job, state, testing);
  let surge = null;
  for (;;) {
    let next = state;
    for (const id of gfcisOf(job)) {
      if (!state.gfci[id].closed) continue;
      // To the nearest tenth of a milliamp, since wire resistance shaves a little off.
      const missing = Math.round(solution.missingAmps(id) * 1e4) / 1e4;
      if (missing >= GFCI_AMPS) {
        const why = testing === id ? 'test' : state.leak > 0 ? 'leak' : 'imbalance';
        next = open(next, id, why, missing * 1000);
        trips.push({ device: 'gfci', id, why });
      } else if (feedsLoadOnly(job, state, id)) {
        next = open(next, id, 'backwards');
        trips.push({ device: 'gfci', id, why: 'backwards' });
      }
    }
    if (solution.breakerAmps > BREAKER_AMPS) {
      const path = solution.groundAmps > BREAKER_AMPS ? 'ground' : 'neutral';
      next = { ...next, breaker: 'tripped', trip: { amps: solution.breakerAmps, path } };
      trips.push({ device: 'breaker' });
    }
    if (next === state) return { state, solution, trips, surge };
    surge ??= solution;
    state = next;
    solution = solveCircuit(job, state);
    testing = undefined;
  }
}

// With the device open, is there power at LOAD and none at LINE?
function feedsLoadOnly(job, state, id) {
  const solution = solveCircuit(job, open(state, id));
  const load = Math.abs(solution.volts(`${id}.loadHot`) - solution.volts(`${id}.loadNeutral`));
  return load > SUPPLY_VOLTS * 0.8 && !lineIsFed(solution, id);
}

/** The reset button. It latches only when LINE has power. */
export function resetGfci(job, state, id) {
  const solution = solveCircuit(job, state);
  if (state.gfci[id].closed) return settle(job, state);
  if (!lineIsFed(solution, id)) {
    const backwards = feedsLoadOnly(job, state, id);
    return settle(job, open(state, id, backwards ? 'backwards' : 'noPower'));
  }
  return settle(job, { ...state, gfci: { ...state.gfci, [id]: { closed: true } } });
}
