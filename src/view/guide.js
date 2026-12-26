// The card beside the wall: what to do, what is done, and what comes next.

import { $, make } from './dom.js';

export function showGuide(job, goals, { solved, next }) {
  $('job-title').textContent = job.title;
  $('job-text').textContent = solved ? job.learned : job.brief;
  $('goals').replaceChildren(...goals.map(({ text, met }) => {
    const item = make('li', { className: met ? 'met' : '' }, text);
    item.setAttribute('aria-label', `${text}: ${met ? 'done' : 'not yet'}`);
    return item;
  }));
  $('show-me').textContent = job.fault ? 'Show The Fix' : 'Show Me';
  $('show-me').hidden = solved;
  $('next').hidden = !solved || !next;
  if (next) $('next').textContent = `Next: ${next.tab}`;
}
