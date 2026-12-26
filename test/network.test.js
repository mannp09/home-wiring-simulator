import test from 'node:test';
import assert from 'node:assert/strict';
import { solveNetwork } from '../src/core/network.js';

const near = (a, b, slack = 1e-9) => assert.ok(Math.abs(a - b) < slack, `${a} is not ${b}`);

test('a voltage divider splits by resistance', () => {
  const { volts, amps } = solveNetwork([{ id: 'r1', a: 'top', b: 'mid', ohms: 100 }, { id: 'r2', a: 'mid', b: 'low', ohms: 300 }], { top: 120, low: 0 });
  near(volts('mid'), 90);
  near(amps.r1, 0.3);
  near(amps.r2, 0.3);
});

test('a dead end sits at full voltage and carries nothing', () => {
  const { volts, amps } = solveNetwork([{ id: 'r', a: 'top', b: 'end', ohms: 240 }], { top: 120 });
  near(volts('end'), 120);
  near(amps.r, 0);
});

test('a node with no path to a source is floating, not zero', () => {
  const { volts, amps } = solveNetwork([{ id: 'r', a: 'x', b: 'y', ohms: 5 }], { top: 120 });
  assert.equal(volts('x'), null);
  assert.equal(amps.r, 0);
});

test('in a bridge, what flows into each inner node flows out', () => {
  const links = [
    { id: 'a', a: 'top', b: 'x', ohms: 10 }, { id: 'b', a: 'top', b: 'y', ohms: 20 }, { id: 'c', a: 'x', b: 'y', ohms: 5 },
    { id: 'd', a: 'x', b: 'low', ohms: 40 }, { id: 'e', a: 'y', b: 'low', ohms: 15 },
  ];
  const { amps } = solveNetwork(links, { top: 120, low: 0 });
  near(amps.a, amps.c + amps.d);
  near(amps.b + amps.c, amps.e);
  near(amps.a + amps.b, amps.d + amps.e);
});
