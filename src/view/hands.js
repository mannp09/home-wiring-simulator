// Mouse, touch and pen on the 3D view. Turns them into picks, moves, presses,
// looks around the wall, or tester readings.

import { isEnd } from '../core/wiring.js';

const SLOP = 5; // pixels a tap may wander
const FINGER = { mouse: 24, touch: 34, pen: 28 };
const MIN_SCALE = 27; // below this many pixels per unit, screws are too close to tell apart

export class Hands {
  /** @param app says what can be picked and carries the moves out */
  constructor(stage, app) {
    Object.assign(this, { stage, app, press: null });
    const { canvas } = stage;
    canvas.addEventListener('pointerdown', (event) => this.down(event));
    canvas.addEventListener('pointermove', (event) => this.move(event));
    canvas.addEventListener('pointerup', (event) => this.up(event));
    canvas.addEventListener('pointercancel', () => this.cancel());
    canvas.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'mouse' && !this.press) this.leave();
    });
    // A finger on a wire drags the wire. A finger anywhere else still scrolls the page.
    canvas.addEventListener('touchstart', (event) => {
      const [x, y] = this.at(event.touches[0]);
      if (app.testing || this.wireAt(x, y, FINGER.touch)) event.preventDefault();
    }, { passive: false });
    canvas.addEventListener('wheel', (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      stage.rig.zoom(Math.exp(event.deltaY * 0.004));
      stage.wake();
    }, { passive: false });
  }

  at({ clientX, clientY }) {
    const { left, top } = this.stage.canvas.getBoundingClientRect();
    return [clientX - left, clientY - top];
  }

  wireAt(x, y, reach) {
    if (this.stage.scale < MIN_SCALE) return null;
    // Once something is picked, the places it can go come first.
    return this.stage.nearest(this.app.targets, x, y, reach) ?? this.stage.nearest(this.stage.handles(), x, y, reach);
  }

  down(event) {
    if (event.button !== 0 || this.press) return;
    const { stage, app } = this;
    const [x, y] = this.at(event);
    const reach = FINGER[event.pointerType] ?? FINGER.mouse;
    stage.canvas.setPointerCapture(event.pointerId);
    this.press = { id: event.pointerId, x, y, lastX: x, lastY: y, reach, touch: event.pointerType === 'touch', moved: false };
    if (app.testing) {
      this.test(x, y);
      this.press.device = stage.deviceAt(x, y, reach);
      return;
    }
    this.press.place = this.wireAt(x, y, reach);
    this.press.device = this.press.place ? null : stage.deviceAt(x, y, reach);
  }

  move(event) {
    const [x, y] = this.at(event);
    const { press, stage, app } = this;
    if (!press) {
      if (event.pointerType === 'mouse') this.hover(x, y);
      return;
    }
    if (event.pointerId !== press.id) return;
    if (Math.hypot(x - press.x, y - press.y) > SLOP) press.moved = true;
    if (!press.moved) return;
    if (app.testing) {
      this.test(x, y);
    } else if (press.place && isEnd(press.place)) {
      this.carry(x, y);
    } else if (!press.place) {
      stage.rig.orbit((x - press.lastX) * 0.004, press.touch ? 0 : (y - press.lastY) * 0.003);
      stage.wake();
    }
    press.lastX = x;
    press.lastY = y;
  }

  // The held end follows the pointer and jumps to a valid target when close.
  carry(x, y) {
    const { press, stage, app } = this;
    if (!press.holding) {
      press.holding = true;
      app.pick(press.place);
      stage.canvas.parentElement.classList.add('holding');
      app.tip(null);
    }
    press.target = stage.nearest(app.targets, x, y, press.reach + 12);
    stage.hold(press.place, press.target ? stage.positionOf(press.target) : stage.unproject(x, y));
    stage.ring(app.targets, press.target);
  }

  up(event) {
    const { press, stage, app } = this;
    if (!press || event.pointerId !== press.id) return;
    this.press = null;
    stage.canvas.parentElement.classList.remove('holding');
    if (press.holding) {
      app.pick(null);
      if (press.target) app.join(press.place, press.target);
      else app.letGo(press.place);
      return;
    }
    if (press.moved) return;
    if (press.device) app.press(press.device);
    else if (app.testing) return;
    else if (press.place) app.tap(press.place);
    else if (stage.scale < MIN_SCALE) app.lookAt(this.boxAt(press.x));
    else app.pick(null);
  }

  cancel() {
    if (this.press?.holding) this.stage.drop();
    this.press = null;
    this.stage.canvas.parentElement.classList.remove('holding');
    this.app.pick(null);
  }

  boxAt(x) {
    return this.app.job.boxes.map(({ id }) => ({ id, gap: Math.abs(this.stage.project(this.stage.devices[id].group.position).x - x) }))
      .sort((a, b) => a.gap - b.gap)[0].id;
  }

  hover(x, y) {
    const { stage, app } = this;
    if (app.testing) {
      this.test(x, y);
      return;
    }
    const place = this.wireAt(x, y, FINGER.mouse);
    const device = place ? null : stage.deviceAt(x, y, FINGER.mouse);
    stage.canvas.parentElement.classList.toggle('on-wire', Boolean(place));
    stage.canvas.parentElement.classList.toggle('on-device', Boolean(device));
    app.tip(place, x, y);
  }

  test(x, y) {
    const { stage, app } = this;
    const found = stage.probeAt(x, y, 30);
    app.reading(found?.place ?? null, x, y);
    stage.probe(found?.position ?? stage.unproject(x, y), found ? app.isLive(found.place) : false);
  }

  leave() {
    this.app.tip(null);
    this.stage.probe(null);
    this.stage.canvas.parentElement.classList.remove('on-wire', 'on-device');
  }
}
