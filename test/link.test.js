import test from 'node:test';
import assert from 'node:assert/strict';
import { readLink, writeLink } from '../src/core/link.js';
import { demonstrate, resumeJob } from '../src/core/session.js';
import { JOBS } from '../src/content/jobs.js';
import { FAULTS } from '../src/content/faults.js';
import { ALL, find, finished, goals, play } from '../testing/helpers.js';

test('a finished circuit comes back from its own address', () => {
  for (const { id } of JOBS) {
    const { job, state } = finished(id);
    const { job: found, saved } = readLink(writeLink(job, state), ALL);
    assert.equal(found.id, id);
    const back = resumeJob(found, saved).state;
    assert.deepEqual([back.wiring, back.switches, back.tabs], [state.wiring, state.switches, state.tabs]);
  }
});

test('switch positions travel with the link', () => {
  const { job, state } = finished('two-switches');
  const run = play(job, { state }, { type: 'flip', box: 's2' });
  assert.equal(readLink(writeLink(job, run.state), ALL).saved.switches.s2, false);
});

test('nonsense in the address opens something sensible', () => {
  for (const hash of ['', '#', '#job=nope', '#job=__proto__', '#%', '#job[]=1', `#${'x'.repeat(5000)}`]) {
    const { job, saved } = readLink(hash, ALL);
    assert.equal(job.id, 'one-switch');
    assert.equal(saved, null);
  }
  assert.equal(readLink('#job=gfci&wires=<script>', ALL).saved, null);
  const wires = writeLink(find('one-switch'), finished('one-switch').state).match(/wires=([^&]*)/)[1];
  assert.deepEqual(readLink(`#job=one-switch&wires=${wires}&up=9`, ALL).saved.switches, {});
});

test('a shared fault does not carry its wiring', () => {
  const { job, state } = finished('dark-light');
  assert.equal(writeLink(job, state), '#job=dark-light');
  assert.equal(readLink('#job=dark-light&wires=0a1a01', ALL).saved, null);
});

test('Show Me ends with every wiring goal met, one step at a time', () => {
  for (const job of [...JOBS, ...FAULTS]) {
    const steps = demonstrate(job);
    assert.ok(steps.length > 0, job.id);
    assert.ok(steps.every(({ state }) => state.breaker === 'on'), `${job.id} never trips on the way`);
    const met = goals(job, steps.at(-1).state);
    assert.ok(job.goals.every(({ rule }, i) => rule === 'seen' || met[i]), job.id);
  }
});
