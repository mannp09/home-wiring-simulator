// Picking what to work on: guided jobs or hidden faults.

import { $, make } from './dom.js';

export class Menu {
  /** @param modes [{ name, jobs }] */
  constructor(modes, done, onOpen) {
    Object.assign(this, { modes, done, onOpen });
    $('jobs').onchange = ({ target }) => onOpen(this.jobs[target.selectedIndex]);
  }

  show(current) {
    const mode = this.modes.find(({ jobs }) => jobs.includes(current));
    this.jobs = mode.jobs;
    $('modes').replaceChildren(...this.modes.map((one) => this.button(one.name, one === mode, () => {
      if (one !== mode) this.onOpen(one.jobs.find(({ id }) => !this.done.has(id)) ?? one.jobs[0]);
    })));
    $('tabs').replaceChildren(...mode.jobs.map((job) => {
      const button = this.button(job.tab, job === current, () => this.onOpen(job));
      button.classList.toggle('done', this.done.has(job.id));
      if (this.done.has(job.id)) button.setAttribute('aria-label', `${job.tab}, finished`);
      return button;
    }));
    $('jobs').replaceChildren(...mode.jobs.map((job, i) => new Option(`${i + 1}. ${job.tab}${this.done.has(job.id) ? ' \u2713' : ''}`, job.id, false, job === current)));
  }

  button(name, pressed, onclick) {
    const button = make('button', { type: 'button', onclick }, name);
    button.setAttribute('aria-pressed', String(pressed));
    return button;
  }
}
