// What is inside each device: its screws, and which of them are joined right now.
// `links` returns [name, from, to] triples of closed metal inside the device.

const GREEN = { id: 'g', finish: 'green', name: 'Green Ground Screw' };

export const PARTS = {
  panel: {
    screws: [
      { id: 'breaker', finish: 'steel', name: 'Breaker Screw' },
      { id: 'neutral', finish: 'silver', name: 'Neutral Bar' },
      { ...GREEN, name: 'Ground Bar' },
    ],
    links: () => [],
  },

  switch: {
    screws: [
      { id: 'a', finish: 'brass', name: 'Upper Brass Screw' },
      { id: 'b', finish: 'brass', name: 'Lower Brass Screw' },
      GREEN,
    ],
    throws: true,
    links: ({ up }) => (up ? [['blade', 'a', 'b']] : []),
  },

  // The common is always connected to exactly one traveler.
  threeWay: {
    screws: [
      { id: 'com', finish: 'dark', name: 'Dark Common Screw' },
      { id: 't1', finish: 'brass', name: 'Upper Traveler Screw' },
      { id: 't2', finish: 'brass', name: 'Lower Traveler Screw' },
      GREEN,
    ],
    throws: true,
    links: ({ up }) => [['blade', 'com', up ? 't1' : 't2']],
  },

  // Two pairs, passed straight through or crossed over.
  fourWay: {
    screws: [
      { id: 'a1', finish: 'dark', name: 'Upper Dark Screw' },
      { id: 'a2', finish: 'dark', name: 'Lower Dark Screw' },
      { id: 'b1', finish: 'brass', name: 'Upper Brass Screw' },
      { id: 'b2', finish: 'brass', name: 'Lower Brass Screw' },
      GREEN,
    ],
    throws: true,
    links: ({ up }) => (up
      ? [['one', 'a1', 'b1'], ['two', 'a2', 'b2']]
      : [['one', 'a1', 'b2'], ['two', 'a2', 'b1']]),
  },

  light: {
    screws: [
      { id: 'hot', finish: 'brass', name: 'Brass Screw, To The Bulb Tip' },
      { id: 'neutral', finish: 'silver', name: 'Silver Screw, To The Threaded Shell' },
      GREEN,
    ],
    links: () => [],
  },

  // Each side is two screws joined by a small metal tab. The brass tab snaps off.
  outlet: {
    screws: [
      { id: 'hot1', finish: 'brass', name: 'Upper Brass Screw' },
      { id: 'hot2', finish: 'brass', name: 'Lower Brass Screw' },
      { id: 'neutral1', finish: 'silver', name: 'Upper Silver Screw' },
      { id: 'neutral2', finish: 'silver', name: 'Lower Silver Screw' },
      GREEN,
    ],
    tab: true,
    links: ({ split }) => [
      ['neutralTab', 'neutral1', 'neutral2'],
      ...(split ? [] : [['hotTab', 'hot1', 'hot2']]),
    ],
  },

  // LINE runs through the current sensor to the inside of the device, which then
  // feeds the face and LOAD. A trip opens all of it.
  gfci: {
    screws: [
      { id: 'lineHot', finish: 'brass', name: 'LINE Brass Screw' },
      { id: 'lineNeutral', finish: 'silver', name: 'LINE Silver Screw' },
      { id: 'loadHot', finish: 'brass', name: 'LOAD Brass Screw' },
      { id: 'loadNeutral', finish: 'silver', name: 'LOAD Silver Screw' },
      GREEN,
    ],
    links: ({ closed }) => (closed
      ? [
        ['sensorHot', 'lineHot', 'insideHot'], ['sensorNeutral', 'lineNeutral', 'insideNeutral'],
        ['loadHotContact', 'insideHot', 'loadHot'], ['loadNeutralContact', 'insideNeutral', 'loadNeutral'],
        ['faceHotContact', 'insideHot', 'faceHot'], ['faceNeutralContact', 'insideNeutral', 'faceNeutral'],
      ]
      : []),
  },
};
