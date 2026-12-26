// Six circuits that were wired by somebody in a hurry. Each borrows a guided job
// and hides one mistake. `bad` lists wire ends that look connected
// and are not. `closed` starts the GFCI already reset.

import { JOBS } from './jobs.js';

const job = (id) => JOBS.find((one) => one.id === id);

function fault(base, { id, tab, title, brief, learned, change = {}, bad = [], closed = false, tabs, switches, goals }) {
  const from = job(base);
  return {
    ...from, id, tab, title, brief, learned, bad, closed, tabs: tabs ?? from.answerTabs,
    switches: switches ?? from.switches,
    start: { ...from.answer, ...change },
    goals: goals ?? from.goals.filter(({ rule }) => rule !== 'seen'),
    fault: true,
  };
}

export const FAULTS = [
  fault('one-switch', {
    id: 'dark-light',
    tab: 'Dark Light',
    title: 'The Light Went Dark',
    brief: 'It worked last week. The switch is up, the breaker is on, and nothing.',
    bad: ['c2.white@s1'],
    learned: 'The white wire had slipped out of its wire nut. With no way home there was no current, so the bulb was dark, yet both sides of its socket were live.',
  }),
  fault('one-switch', {
    id: 'live-socket',
    tab: 'A Tingle',
    title: 'Off, But Not Dead',
    brief: 'The switch works. Someone still got a tingle from the socket with the light off.',
    change: { s1: ['c1.black + c2.black', 'c1.white > b', 'c2.white > a'] },
    switches: { s1: false },
    learned: 'The switch was cutting the white wire. The light goes out either way, but the black wire kept the socket live.',
  }),
  fault('half-outlet', {
    id: 'always-on',
    tab: 'Always On',
    title: 'The Switch Does Nothing',
    brief: 'A new outlet went in yesterday. Now the lamp ignores its switch.',
    tabs: { out: false },
    switches: { s1: false },
    learned: 'The new outlet still had its brass tab. The tab fed the switched half straight from the hot half.',
  }),
  fault('gfci', {
    id: 'swapped',
    tab: 'All Is Well',
    title: 'Everything Works, Sort Of',
    brief: 'Both outlets have power and nothing trips. Test the lamp outlet anyway, one side and then the other.',
    change: { out: ['c2.black > neutral1', 'c2.white > hot1'] },
    closed: true,
    goals: [
      { text: 'Both outlets have power', rule: 'always', loads: ['face', 'lamp'] },
      { text: 'The silver side is never live', rule: 'safe', loads: ['lamp'] },
    ],
    learned: 'Black and white had traded places at the outlet. A bulb does not care which way round it is, but it left the silver side live, and that side feeds the threaded shell of a lamp.',
  }),
  fault('two-switches', {
    id: 'one-way',
    tab: 'Two Minds',
    title: 'It Depends On The Other Switch',
    brief: 'One switch only works when the other is in the right position.',
    change: { s2: ['c2.white + c3.white', 'c3.black > t1', 'c2.red > t2', 'c2.black > com'] },
    learned: 'A traveler was on the dark common screw, and the wire to the light was on a traveler screw. A wire coming off an old switch goes back by screw color, not by position.',
  }),
  fault('gfci', {
    id: 'no-reset',
    tab: 'No Reset',
    title: 'It Will Not Reset',
    brief: 'A brand new GFCI, a breaker that is on, and a Reset button that does nothing.',
    change: { g1: ['c1.black > loadHot', 'c1.white > loadNeutral', 'c2.black > lineHot', 'c2.white > lineNeutral'] },
    learned: 'The feed was on LOAD. A modern GFCI needs power on LINE before it will latch, which is how it refuses to be installed backwards.',
  }),
];
