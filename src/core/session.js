// The whole state of one job as a plain object, and every move that can change it.
// No clock and no page: the view sends an action and draws what comes back.

import { PARTS } from './parts.js';
import { resetGfci, settle } from './protection.js';
import { boxOf, isEnd, isSplice, join, readPlan, release } from './wiring.js';

export function startJob(job, plan = job.start) {
  const switches = {};
  const gfci = {};
  const tabs = {};
  for (const { id, part } of job.boxes) {
    if (PARTS[part].throws) switches[id] = job.switches?.[id] ?? false;
    if (part === 'gfci') gfci[id] = job.closed ? { closed: true } : { closed: false, why: 'new' };
    if (PARTS[part].tab) tabs[id] = job.tabs?.[id] ?? false;
  }
  return settle(job, {
    wiring: readPlan(job, plan), bad: job.bad ?? [], switches, breaker: 'on', trip: null, gfci, tabs, leak: 0, done: [], moves: 0,
  });
}

/** Picks a job up where a link left it. `saved` holds wiring, switches and tabs. */
export function resumeJob(job, saved) {
  const { state } = startJob(job);
  return settle(job, {
    ...state, breaker: 'on', trip: null, wiring: saved.wiring, bad: [],
    switches: { ...state.switches, ...saved.switches }, tabs: { ...state.tabs, ...saved.tabs },
  });
}

/** Every step from the opening state to the finished one, for the Show Me button. */
export function demonstrate(job) {
  let run = startJob(job);
  const steps = [];
  const answer = readPlan(job, job.answer);
  const take = (box, next) => {
    run = next;
    steps.push({ box, ...run });
  };
  for (const [end, place] of Object.entries(answer)) {
    const { wiring, bad } = run.state;
    if (wiring[end] === place && !bad.includes(end)) continue;
    // The ends of one splice go in together, after whatever was there comes out.
    const group = isSplice(place) ? Object.keys(answer).filter((other) => answer[other] === place) : [end];
    const inTheWay = Object.keys(wiring).filter((other) => wiring[other] === place);
    const cleared = [...group, ...inTheWay].reduce(release, wiring);
    const next = { ...cleared, ...Object.fromEntries(group.map((one) => [one, place])) };
    take(boxOf(end), settle(job, { ...run.state, wiring: next, bad: bad.filter((one) => !group.includes(one)) }));
  }
  for (const [box, split] of Object.entries(job.answerTabs ?? {})) {
    if (run.state.tabs[box] !== split) take(box, act(job, run.state, { type: 'tab', box }));
  }
  for (const box of Object.keys(run.state.gfci)) take(box, act(job, run.state, { type: 'reset', box }));
  return steps;
}

/** @returns {{state, solution, trips, surge}} the settled result of one action */
export function act(job, state, action) {
  switch (action.type) {
    case 'join': {
      const wiring = join(job, state.wiring, action.from, action.to);
      if (wiring === state.wiring) return settle(job, state);
      return settle(job, rewired(state, wiring, isEnd(action.from) ? action.from : action.to));
    }
    case 'release':
      if (!state.wiring[action.end]) return settle(job, state);
      return settle(job, rewired(state, release(state.wiring, action.end), action.end));
    case 'flip':
      return settle(job, { ...state, switches: { ...state.switches, [action.box]: !state.switches[action.box] } });
    case 'breaker':
      return settle(job, { ...state, breaker: state.breaker === 'on' ? 'off' : 'on', trip: null });
    case 'tab':
      return settle(job, { ...state, tabs: { ...state.tabs, [action.box]: !state.tabs[action.box] }, moves: state.moves + 1 });
    case 'leak':
      return remember(settle(job, { ...state, leak: action.milliamps }));
    case 'test':
      return remember(settle(job, state, action.box));
    case 'reset':
      return resetGfci(job, state, action.box);
    default:
      throw new Error(`Unknown action: ${action.type}`);
  }
}

// Making a joint again also cures one that only looked made.
const rewired = (state, wiring, end) => ({
  ...state, wiring, bad: state.bad.filter((bad) => bad !== end), moves: state.moves + 1,
});

// Some goals ask you to see a trip for yourself, so the ones you cause are kept.
function remember(result) {
  const seen = result.trips.filter(({ why }) => why === 'test' || why === 'leak').map(({ why }) => why);
  if (!seen.length) return result;
  return { ...result, state: { ...result.state, done: [...new Set([...result.state.done, ...seen])] } };
}

/**
 * The same wiring in every switch position, breaker on and GFCI reset. Goals and
 * the table of positions are read from this, never from a stored answer.
 */
export function survey(job, state, leak = 0) {
  const ids = Object.keys(state.switches);
  return Array.from({ length: 2 ** ids.length }, (_, row) => {
    const switches = Object.fromEntries(ids.map((id, i) => [id, Boolean((row >> i) & 1)]));
    let result = settle(job, { ...state, switches, breaker: 'on', trip: null, leak: 0 });
    for (const id of Object.keys(state.gfci)) result = resetGfci(job, result.state, id);
    if (leak) result = settle(job, { ...result.state, leak });
    return { switches, tripped: result.state.breaker === 'tripped', solution: result.solution, state: result.state };
  });
}

