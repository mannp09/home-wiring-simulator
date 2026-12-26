import test from 'node:test';
import assert from 'node:assert/strict';
import { JOBS } from '../src/content/jobs.js';
import { FAULTS } from '../src/content/faults.js';
import { startJob, survey } from '../src/core/session.js';
import { endsOf, unpackWiring } from '../src/core/wiring.js';
import { isLit } from '../src/core/circuit.js';
import { finished, goals, lit, play } from '../testing/helpers.js';

// One character per row: which switches are up, then whether the lamp is lit.
const table = (id) => {
  const { job, state } = finished(id);
  return Object.fromEntries(survey(job, state).map(({ switches, solution }) => [
    Object.values(switches).map(Number).join(''), isLit(solution.loads.lamp),
  ]));
};

test('truth table: one switch, switch loop and half switched outlet follow the switch', () => {
  for (const id of ['one-switch', 'switch-loop', 'half-outlet']) assert.deepEqual(table(id), { 0: false, 1: true }, id);
});

test('truth table: two switches light the lamp when they agree', () => {
  assert.deepEqual(table('two-switches'), { '00': true, 10: false, '01': false, 11: true });
});

test('truth table: with three switches every single flip changes the lamp', () => {
  const rows = table('three-switches');
  assert.equal(Object.keys(rows).length, 8);
  for (const [key, on] of Object.entries(rows)) {
    for (let i = 0; i < 3; i++) {
      const flipped = [...key].map((bit, k) => (k === i ? 1 - bit : bit)).join('');
      assert.equal(rows[flipped], !on, `${key} to ${flipped}`);
    }
  }
});

test('no job is finished when it opens, and every answer finishes it', () => {
  for (const job of JOBS) {
    assert.ok(goals(job, startJob(job).state).includes(false), job.id);
    const run = finished(job.id);
    const wired = job.goals.map(({ rule }, i) => rule === 'seen' || goals(job, run.state)[i]);
    assert.ok(wired.every(Boolean), job.id);
  }
});

test('goals accept every correct wiring of One Switch and nothing else', () => {
  // Every possible state of the switch box, with the light already made up.
  const job = JOBS[0];
  const run = startJob(job);
  const ends = endsOf(job).filter((end) => end.endsWith('@s1'));
  const marks = ['-', '0', '1', '2', 'a', 'b'];
  const passed = [];
  for (let n = 0; n < marks.length ** ends.length; n++) {
    const box = ends.map((_, i) => marks[Math.floor(n / marks.length ** i) % marks.length]);
    const text = endsOf(job).map((end) => (ends.includes(end) ? box[ends.indexOf(end)] : end.includes('black') ? '0' : '1')).join('');
    const wiring = unpackWiring(job, text);
    if (wiring && goals(job, { ...run.state, wiring }).every(Boolean)) passed.push(box.join(''));
  }
  // Order: c1.black, c1.white, c2.black, c2.white. The two brass screws are
  // interchangeable, and so are the places a wire nut can sit.
  assert.deepEqual(passed.sort(), ['0a1a', '0b1b', '1a0a', '1b0b']);
});

test('half outlet: with the tab in place the lamp ignores the switch', () => {
  const { job, state } = finished('half-outlet');
  const run = play(job, { state }, { type: 'tab', box: 'out' });
  assert.equal(lit(run), true);
  assert.equal(lit(play(job, run, { type: 'flip', box: 's1' })), true);
  assert.equal(goals(job, run.state)[0], false);
});

test('GFCI: outlets wired to LINE have power but fail the leak goal', () => {
  // The feed and the next outlet cannot share a screw, so splice them ahead of LINE.
  const { job, state } = finished('gfci', { g1: ['c1.black + c2.black', 'c1.white + c2.white'] });
  assert.equal(lit({ solution: survey(job, state)[0].solution }), true);
  assert.equal(goals(job, state)[1], false);
});

test('every fault fails a goal until it is fixed', () => {
  for (const job of FAULTS) {
    assert.ok(goals(job, startJob(job).state).includes(false), job.id);
    const { state } = finished(job.id);
    assert.ok(goals({ ...job, bad: [] }, state).every(Boolean), job.id);
  }
});
