// Six guided jobs. Boxes stand left to right in the order the cable reaches them.
// `start` is what is made up when the job opens, `answer` is one correct way to
// finish it. Goals never look at `answer`; the Show Me button plays it. `mirror`
// turns a device around so its wires need not cross.

const BULB = 240; // 60 watts at 120 volts
const NIGHT_LIGHT = 3600; // 4 watts

const PANEL = { id: 'panel', part: 'panel', name: 'Panel', where: 'the panel' };
const LIGHT = { id: 'light', part: 'light', name: 'Light', where: 'the light box' };
const CEILING = { id: 'lamp', kind: 'bulb', name: 'light', box: 'light', hot: 'hot', neutral: 'neutral', ohms: BULB };

const QUIET = { text: 'The bare ground wire carries nothing', rule: 'quietGround', load: 'lamp' };
const SAFE = { text: 'With the light off, its socket is dead', rule: 'safe', loads: ['lamp'] };

export const JOBS = [
  {
    id: 'one-switch',
    tab: 'One Switch',
    title: 'One Switch',
    brief: 'Power arrives at the switch on black. Send it through the switch and on to the light.',
    boxes: [PANEL, { id: 's1', part: 'switch', name: 'Switch', where: 'the switch box' }, LIGHT],
    cables: [
      { id: 'c1', from: 'panel', to: 's1', wires: ['black', 'white'] },
      { id: 'c2', from: 's1', to: 'light', wires: ['black', 'white'] },
    ],
    loads: [CEILING],
    switches: { s1: true },
    start: { s1: ['c1.white + c2.white'], light: ['c2.black > hot', 'c2.white > neutral'] },
    answer: { s1: ['c1.white + c2.white', 'c1.black > b', 'c2.black > a'], light: ['c2.black > hot', 'c2.white > neutral'] },
    goals: [{ text: 'The switch controls the light', rule: 'controls', load: 'lamp', by: ['s1'] }, SAFE, QUIET],
    learned: 'A switch is a gap in the hot wire. The white wire skips it and goes straight home.',
  },
  {
    id: 'switch-loop',
    tab: 'Switch Loop',
    title: 'Switch At The End',
    brief: 'Power reaches the light first. Send it down to the switch on the taped white, and bring it back on black.',
    boxes: [PANEL, { ...LIGHT, mirror: true }, { id: 's1', part: 'switch', name: 'Switch', where: 'the switch box' }],
    cables: [
      { id: 'c1', from: 'panel', to: 'light', wires: ['black', 'white'] },
      { id: 'c2', from: 'light', to: 's1', wires: ['black', 'white'], taped: 'white' },
    ],
    loads: [CEILING],
    switches: { s1: true },
    start: { s1: [], light: [] },
    answer: { light: ['c1.white > neutral', 'c1.black + c2.white', 'c2.black > hot'], s1: ['c2.white > b', 'c2.black > a'] },
    goals: [
      { text: 'The switch controls the light', rule: 'controls', load: 'lamp', by: ['s1'] },
      { text: 'The taped white carries power down', rule: 'feeds', wire: 'c2.white@s1' },
      SAFE, QUIET,
    ],
    learned: 'White is not always neutral. Black tape on a white wire says it is hot. Newer code usually wants a neutral in the switch box too, so new work runs a three-wire cable here.',
  },
  {
    id: 'half-outlet',
    tab: 'Half Outlet',
    title: 'Half Switched Outlet',
    brief: 'The top half follows the switch on red. The bottom half stays on with black. Snap the brass tab to split them.',
    boxes: [PANEL, { id: 's1', part: 'switch', name: 'Switch', where: 'the switch box' }, { id: 'out', part: 'outlet', name: 'Outlet', where: 'the outlet' }],
    cables: [
      { id: 'c1', from: 'panel', to: 's1', wires: ['black', 'white'] },
      { id: 'c2', from: 's1', to: 'out', wires: ['black', 'red', 'white'] },
    ],
    pigtails: [{ id: 'p1', box: 's1', color: 'black' }],
    loads: [
      { id: 'lamp', kind: 'tableLamp', name: 'lamp', box: 'out', hot: 'hot1', neutral: 'neutral1', ohms: BULB },
      { id: 'night', kind: 'nightLight', name: 'night light', box: 'out', hot: 'hot2', neutral: 'neutral2', ohms: NIGHT_LIGHT },
    ],
    switches: { s1: true },
    start: { s1: ['c1.white + c2.white', 'p1.2 > b'], out: ['c2.white > neutral1'] },
    answer: { s1: ['c1.white + c2.white', 'c1.black + c2.black + p1.1', 'p1.2 > b', 'c2.red > a'], out: ['c2.white > neutral1', 'c2.red > hot1', 'c2.black > hot2'] },
    answerTabs: { out: true },
    goals: [
      { text: 'The switch controls the lamp', rule: 'controls', load: 'lamp', by: ['s1'] },
      { text: 'The night light never goes out', rule: 'always', loads: ['night'] },
      { text: 'With the lamp off, its half is dead', rule: 'safe', loads: ['lamp'] },
      QUIET,
    ],
    learned: 'The brass tab joins both halves of an outlet. Snapping it gives each half its own hot wire while they still share a neutral.',
  },
  {
    id: 'two-switches',
    tab: 'Two Switches',
    title: 'Two Switches, One Light',
    brief: 'Hot lands on the first dark screw and leaves from the second. Two travelers run between the brass screws.',
    boxes: [PANEL, { id: 's1', part: 'threeWay', name: 'Switch 1', where: 'Switch 1' }, { id: 's2', part: 'threeWay', mirror: true, name: 'Switch 2', where: 'Switch 2' }, LIGHT],
    cables: [
      { id: 'c1', from: 'panel', to: 's1', wires: ['black', 'white'] },
      { id: 'c2', from: 's1', to: 's2', wires: ['black', 'red', 'white'] },
      { id: 'c3', from: 's2', to: 'light', wires: ['black', 'white'] },
    ],
    loads: [CEILING],
    switches: { s1: true, s2: true },
    start: { s1: ['c1.white + c2.white'], s2: ['c2.white + c3.white'], light: ['c3.black > hot', 'c3.white > neutral'] },
    answer: {
      s1: ['c1.white + c2.white', 'c1.black > com', 'c2.black > t1', 'c2.red > t2'],
      s2: ['c2.white + c3.white', 'c2.black > t1', 'c2.red > t2', 'c3.black > com'],
      light: ['c3.black > hot', 'c3.white > neutral'],
    },
    goals: [{ text: 'Either switch always changes the light', rule: 'controls', load: 'lamp', by: ['s1', 's2'] }, SAFE, QUIET],
    learned: 'A three-way switch has no on or off. It picks one of two travelers, and the light is on when both switches pick the same one.',
  },
  {
    id: 'three-switches',
    tab: 'Three Switches',
    title: 'Three Switches',
    brief: 'The middle switch is a four-way. Travelers from the left go on the dark pair, travelers to the right on the brass pair.',
    boxes: [
      PANEL, { id: 's1', part: 'threeWay', name: 'Switch 1', where: 'Switch 1' }, { id: 's2', part: 'fourWay', name: 'Switch 2', where: 'Switch 2' },
      { id: 's3', part: 'threeWay', mirror: true, name: 'Switch 3', where: 'Switch 3' }, LIGHT,
    ],
    cables: [
      { id: 'c1', from: 'panel', to: 's1', wires: ['black', 'white'] },
      { id: 'c2', from: 's1', to: 's2', wires: ['black', 'red', 'white'] },
      { id: 'c3', from: 's2', to: 's3', wires: ['black', 'red', 'white'] },
      { id: 'c4', from: 's3', to: 'light', wires: ['black', 'white'] },
    ],
    loads: [CEILING],
    switches: { s1: true, s2: true, s3: true },
    start: {
      s1: ['c1.white + c2.white', 'c1.black > com', 'c2.black > t1', 'c2.red > t2'],
      s2: [],
      s3: ['c3.white + c4.white', 'c3.black > t1', 'c3.red > t2', 'c4.black > com'],
      light: ['c4.black > hot', 'c4.white > neutral'],
    },
    answer: {
      s1: ['c1.white + c2.white', 'c1.black > com', 'c2.black > t1', 'c2.red > t2'],
      s2: ['c2.white + c3.white', 'c2.black > a1', 'c2.red > a2', 'c3.black > b1', 'c3.red > b2'],
      s3: ['c3.white + c4.white', 'c3.black > t1', 'c3.red > t2', 'c4.black > com'],
      light: ['c4.black > hot', 'c4.white > neutral'],
    },
    goals: [{ text: 'Any switch always changes the light', rule: 'controls', load: 'lamp', by: ['s1', 's2', 's3'] }, SAFE, QUIET],
    learned: 'A four-way switch passes both travelers straight through or swaps them. Add as many as you like between the two three-ways.',
  },
  {
    id: 'gfci',
    tab: 'GFCI',
    title: 'GFCI Protection',
    brief: 'Power comes in on LINE. LOAD passes it on, protected, to the next outlet. Then press Reset.',
    boxes: [PANEL, { id: 'g1', part: 'gfci', name: 'GFCI', where: 'the GFCI box' }, { id: 'out', part: 'outlet', name: 'Next Outlet', where: 'the next outlet' }],
    cables: [
      { id: 'c1', from: 'panel', to: 'g1', wires: ['black', 'white'] },
      { id: 'c2', from: 'g1', to: 'out', wires: ['black', 'white'] },
    ],
    loads: [
      { id: 'face', kind: 'nightLight', name: 'night light', box: 'g1', hot: 'faceHot', neutral: 'faceNeutral', ohms: NIGHT_LIGHT },
      { id: 'lamp', kind: 'tableLamp', name: 'lamp', box: 'out', hot: 'hot1', neutral: 'neutral1', ohms: BULB },
    ],
    leak: { box: 'out', from: 'hot2' },
    start: { g1: [], out: ['c2.black > hot1', 'c2.white > neutral1'] },
    answer: { g1: ['c1.black > lineHot', 'c1.white > lineNeutral', 'c2.black > loadHot', 'c2.white > loadNeutral'], out: ['c2.black > hot1', 'c2.white > neutral1'] },
    goals: [
      { text: 'Both outlets have power', rule: 'always', loads: ['face', 'lamp'] },
      { text: 'A small leak at the next outlet trips the GFCI', rule: 'protects', gfci: 'g1', milliamps: 10 },
      { text: 'You pressed Test and saw it trip', rule: 'seen', trip: 'test' },
      { text: 'You leaked current until it tripped', rule: 'seen', trip: 'leak' },
    ],
    learned: 'A GFCI compares what goes out with what comes back. A few thousandths of an amp missing is enough to open it, far too little for a breaker to notice.',
  },
];
