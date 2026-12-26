import test from 'node:test';
import assert from 'node:assert/strict';
import { startJob } from '../src/core/session.js';
import { observe } from '../src/core/explain.js';
import { endsOf, targetsFor } from '../src/core/wiring.js';
import { ALL, find, finished, play, sentence } from '../testing/helpers.js';

test('thousands of random moves always settle and always have a sentence', () => {
  let seed = 11;
  const roll = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (const job of ALL) {
    let run = startJob(job);
    const boxes = Object.keys(run.state.switches);
    for (let i = 0; i < 250; i++) {
      const end = endsOf(job)[roll(endsOf(job).length)];
      const targets = targetsFor(job, run.state.wiring, end);
      const action = [
        { type: 'join', from: end, to: targets[roll(targets.length)] },
        { type: 'join', from: end, to: targets[roll(targets.length)] },
        { type: 'release', end },
        boxes.length ? { type: 'flip', box: boxes[roll(boxes.length)] } : { type: 'reset', box: 'g1' },
        { type: 'breaker' },
      ][roll(5)];
      const before = JSON.stringify(run.state);
      const next = play(job, run, action);
      assert.equal(JSON.stringify(run.state), before, 'moves never change the old state');
      run = next;
      assert.ok(run.solution.breakerAmps <= 15, 'nothing is left overloaded');
      const { text, tone } = sentence(job, run);
      assert.ok(text.endsWith('.') && !text.includes('undefined') && ['good', 'plain', 'warn', 'bad'].includes(tone));
    }
  }
});

test('while a fault is hidden the page only says what can be seen', () => {
  const job = find('dark-light');
  const run = startJob(job);
  assert.equal(observe(job, run.state, run.solution).text, 'Switch is up, the light is dark and the breaker is on.');
});

test('a new GFCI starts open and asks for Reset once LINE has power', () => {
  const { job, ...run } = finished('gfci');
  assert.equal(run.state.gfci.g1.closed, false);
  assert.match(sentence(job, run).text, /press Reset/);
});

test('an outlet fed ahead of the sensor is named as unprotected', () => {
  const { job, ...run } = finished('gfci', { g1: ['c1.black + c2.black', 'c1.white + c2.white'] });
  assert.match(sentence(job, run).text, /not protecting/);
});

test('an unknown action is an error, not a silent no', () => {
  const { job, state } = finished('one-switch');
  assert.throws(() => play(job, { state }, { type: 'melt' }), /Unknown action/);
});
