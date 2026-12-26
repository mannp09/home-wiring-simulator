import test from 'node:test';
import assert from 'node:assert/strict';
import { endsOf, isSplice, join, packWiring, release, targetsFor, unpackWiring } from '../src/core/wiring.js';
import { ALL, find } from '../testing/helpers.js';

const job = find('one-switch');

test('a wire end can only reach things in its own box', () => {
  for (const place of targetsFor(job, {}, 'c1.black@s1')) assert.match(place, /@s1$|^s1[.#]/);
  assert.equal(join(job, {}, 'c1.black@s1', 'light.hot')['c1.black@s1'], undefined);
});

test('a screw holds one wire, so a second one pushes the first off', () => {
  const one = join(job, {}, 'c1.black@s1', 's1.a');
  const two = join(job, one, 'c2.black@s1', 's1.a');
  assert.deepEqual(two, { 'c2.black@s1': 's1.a' });
});

test('starting from the screw gives the same joint as starting from the wire', () => {
  assert.deepEqual(join(job, {}, 's1.a', 'c1.black@s1'), join(job, {}, 'c1.black@s1', 's1.a'));
});

test('two loose ends make a splice, and a third can join it', () => {
  const two = join(job, {}, 'c1.white@s1', 'c2.white@s1');
  const splice = two['c1.white@s1'];
  assert.ok(isSplice(splice));
  assert.equal(two['c2.white@s1'], splice);
  const three = join(job, two, 'c1.black@s1', splice);
  assert.equal(Object.values(three).filter((place) => place === splice).length, 3);
});

test('taking one wire out of a pair leaves both loose', () => {
  const pair = join(job, {}, 'c1.white@s1', 'c2.white@s1');
  assert.deepEqual(release(pair, 'c1.white@s1'), {});
});

test('any wiring survives a trip through the address, for every job', () => {
  let seed = 7;
  const pick = (list) => list[(seed = (seed * 48271) % 2147483647) % list.length];
  for (const one of ALL) {
    let wiring = {};
    for (let i = 0; i < 300; i++) {
      const from = pick(endsOf(one));
      wiring = join(one, wiring, from, pick(targetsFor(one, wiring, from)));
      const text = packWiring(one, wiring);
      const back = unpackWiring(one, text);
      assert.deepEqual(back, wiring);
    }
  }
});

test('bad addresses are refused', () => {
  const size = endsOf(job).length;
  for (const text of [undefined, '', '-', '9'.repeat(size), '0'.repeat(size), `a${'-'.repeat(size - 1)}`, '<'.repeat(size), '-'.repeat(size + 1)]) {
    assert.equal(unpackWiring(job, text), null, String(text));
  }
  assert.deepEqual(unpackWiring(job, '-'.repeat(size)), {});
});
