// Turns a job and its state into a resistor network, solves it, and names the results.

import { solveNetwork } from './network.js';
import { PARTS } from './parts.js';
import { panelWiring, wiresOf } from './wiring.js';

export const SUPPLY_VOLTS = 120;
// Above this a conductor counts as live. Non-contact testers for house wiring
// commonly start to respond at about this level.
export const LIVE_VOLTS = 50;

const OHMS = {
  service: 0.2, // everything upstream of the panel, which is what limits a short
  wire: 0.025, // about 10 feet of 14 gauge copper, at 2.5 ohms per 1,000 feet
  contact: 0.002,
  bond: 0.001, // the strap that ties the ground bar to the neutral bar
  test: 15000, // the resistor behind a GFCI test button: 120 V / 15,000 ohms is 8 mA
};

/**
 * @param job    boxes, cables and loads
 * @param state  wiring, bad, switches, breaker, gfci, tabs, leak
 * @param testing  id of the GFCI whose test button is down, if any
 */
export function solveCircuit(job, state, testing) {
  const spots = { ...panelWiring(job), ...state.wiring };
  // A wire under a screw or a wire nut is the same electrical point as whatever
  // else is there, unless the joint only looks made.
  const node = (place) => (spots[place] && !state.bad.includes(place) ? spots[place] : place);

  const links = [
    { id: 'service', a: 'grid', b: 'bus', ohms: OHMS.service },
    { id: 'bond', a: 'panel.g', b: 'panel.neutral', ohms: OHMS.bond },
  ];
  const add = (id, a, b, ohms) => links.push({ id, a: node(a), b: node(b), ohms });

  if (state.breaker === 'on') add('breaker', 'bus', 'panel.breaker', OHMS.contact);
  for (const { id, ends } of wiresOf(job)) add(id, ...ends, OHMS.wire);
  for (const { id, from, to } of job.cables) add(`${id}.bare`, `${from}.g`, `${to}.g`, OHMS.wire);
  for (const { id, part } of job.boxes) {
    const settings = { up: state.switches[id], split: state.tabs[id], closed: state.gfci[id]?.closed };
    for (const [name, a, b] of PARTS[part].links(settings)) add(`${id}.${name}`, `${id}.${a}`, `${id}.${b}`, OHMS.contact);
  }
  for (const { id, box, hot, neutral, ohms } of job.loads) add(id, `${box}.${hot}`, `${box}.${neutral}`, ohms);
  if (testing) add('test', `${testing}.insideHot`, `${testing}.lineNeutral`, OHMS.test);
  if (job.leak && state.leak > 0) add('leak', `${job.leak.box}.${job.leak.from}`, `${job.leak.box}.g`, SUPPLY_VOLTS / (state.leak / 1000));

  const { volts, amps } = solveNetwork(links, { grid: SUPPLY_VOLTS, 'panel.neutral': 0 });
  // A floating conductor reads as zero: nothing is pushing it.
  const at = (place) => volts(node(place)) ?? 0;

  const loads = Object.fromEntries(job.loads.map(({ id, box, hot, neutral }) => {
    const [h, n] = [at(`${box}.${hot}`), at(`${box}.${neutral}`)];
    return [id, { hot: h, neutral: n, amps: amps[id], power: ((h - n) / SUPPLY_VOLTS) ** 2 }];
  }));

  return {
    volts: at,
    live: (place) => Math.abs(at(place)) > LIVE_VOLTS,
    amps,
    loads,
    breakerAmps: Math.abs(amps.breaker ?? 0),
    groundAmps: Math.abs(amps.bond),
    // What goes out on hot and does not come back on neutral.
    missingAmps: (id) => Math.abs((amps[`${id}.sensorHot`] ?? 0) + (amps[`${id}.sensorNeutral`] ?? 0)),
  };
}

export const isLit = (load) => load.power > 0.8;
export const isDark = (load) => load.power < 0.01;
