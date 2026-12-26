// One sentence about what the circuit is doing and why, worked out from the
// solved voltages. `tone` is good, plain, warn or bad.

import { isDark, isLit, LIVE_VOLTS, solveCircuit } from './circuit.js';
import { boxOf, endsOf, screwsOf } from './wiring.js';

const say = (tone, text) => ({ tone, text });
const capital = (text) => text[0].toUpperCase() + text.slice(1);

export function explain(job, state, solution, rows) {
  return explainDevices(job, state, solution)
    ?? explainGround(solution)
    ?? explainLoads(job, state, solution, rows);
}

function explainDevices(job, state, solution) {
  if (state.breaker === 'off') return say('plain', 'The breaker is off, so everything past the panel is dead.');
  if (state.breaker === 'tripped') {
    const amps = Math.round(state.trip.amps / 10) * 10;
    const what = state.trip.path === 'ground' ? 'the bare ground wire' : 'the white neutral';
    return say('bad', `Short circuit. Hot reached ${what} with nothing in between, about ${amps} amps rushed through, and the breaker snapped open.`);
  }
  for (const [id, gfci] of Object.entries(state.gfci)) {
    if (gfci.closed) continue;
    const milliamps = Math.round(gfci.milliamps);
    const line = solution.live(`${id}.lineHot`) !== solution.live(`${id}.lineNeutral`);
    switch (gfci.why) {
      case 'test': return say('good', `Test sent ${milliamps} milliamps around the sensor on purpose, and the GFCI opened. Press Reset to close it.`);
      case 'leak': return say('good', `${milliamps} milliamps went out on hot and came back through ground. The GFCI saw the difference and opened. Stop the leak, then press Reset.`);
      case 'imbalance': return say('warn', 'Current went out through the sensor and came back around it, so the GFCI opened. Hot and neutral have to leave from the same pair of screws.');
      case 'backwards': return say('warn', 'Power is arriving on the LOAD screws. The GFCI will not latch until its LINE screws have power.');
      default:
    }
    if (line) return say('plain', 'Power has reached the LINE screws. A GFCI starts out open, so press Reset to close it.');
    if (gfci.why === 'noPower') return say('warn', 'Reset will not latch. There is no power across the two LINE screws yet.');
  }
  return null;
}

function explainGround(solution) {
  if (solution.groundAmps < 0.05) return null;
  return say('bad', 'Current is coming home on the bare ground wire. Things may work, but anything metal that is grounded is now part of the circuit.');
}

function explainLoads(job, state, solution, rows) {
  const { id, name } = job.loads.find((load) => load.id === 'lamp');
  const load = solution.loads[id];
  const { hot, neutral } = load;
  const switches = Object.keys(state.switches);

  if (state.leak > 0 && solution.amps.leak > 0) {
    const milliamps = Math.round(state.leak);
    const holds = Object.values(state.gfci).some(({ closed }) => closed) && solution.missingAmps(Object.keys(state.gfci)[0]) > 0.0005;
    if (holds) return say('plain', `${milliamps} milliamps are leaking to ground. That is under the GFCI's limit, so it stays closed.`);
    return say('bad', `${milliamps} milliamps are leaking to ground and nothing has noticed. This outlet is wired ahead of the sensor.`);
  }

  if (isLit(load)) {
    if (load.neutral > load.hot) return say('warn', `The ${name} works, but hot and neutral are swapped. Its silver side is the live one.`);
    if (rows.some((row) => isDark(row.solution.loads[id]) && row.solution.loads[id].neutral > LIVE_VOLTS)) {
      return say('warn', `The ${name} works, but a switch is cutting its white wire. When it goes out, both sides of the socket stay live.`);
    }
    if (runsWithGfciOpen(job, state, id)) return say('warn', `The ${name} works, but it is wired ahead of the sensor. The GFCI is not protecting it.`);
    if (switches.length && rows.every((row) => isLit(row.solution.loads[id]))) {
      return say('warn', state.tabs.out === false
        ? `The ${name} is on in every switch position. The brass tab still ties both halves of the outlet together.`
        : `The ${name} is on in every switch position. Its power is going around the switch.`);
    }
    if (dependsOnOthers(rows, id, switches)) return say('warn', `The ${name} is on, but ${MIXED}`);
    return say('good', litSentence(job, name, switches));
  }

  if (!isDark(load)) return say('warn', `The ${name} is dim. It is in line with something else, so the two of them share the 120 volts.`);

  if (hot > LIVE_VOLTS && neutral > LIVE_VOLTS) {
    if (rows.some((row) => isLit(row.solution.loads[id]))) {
      return say('bad', `The ${name} is dark because its white wire is cut, not its black one. Both sides of the socket are still live.`);
    }
    return say('bad', `The ${name} has power but no way home. With no complete loop it stays dark, and both sides of its socket are live.`);
  }
  if (rows.some((row) => isLit(row.solution.loads[id]))) {
    if (dependsOnOthers(rows, id, switches)) return say('warn', `The ${name} is dark, and ${MIXED}`);
    return say('good', switches.length > 1
      ? `Power is waiting on a traveler that goes nowhere right now. Flip any switch and the ${name} comes on.`
      : `The switch is open, so power stops there and the ${name}'s socket is dead.`);
  }
  return say('plain', reachSentence(job, solution, name));
}

const MIXED = 'one switch only works when another is in the right position. A traveler is loose or on the wrong screw.';

// In a sound circuit, flipping any one switch always changes the light.
function dependsOnOthers(rows, id, switches) {
  return switches.length > 1 && rows.some((row) => rows.some((other) => {
    const changed = switches.filter((key) => row.switches[key] !== other.switches[key]);
    return changed.length === 1 && isLit(row.solution.loads[id]) === isLit(other.solution.loads[id]);
  }));
}

function runsWithGfciOpen(job, state, id) {
  const gfci = Object.fromEntries(Object.keys(state.gfci).map((key) => [key, { closed: false }]));
  return Object.keys(gfci).length > 0 && isLit(solveCircuit(job, { ...state, gfci }).loads[id]);
}

function litSentence(job, name, switches) {
  if (job.boxes.some(({ part }) => part === 'gfci')) return 'Everything that goes out on hot comes back on neutral, so the GFCI stays closed and both outlets run.';
  const through = switches.length > 1 ? 'follows the travelers' : 'crosses the closed switch';
  return `Current leaves the breaker on black, ${through}, runs through the bulb and comes home on white.`;
}

// How far has power got? The last box down the line with anything live in it.
function reachSentence(job, solution, name) {
  const places = (box) => [...screwsOf(job, box.id), ...endsOf(job).filter((end) => boxOf(end) === box.id)];
  const live = job.boxes.filter((box) => places(box).some(solution.live));
  const last = live.at(-1);
  if (!last || last.part === 'panel') return 'No power has left the panel yet.';
  const target = job.boxes.find(({ id }) => id === job.loads.find((load) => load.id === 'lamp').box);
  if (last === target && solution.loads.lamp.hot < LIVE_VOLTS) return `Power has reached ${last.where}, but the ${name} is not on the live wire yet.`;
  return `Power gets as far as ${last.where}. The loop to the ${name} is not finished.`;
}

/** What anyone could see without a tester. Used while a fault is still hidden. */
export function observe(job, state, solution) {
  const seen = [];
  for (const { id, name } of job.boxes) if (id in state.switches) seen.push(`${name} is ${state.switches[id] ? 'up' : 'down'}`);
  for (const { id, name } of job.loads) seen.push(`the ${name} is ${isLit(solution.loads[id]) ? 'on' : isDark(solution.loads[id]) ? 'dark' : 'dim'}`);
  const breaker = { on: 'the breaker is on', off: 'the breaker is off', tripped: 'the breaker has tripped' }[state.breaker];
  const list = [...seen, breaker];
  return say(state.breaker === 'tripped' ? 'bad' : 'plain', `${capital(list.slice(0, -1).join(', '))} and ${list.at(-1)}.`);
}
