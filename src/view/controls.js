// The row of buttons under the wall: breaker, switches, tab, Test, Reset, leak.

import { PARTS } from '../core/parts.js';
import { make } from './dom.js';

const MAX_LEAK = 30;

export class Controls {
  constructor(host, onAction) {
    Object.assign(this, { host, onAction });
  }

  load(job) {
    this.items = [this.device({ type: 'breaker' })];
    for (const { id, part } of job.boxes) {
      if (PARTS[part].throws) this.items.push(this.device({ type: 'flip', box: id }));
      if (PARTS[part].tab && job.answerTabs) this.items.push(this.plain({ type: 'tab', box: id }));
      if (part === 'gfci') this.items.push(this.plain({ type: 'test', box: id }), this.plain({ type: 'reset', box: id }));
    }
    if (job.leak && !job.fault) this.items.push(this.leak());
    this.host.replaceChildren(...this.items.map(({ node }) => node));
  }

  device(action) {
    const text = make('span');
    const node = make('button', { type: 'button', className: 'pill device', onclick: () => this.onAction(action) }, make('i'), text);
    return { action, node, text };
  }

  plain(action) {
    const node = make('button', { type: 'button', className: 'pill plain', onclick: () => this.onAction(action) });
    return { action, node };
  }

  leak() {
    const input = make('input', { type: 'range', min: 0, max: MAX_LEAK, step: 1, value: 0 });
    const output = make('output');
    input.addEventListener('input', () => this.onAction({ type: 'leak', milliamps: Number(input.value) }));
    return { action: { type: 'leak' }, node: make('label', { className: 'leak' }, 'Leak', input, output), input, output };
  }

  /** @param nameOf turns an action into its label */
  show(state, nameOf) {
    for (const { action, node, text, input, output } of this.items) {
      if (action.type === 'leak') {
        input.value = state.leak;
        output.textContent = `${state.leak} mA`;
        input.setAttribute('aria-valuetext', `${state.leak} milliamps`);
        continue;
      }
      (text ?? node).textContent = nameOf(action);
      const up = action.type === 'flip' ? state.switches[action.box] : state.breaker === 'on';
      node.classList.toggle('up', up && action.type !== 'reset');
      node.classList.toggle('trip', action.type === 'breaker' && state.breaker === 'tripped');
      const calling = (action.type === 'breaker' && state.breaker === 'tripped') || (action.type === 'reset' && !state.gfci[action.box].closed);
      node.classList.toggle('call', calling);
    }
  }
}
