import test from 'node:test';
import assert from 'node:assert/strict';
import { BREAKER_AMPS, GFCI_AMPS, GFCI_MUST_HOLD, GFCI_MUST_TRIP, slowestTrip } from '../src/core/protection.js';
import { finished, lit, play, sentence } from '../testing/helpers.js';

const join = (from, to) => ({ type: 'join', from, to });
const readyGfci = () => {
  const { job, state } = finished('gfci');
  return { job, run: play(job, { state }, { type: 'reset', box: 'g1' }) };
};

test('hot to neutral trips the breaker with hundreds of amps', () => {
  const { job, state } = finished('one-switch');
  const run = play(job, { state }, join('c1.black@s1', 's1#0'));
  assert.equal(run.state.breaker, 'tripped');
  assert.equal(run.state.trip.path, 'neutral');
  assert.ok(run.state.trip.amps > 100 && run.state.trip.amps < 1000);
  assert.ok(run.surge.breakerAmps > BREAKER_AMPS);
  assert.equal(run.solution.breakerAmps, 0);
  assert.match(sentence(job, run).text, /neutral/);
});

test('hot to ground trips it too, and is told apart', () => {
  const { job, state } = finished('one-switch');
  const run = play(job, { state }, join('c1.black@s1', 's1.g'));
  assert.equal(run.state.trip.path, 'ground');
  assert.match(sentence(job, run).text, /ground/);
});

test('a tripped breaker resets, and trips again while the short is still there', () => {
  const { job, state } = finished('one-switch');
  const shorted = play(job, { state }, join('c1.black@s1', 's1.g'));
  assert.equal(play(job, shorted, { type: 'breaker' }).state.breaker, 'tripped');
  const cleared = play(job, shorted, { type: 'release', end: 'c1.black@s1' }, { type: 'breaker' });
  assert.equal(cleared.state.breaker, 'on');
});

test('normal loads never come near the breaker rating', () => {
  for (const id of ['one-switch', 'half-outlet', 'three-switches']) {
    assert.ok(finished(id).solution.breakerAmps < 1, id);
  }
  assert.ok(Math.abs(finished('one-switch').solution.breakerAmps - 0.5) < 0.01, '60 watts at 120 volts is half an amp');
});

test('a white landed on ground lights the lamp and is called out', () => {
  const { job, ...run } = finished('one-switch', { s1: ['c1.black > b', 'c2.black > a', 'c2.white > g'] });
  assert.equal(lit(run), true);
  assert.match(sentence(job, run).text, /bare ground wire/);
});

test('the GFCI holds through 4 mA and trips from 5 mA, inside the 4 to 6 the standard allows', () => {
  assert.ok(GFCI_AMPS > GFCI_MUST_HOLD && GFCI_AMPS < GFCI_MUST_TRIP);
  const { job, run } = readyGfci();
  for (let milliamps = 1; milliamps <= 30; milliamps++) {
    const leaking = play(job, run, { type: 'leak', milliamps });
    if (milliamps <= 4) assert.equal(leaking.state.gfci.g1.closed, true, `${milliamps} mA`);
    if (milliamps >= 5) assert.equal(leaking.state.gfci.g1.closed, false, `${milliamps} mA`);
    assert.equal(leaking.state.breaker, 'on', 'the breaker never notices');
  }
});

test('Test trips it with about 8 mA, and only when it has power', () => {
  const { job, run } = readyGfci();
  const tested = play(job, run, { type: 'test', box: 'g1' });
  assert.equal(tested.state.gfci.g1.closed, false);
  assert.ok(Math.abs(tested.state.gfci.g1.milliamps - 8) < 0.2);
  assert.ok(tested.state.done.includes('test'));
  assert.equal(lit(tested), false);
  const dead = play(job, run, { type: 'breaker' }, { type: 'test', box: 'g1' });
  assert.equal(dead.state.gfci.g1.closed, true);
});

test('Reset fails while the leak is still there and works once it stops', () => {
  const { job, run } = readyGfci();
  const reset = { type: 'reset', box: 'g1' };
  const leaking = play(job, run, { type: 'leak', milliamps: 10 }, reset);
  assert.equal(leaking.state.gfci.g1.closed, false);
  assert.equal(play(job, leaking, { type: 'leak', milliamps: 0 }, reset).state.gfci.g1.closed, true);
});

test('borrowing LINE for the return path trips it at once', () => {
  const { job, state } = finished('gfci', { g1: ['c1.black > lineHot', 'c1.white + c2.white', 'c2.black > loadHot'] });
  const wired = play(job, { state }, { type: 'reset', box: 'g1' });
  assert.equal(wired.state.gfci.g1.closed, false, 'no neutral on LINE, so it cannot latch');
  const shared = readyGfci();
  const swapped = play(job, shared.run, { type: 'release', end: 'c2.white@g1' }, { type: 'join', from: 'c2.white@g1', to: 'g1.g' });
  assert.equal(swapped.state.gfci.g1.closed, false);
  assert.equal(swapped.state.gfci.g1.why, 'imbalance');
});

test('the slowest allowed trip follows the published curve', () => {
  assert.ok(Math.abs(slowestTrip(6) - 5.59) < 0.01);
  assert.ok(Math.abs(slowestTrip(20) - 1) < 1e-9);
  assert.ok(slowestTrip(264) < 0.03);
  assert.equal(slowestTrip(1000), slowestTrip(264));
});
