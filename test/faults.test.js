import test from 'node:test';
import assert from 'node:assert/strict';
import { startJob } from '../src/core/session.js';
import { find, finished, goals, lit, play, sentence } from '../testing/helpers.js';

const open = (id) => ({ job: find(id), run: startJob(find(id)) });

test('open neutral: the light is dark, yet both sides of the socket are live', () => {
  const { job, run } = open('dark-light');
  assert.equal(lit(run), false);
  assert.ok(run.solution.live('light.hot'));
  assert.ok(run.solution.live('light.neutral'), 'live through the bulb filament');
  assert.ok(run.solution.live('c2.white@s1'), 'the loose white wire is live too');
  assert.equal(run.solution.live('c1.white@s1'), false);
  assert.equal(run.state.breaker, 'on');
  assert.match(sentence(job, run).text, /no way home/);
});

test('open neutral: taking the wire off and putting it back cures it', () => {
  const { job, run } = open('dark-light');
  const end = 'c2.white@s1';
  const cured = play(job, run, { type: 'release', end }, { type: 'join', from: end, to: 'c1.white@s1' });
  assert.equal(lit(cured), true);
  assert.ok(goals(job, cured.state).every(Boolean));
});

test('switched neutral: the light obeys, and the socket stays live when it is off', () => {
  const { job, run } = open('live-socket');
  assert.equal(lit(run), false);
  assert.ok(run.solution.live('light.hot') && run.solution.live('light.neutral'));
  const on = play(job, run, { type: 'flip', box: 's1' });
  assert.equal(lit(on), true);
  assert.deepEqual(goals(job, run.state), [true, false, true]);
  assert.match(sentence(job, on).text, /cutting its white wire/);
});

test('hot and neutral swapped: both outlets run and the silver side is live', () => {
  const { job, run } = open('swapped');
  assert.equal(lit(run), true);
  assert.ok(run.solution.live('out.neutral1'));
  assert.equal(run.solution.live('out.hot1'), false);
  assert.match(sentence(job, run).text, /swapped/);
});

test('traveler on the common: each switch depends on the other', () => {
  const { job, run } = open('one-way');
  assert.equal(goals(job, run.state)[0], false);
  assert.match(sentence(job, run).text, /only works when another/);
});

test('fed from LOAD: Reset refuses, and nothing downstream has power', () => {
  const { job, run } = open('no-reset');
  const pressed = play(job, run, { type: 'reset', box: 'g1' });
  assert.equal(pressed.state.gfci.g1.closed, false);
  assert.equal(pressed.state.gfci.g1.why, 'backwards');
  assert.equal(lit(pressed), false);
  assert.ok(pressed.solution.live('g1.loadHot'), 'the LOAD screw itself is live');
  assert.match(sentence(job, pressed).text, /LOAD screws/);
});

test('tab left in: the lamp is on in every position and the switch leg is live from the outlet', () => {
  const { job, run } = open('always-on');
  assert.equal(lit(run), true);
  assert.ok(run.solution.live('c2.red@s1'), 'live with the switch off');
  assert.match(sentence(job, run).text, /every switch position/);
});

test('a dead wire reads dead: with the switch off nothing past it is live', () => {
  const { job, state } = finished('one-switch');
  const off = play(job, { state }, { type: 'flip', box: 's1' });
  for (const place of ['light.hot', 'light.neutral', 'c2.black@light', 'c2.black@s1']) assert.equal(off.solution.live(place), false, place);
  assert.ok(off.solution.live('c1.black@s1'));
});
