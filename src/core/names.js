// Plain names for wire ends, screws and splices.

import { PARTS } from './parts.js';
import { boxOf, isEnd, isSplice, wiresOf } from './wiring.js';

const COLOR = { black: 'Black', red: 'Red', white: 'White' };

export function nameOf(job, place) {
  const box = boxOf(place);
  if (isSplice(place)) return 'Wire Nut';
  if (!isEnd(place)) {
    const { part } = job.boxes.find(({ id }) => id === box);
    return PARTS[part].screws.find(({ id }) => place === `${box}.${id}`).name;
  }
  const wire = wiresOf(job).find(({ ends }) => ends.includes(place));
  if (!wire.cable) return `Short ${COLOR[wire.color]} Jumper`;
  const { from, to } = job.cables.find(({ id }) => id === wire.cable);
  const other = job.boxes.find(({ id }) => id === (box === from ? to : from));
  const color = wire.taped ? 'Taped White' : COLOR[wire.color];
  return `${color} ${box === from ? 'To' : 'From'} ${other.name}`;
}
