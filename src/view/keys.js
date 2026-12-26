// A real button on top of every wire end, screw and switch, so the wall works
// from a keyboard and reads out loud. Without 3D they become a plain list.

import { boxOf } from '../core/wiring.js';
import { make } from './dom.js';

export class Keys {
  constructor(host, { stage, onPress, onRemove, onFocus }) {
    Object.assign(this, { host, stage, items: [] });
    host.addEventListener('click', (event) => {
      const item = this.itemOf(event.target);
      if (item) onPress(item.what);
    });
    host.addEventListener('keydown', (event) => {
      const item = this.itemOf(event.target);
      if (!item?.place || !['Delete', 'Backspace'].includes(event.key)) return;
      event.preventDefault();
      onRemove(item.place);
    });
    host.addEventListener('focusin', (event) => {
      const item = this.itemOf(event.target);
      if (item && event.target.matches(':focus-visible')) onFocus(item.box);
    });
  }

  itemOf(target) {
    return this.items.find(({ button }) => button === target.closest('button'));
  }

  /** @param entries [{ what, label, picked }], where `what` is a place or an action */
  show(job, entries) {
    // Keep buttons that are still needed, so focus is not lost after each move.
    const old = new Map(this.items.map((item) => [item.key, item]));
    const order = job.boxes.map(({ id }) => id);
    this.items = entries.map(({ what, label, picked }) => {
      const place = typeof what === 'string' ? what : null;
      const key = `${job.id} ${place ?? `${what.type} ${what.box}`}`;
      const button = old.get(key)?.button ?? make('button', { type: 'button' });
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-pressed', String(Boolean(picked)));
      if (!this.stage) button.textContent = label;
      return { key, what, place, button, box: place ? boxOf(place) : what.box ?? 'panel' };
    }).sort((a, b) => order.indexOf(a.box) - order.indexOf(b.box));
    const buttons = this.items.map(({ button }) => button);
    if (buttons.some((button, i) => this.host.children[i] !== button) || this.host.children.length !== buttons.length) {
      const focused = document.activeElement;
      const lost = [...old.values()].find(({ button }) => button === focused);
      this.host.replaceChildren(...buttons);
      // A screw that just took a wire has no button any more: stay in the same box.
      const heir = lost && (this.items.find(({ button }) => button === focused) ?? this.items.find(({ box, place }) => place && box === lost.box));
      heir?.button.focus({ preventScroll: true });
    }
    this.follow();
  }

  /** Moves every button over the thing it stands for. */
  follow() {
    if (!this.stage) return;
    for (const { button, what, place } of this.items) {
      const { x, y } = this.stage.project(place ? this.stage.positionOf(place) : this.stage.positionOfAction(what));
      button.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }
}
