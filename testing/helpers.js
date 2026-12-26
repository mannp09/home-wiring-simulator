import { act, startJob, survey } from '../src/core/session.js';
import { isLit } from '../src/core/circuit.js';
import { checkGoals } from '../src/core/goals.js';
import { explain } from '../src/core/explain.js';
import { JOBS } from '../src/content/jobs.js';
import { FAULTS } from '../src/content/faults.js';

export const ALL = [...JOBS, ...FAULTS];
export const find = (id) => ALL.find((job) => job.id === id);

/** The job made up the way its answer says, with any changed boxes on top. */
export function finished(id, change = {}) {
  const job = { ...find(id), bad: [], tabs: find(id).answerTabs };
  return { job, ...startJob(job, { ...job.answer, ...change }) };
}

export const lit = (run, load = 'lamp') => isLit(run.solution.loads[load]);
export const goals = (job, state) => checkGoals(job, state).map(({ met }) => met);
export const sentence = (job, run) => explain(job, run.state, run.solution, survey(job, run.state));

export function play(job, run, ...actions) {
  return actions.reduce((now, action) => act(job, now.state, action), run);
}
