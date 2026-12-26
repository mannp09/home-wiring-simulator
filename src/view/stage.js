// The 3D view of one job. It draws what it is told and reports what is under a
// point on screen; it never decides what a move means.

import * as THREE from '../../vendor/three/three.module.min.js';
import { makeStudio } from './scene/studio.js';
import { buildWall } from './scene/wall.js';
import { buildDevice } from './scene/devices.js';
import { LAMPS } from './scene/lamps.js';
import { Wires } from './scene/wires.js';
import { Rings, Spark, Tester } from './scene/effects.js';
import { Rig } from './scene/camera.js';
import { centerOf, looseSpot, spotOf, wallWidth } from './scene/layout.js';
import { endsOf, isEnd, screwsOf } from '../core/wiring.js';

const WIDE = { turn: -0.24, tilt: 0.1 };
const CLOSE = { turn: -0.13, tilt: 0.07 };
const HAND_Z = 1.7; // how far in front of the wall a held wire floats

export class Stage {
  /** @param onFrame called after each drawn frame, so page labels can follow */
  constructor(canvas, { still, onFrame }) {
    Object.assign(this, { canvas, still, onFrame, view: 'wall', visible: true, showing: null });
    const { renderer, scene } = makeStudio(canvas);
    Object.assign(this, { renderer, scene, rig: new Rig(), rings: new Rings(), spark: new Spark(), tester: new Tester() });
    scene.add(this.rings.group, this.spark.group, this.tester.group);
    this.ray = new THREE.Raycaster();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.wake();
    }).observe(canvas);
    document.addEventListener('visibilitychange', () => this.wake());
    this.resize();
  }

  // --------------------------------------------------------------- building

  load(job) {
    if (this.room) {
      this.scene.remove(this.room);
      this.room.traverse((node) => {
        node.geometry?.dispose();
        node.shadow?.dispose();
        if (!node.userData.ownMaterial) return;
        node.material.map?.dispose();
        node.material.dispose();
      });
    }
    this.job = job;
    this.room = new THREE.Group();
    this.room.add(buildWall(job));
    this.devices = Object.fromEntries(job.boxes.map((box) => {
      const device = buildDevice(job, box);
      device.group.position.set(...centerOf(job, box.id));
      this.room.add(device.group);
      return [box.id, device];
    }));
    this.lamps = Object.fromEntries(job.loads.map((load) => {
      const lamp = this.buildLamp(load);
      this.room.add(lamp.group);
      return [load.id, lamp];
    }));
    this.wires = new Wires(job);
    this.room.add(this.wires.group);
    this.scene.add(this.room);
    this.fresh = true;
  }

  buildLamp({ kind, box }) {
    const [x, y, z] = centerOf(this.job, box);
    if (kind === 'tableLamp') return LAMPS.tableLamp([x, y + 0.97, z + 1.2], [centerOf(this.job, 'lamp')[0], 0, 2.6]);
    if (kind === 'nightLight') return LAMPS.nightLight([x, y - 0.42, z + 1.2]);
    const lamp = LAMPS.bulb();
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    holder.add(lamp.group);
    return { ...lamp, group: holder };
  }

  /** Draws a settled state. `live` outlines live wires, `flow` shows current. */
  show(state, solution, { live, flow }) {
    this.showing = { state, solution };
    this.wires.speed = 1;
    this.wires.arrange(state.wiring, this.still || this.fresh);
    this.fresh = false;
    this.wires.energize(solution, { live, flow });
    for (const { id, part } of this.job.boxes) {
      const { screws, set } = this.devices[id];
      const powered = part === 'gfci' && solution.live(`${id}.faceHot`);
      set({ up: state.switches[id], split: state.tabs[id], closed: state.gfci[id]?.closed, powered, breaker: state.breaker });
      if (part === 'panel') continue;
      const used = new Set(Object.values(state.wiring));
      for (const [name, screw] of Object.entries(screws)) screw.userData.hook.visible = used.has(`${id}.${name}`);
    }
    for (const [id, lamp] of Object.entries(this.lamps)) lamp.set(Math.min(1, solution.loads[id].power));
    this.wake(true);
  }

  /** The instant of a short, before the breaker has moved. */
  surge(solution, place) {
    this.wires.energize(solution, { live: false, flow: true });
    this.wires.speed = 7;
    this.spark.fire(isEnd(place) ? this.gripOf(place).toArray() : spotOf(this.job, place));
    this.rig.shake = 0.1;
    this.wake();
  }

  // ----------------------------------------------------------------- views

  /** @param id a box id, or 'wall' for everything */
  look(id, jump = false) {
    this.view = id;
    const aspect = this.rig.camera.aspect;
    if (id === 'wall') {
      const width = wallWidth(this.job);
      // The near end looks bigger at this angle, so aim a little toward it.
      this.rig.look({ x: -width * 0.022, y: 5.95, z: 0, width: width * 1.05 + 1.2, height: 13.8 }, WIDE, this.still || jump);
    } else {
      const { part } = this.job.boxes.find((box) => box.id === id);
      const [x, y] = centerOf(this.job, id);
      // On a wide screen, lean toward the lamp so its light stays in the picture.
      const lampX = centerOf(this.job, this.job.boxes.some((box) => box.id === 'light') ? 'light' : 'lamp')[0];
      const lean = aspect > 1.2 && part !== 'panel' ? Math.max(-1.9, Math.min(1.9, (lampX - x) * 0.33)) : 0;
      const frame = { panel: { y, height: 8 }, light: { y: y - 1.5, height: 9.6 } }[part] ?? { y: y - 0.05, height: 7.1 };
      // Never let the empty room past the end of the wall take up the picture.
      const edge = Math.max(0, (wallWidth(this.job) - frame.height * aspect) / 2);
      this.rig.look({ x: Math.max(-edge, Math.min(edge, x + lean)), z: 0.6, width: 5, ...frame }, CLOSE, this.still || jump);
    }
    this.wake();
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas.parentElement;
    if (!width || !height) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(width, height, false);
    this.size = { width, height };
    this.rig.camera.aspect = width / height;
    this.rig.camera.updateProjectionMatrix();
    if (this.job) this.look(this.view, true);
    this.wake(true);
  }

  // -------------------------------------------------------------- positions

  /** Screen position of a world point, in pixels from the canvas corner. */
  project(position) {
    const point = (Array.isArray(position) ? new THREE.Vector3(...position) : position.clone()).project(this.rig.camera);
    return { x: ((point.x + 1) / 2) * this.size.width, y: ((1 - point.y) / 2) * this.size.height };
  }

  /** Pixels per scene unit at the front of the wall. */
  get scale() {
    const a = this.project([0, 5, 1]);
    const b = this.project([0, 6, 1]);
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  /** The point under the pointer on the plane where a held wire floats. */
  unproject(x, y) {
    this.aim(x, y);
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -HAND_Z);
    return this.ray.ray.intersectPlane(plane, new THREE.Vector3());
  }

  aim(x, y) {
    this.ray.setFromCamera(new THREE.Vector2((x / this.size.width) * 2 - 1, 1 - (y / this.size.height) * 2), this.rig.camera);
  }

  gripOf(end) {
    return this.wires.gripOf(end, new THREE.Vector3());
  }

  /** Where to aim for a screw, splice or wire end. */
  positionOf(place) {
    if (!isEnd(place)) return new THREE.Vector3(...spotOf(this.job, place));
    return this.showing.state.wiring[place] ? this.gripOf(place) : new THREE.Vector3(...looseSpot(this.job, place));
  }

  /** Everything that can start a move: wire ends, and screws with nothing on them. */
  handles() {
    const used = new Set(Object.values(this.showing.state.wiring));
    const screws = this.job.boxes.filter(({ part }) => part !== 'panel').flatMap(({ id }) => screwsOf(this.job, id));
    return [...endsOf(this.job), ...screws.filter((screw) => !used.has(screw))];
  }

  nearest(places, x, y, reach) {
    let best = null;
    for (const place of places) {
      const at = this.project(this.positionOf(place));
      const distance = Math.hypot(at.x - x, at.y - y);
      if (distance < reach && (!best || distance < best.distance)) best = { place, distance };
    }
    return best?.place ?? null;
  }

  /** The switch, breaker, tab or button under the pointer. */
  deviceAt(x, y, reach) {
    this.aim(x, y);
    const all = Object.values(this.devices).flatMap(({ hits, group }) => hits.map((hit) => ({ ...hit, group })));
    const direct = all.find(({ meshes }) => this.ray.intersectObjects(meshes, true).length > 0);
    if (direct) return direct.action;
    const near = all.filter(({ small }) => small).map((hit) => {
      const at = this.project(new THREE.Vector3(...hit.spot).add(hit.group.position));
      return { action: hit.action, distance: Math.hypot(at.x - x, at.y - y) };
    }).sort((a, b) => a.distance - b.distance)[0];
    return near && near.distance < Math.min(reach, this.scale * 0.16) ? near.action : null;
  }

  positionOfAction({ type, box = 'panel' }) {
    const { hits, group } = this.devices[box];
    return new THREE.Vector3(...hits.find(({ action }) => action.type === type).spot).add(group.position);
  }

  /** What the tester would touch at this point of the screen. */
  probeAt(x, y, reach) {
    let best = null;
    const consider = (place, position) => {
      const at = this.project(position);
      const distance = Math.hypot(at.x - x, at.y - y);
      if (distance < reach && (!best || distance < best.distance)) best = { place, distance, position: position.clone() };
    };
    for (const { place, position } of this.wires.probes()) consider(place, position);
    for (const { id } of this.job.boxes) for (const screw of screwsOf(this.job, id)) consider(screw, new THREE.Vector3(...spotOf(this.job, screw)));
    return best;
  }

  // ------------------------------------------------------------ the helpers

  hold(end, position) {
    this.wires.hold(end, position.toArray());
    this.wake(true);
  }

  /** Lets go of a held wire without a move: it glides back to where it was. */
  drop() {
    this.wires.arrange(this.wires.wiring, this.still);
    this.wake(true);
  }

  ring(places, strong) {
    this.rings.show(places.map((place) => ({ position: this.positionOf(place).toArray(), strong: place === strong })));
    this.wake();
  }

  probe(position, live) {
    this.tester.show(position, live);
    this.wake();
  }

  push(box, button) {
    this.devices[box].push(button);
    this.wake();
  }

  // ---------------------------------------------------------------- drawing

  /** Asks for a frame. `shadows` redraws them too, which only moving parts need. */
  wake(shadows = false) {
    if (shadows) this.renderer.shadowMap.needsUpdate = true;
    if (this.waiting || !this.visible || document.hidden || !this.showing) return;
    this.waiting = true;
    requestAnimationFrame((now) => this.frame(now));
  }

  frame(now) {
    this.waiting = false;
    const seconds = Math.min(0.05, (now - (this.last ?? now)) / 1000);
    this.last = now;
    const { still } = this;
    const parts = [...Object.values(this.devices), ...Object.values(this.lamps)].map((part) => part.tick(still ? 9 : seconds)).some(Boolean);
    const wires = this.wires.tick(seconds, still);
    if (parts || wires.moving) this.renderer.shadowMap.needsUpdate = true;
    const busy = [
      parts, wires.moving, wires.flowing, this.rig.tick(seconds, still), this.rings.tick(still ? 0 : seconds) && !still,
      this.spark.tick(seconds), this.tester.tick(seconds, still) && !still,
    ].some(Boolean);
    this.renderer.render(this.scene, this.rig.camera);
    this.onFrame();
    if (busy) this.wake();
    else this.last = undefined;
  }
}
