// The address of a circuit: which job, how it is wired, and where the switches are.
// Everything read back is checked, because anyone can type an address.

import { packWiring, unpackWiring } from './wiring.js';

const bits = (flags) => Object.values(flags).map((on) => (on ? '1' : '0')).join('');

function readBits(text, keys) {
  if (!text || text.length !== keys.length || /[^01]/.test(text)) return {};
  return Object.fromEntries(keys.map((key, i) => [key, text[i] === '1']));
}

/** A fault shares only its name, or the link would give the answer away. */
export function writeLink(job, state) {
  const link = new URLSearchParams({ job: job.id });
  if (!job.fault) {
    link.set('wires', packWiring(job, state.wiring));
    if (Object.keys(state.switches).length) link.set('up', bits(state.switches));
    if (Object.keys(state.tabs).length) link.set('split', bits(state.tabs));
  }
  return `#${link}`;
}

/** @returns {{job, saved: object|null}} always a real job, with `saved` only when the wiring is valid */
export function readLink(hash, jobs) {
  const link = new URLSearchParams(String(hash).replace(/^#/, ''));
  const job = jobs.find(({ id }) => id === link.get('job'));
  if (!job) return { job: jobs[0], saved: null };
  const wiring = job.fault ? null : unpackWiring(job, link.get('wires'));
  if (!wiring) return { job, saved: null };
  const having = (parts) => job.boxes.filter(({ part }) => parts.includes(part)).map(({ id }) => id);
  return {
    job,
    saved: { wiring, switches: readBits(link.get('up'), having(['switch', 'threeWay', 'fourWay'])), tabs: readBits(link.get('split'), having(['outlet'])) },
  };
}
