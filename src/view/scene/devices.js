// The devices. Each builder returns { group, screws, hits, set } where `screws`
// maps screw ids to their meshes, `hits` lists things that can be pressed, and
// `set` moves the device toward a state. Moving parts ease in `tick`.

import * as THREE from '../../../vendor/three/three.module.min.js';
import { lettering, MATERIALS } from './materials.js';
import { block, lathe, openBox, place, rod, roundedRect, screw, solid } from './shapes.js';
import { BOX, PANEL, screwSpot } from './layout.js';
import { PARTS } from '../../core/parts.js';

const LIFT = 0.35; // devices sit a little high, which leaves room below for wire nuts

const label = (text, w, h, options) => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lettering(text, options));
  mesh.userData.ownMaterial = true;
  return mesh;
};

/** A value that glides to its goal. Returns true while it is still moving. */
export class Glide {
  constructor(value, rate, apply) {
    Object.assign(this, { value, goal: value, rate, apply });
    apply(value);
  }

  tick(seconds) {
    if (this.value === this.goal) return false;
    const next = this.goal + (this.value - this.goal) * Math.exp(-this.rate * seconds);
    this.value = Math.abs(next - this.goal) < 0.001 ? this.goal : next;
    this.apply(this.value);
    return true;
  }
}

function blueBox() {
  const group = openBox(BOX.width, BOX.height, BOX.depth, 0.13, MATERIALS.blueBox, MATERIALS.blueInside);
  for (const side of [-1, 1]) {
    group.add(place(block(1, 0.2, 0.62, 0.06, MATERIALS.blueBox), side * 1.15, BOX.height / 2 + 0.05, -0.25));
  }
  // The two nails that hold it to the stud.
  for (const y of [1.55, -1.55]) {
    const nail = rod(0.05, 1.1, MATERIALS.steel, 12);
    nail.rotation.z = Math.PI / 2;
    const sleeve = rod(0.13, 0.42, MATERIALS.blueBox, 18);
    sleeve.rotation.z = Math.PI / 2;
    const head = rod(0.1, 0.05, MATERIALS.steel, 16);
    head.rotation.z = Math.PI / 2;
    group.add(place(nail, -2.3, y, 0.35), place(sleeve, -2.2, y, 0.35), place(head, 2.02, y, 0.35));
  }
  return group;
}

function screwsFor(job, box) {
  const group = new THREE.Group();
  const screws = {};
  for (const { id, finish } of PARTS[box.part].screws) {
    const [x, y, z] = screwSpot(job, box.id, id);
    screws[id] = place(screw(finish, Math.sign(x)), x, y, z);
    group.add(screws[id]);
  }
  return { group, screws };
}

// The metal strap every switch and outlet is mounted on.
function strap() {
  const shape = roundedRect(new THREE.Shape(), 1.02, 3.3, 0.22);
  for (const y of [1.42, -1.42]) shape.holes.push(new THREE.Path().absellipse(0, y, 0.17, 0.08, 0, Math.PI * 2));
  const mesh = solid(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 12 }), MATERIALS.steel);
  return place(mesh, 0, LIFT, 0.93);
}

const housing = () => place(block(1.5, 2.45, 1, 0.12, MATERIALS.body), 0, LIFT, 0.4);

function toggleSwitch(job, box) {
  const { group, screws } = screwsFor(job, box);
  group.add(strap(), housing(), place(block(0.86, 1.5, 0.2, 0.09, MATERIALS.white), 0, LIFT, 1.04));
  const well = place(block(0.44, 0.92, 0.06, 0.03, MATERIALS.slot), 0, LIFT, 1.13);
  const pivot = place(new THREE.Group(), 0, LIFT, 1.02);
  const lever = lathe([[0, 0.86], [0.12, 0.85], [0.165, 0.81], [0.18, 0.74], [0.155, 0.1], [0.155, 0], [0, 0]], MATERIALS.white, 32);
  lever.rotation.x = Math.PI / 2;
  lever.scale.set(1, 1, 1.25);
  pivot.add(lever);
  group.add(well, pivot);
  // Only a single-pole switch has an on and an off to print.
  if (box.part === 'switch') {
    const print = { size: 66, color: '#6e6e73' };
    group.add(place(label('ON', 0.34, 0.13, print), 0, LIFT + 0.61, 1.146), place(label('OFF', 0.34, 0.13, print), 0, LIFT - 0.61, 1.146));
  }
  const throwTo = new Glide(0.42, 26, (angle) => { pivot.rotation.x = angle; });
  return {
    group, screws, hits: [{ action: { type: 'flip', box: box.id }, spot: [0, LIFT, 1.6], meshes: [lever, well] }],
    set: ({ up }) => { throwTo.goal = up ? -0.42 : 0.42; }, tick: (s) => throwTo.tick(s),
  };
}

function slots(group, y, z) {
  group.add(
    place(block(0.085, 0.36, 0.04, 0.02, MATERIALS.slot), -0.2, y + 0.08, z),
    place(block(0.085, 0.27, 0.04, 0.02, MATERIALS.slot), 0.2, y + 0.08, z),
  );
  const ground = rod(0.095, 0.04, MATERIALS.slot, 20);
  ground.rotation.x = Math.PI / 2;
  group.add(place(ground, 0, y - 0.24, z));
}

function outlet(job, box) {
  const { group, screws } = screwsFor(job, box);
  group.add(strap(), housing(), place(block(0.9, 2.2, 0.12, 0.05, MATERIALS.white), 0, LIFT, 1));
  for (const y of [0.62, -0.62]) {
    const face = new THREE.Shape();
    face.absarc(0, 0, 0.6, -0.95, 0.95);
    face.absarc(0, 0, 0.6, Math.PI - 0.95, Math.PI + 0.95);
    const mesh = solid(new THREE.ExtrudeGeometry(face, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 4, curveSegments: 24 }), MATERIALS.white);
    group.add(place(mesh, 0, LIFT + y, 1.02));
    slots(group, LIFT + y, 1.19);
  }
  // The brass tab between the two hot screws, and its silver twin.
  const side = Math.sign(screwSpot(job, box.id, 'hot1')[0]);
  const middle = (screwSpot(job, box.id, 'hot1')[1] + screwSpot(job, box.id, 'hot2')[1]) / 2;
  const tab = block(0.2, 0.86, 0.06, 0.025, MATERIALS.brassPlate);
  group.add(place(block(0.2, 0.86, 0.06, 0.025, MATERIALS.silverPlate), -side * 1.02, middle, 0.58));
  group.add(tab);
  const snap = new Glide(0, 7, (t) => {
    tab.position.set(side * (1.02 + t * 0.5), middle - t * t * 3, 0.58 + t * 0.9);
    tab.rotation.set(t * 2, 0, side * -t * 2.4);
    tab.visible = t < 0.97;
  });
  return {
    group, screws, hits: [{ action: { type: 'tab', box: box.id }, spot: [side * 1.02, middle, 0.62], meshes: [tab], small: true }],
    set: ({ split }) => { snap.goal = split ? 1 : 0; }, tick: (s) => snap.tick(s),
  };
}

function gfci(job, box) {
  const { group, screws } = screwsFor(job, box);
  group.add(strap(), housing(), place(block(1.3, 2.62, 0.3, 0.1, MATERIALS.white), 0, LIFT, 1.08));
  slots(group, LIFT + 0.82, 1.22);
  slots(group, LIFT - 0.78, 1.22);
  const button = (y, material, text, color) => {
    const cap = place(block(0.84, 0.2, 0.14, 0.05, material), 0, LIFT + y, 1.24);
    cap.add(place(label(text, 0.56, 0.21, { size: 62, color }), 0, 0, 0.075));
    group.add(cap);
    return cap;
  };
  const test = button(0.14, MATERIALS.breaker, 'TEST', '#ffffff');
  const reset = button(-0.14, new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.4 }), 'RESET', '#ffffff');
  const led = place(solid(new THREE.SphereGeometry(0.045, 16, 12), new THREE.MeshStandardMaterial({ color: 0x1c3a22, emissive: 0x30d158, emissiveIntensity: 0 }), false), 0.53, LIFT - 0.42, 1.235);
  group.add(led);
  for (const [text, y] of [['LINE', 1.42], ['LOAD', 0.33]]) {
    for (const side of [-1, 1]) {
      const tag = block(0.6, 0.24, 0.04, 0.04, text === 'LINE' ? MATERIALS.white : MATERIALS.tape);
      tag.add(place(label(text, 0.56, 0.21, { size: 66 }), 0, 0, 0.022));
      group.add(place(tag, side * 1.08, y, 0.66));
    }
  }
  const press = { test: new Glide(0, 18, (t) => { test.position.z = 1.24 - t * 0.09; }), reset: new Glide(0, 18, (t) => { reset.position.z = 1.24 + t * 0.07; }) };
  return {
    group, screws,
    hits: [
      { action: { type: 'test', box: box.id }, spot: [0, LIFT + 0.14, 1.32], meshes: [test], small: true },
      { action: { type: 'reset', box: box.id }, spot: [0, LIFT - 0.14, 1.32], meshes: [reset], small: true },
    ],
    // A tripped GFCI lets its reset button stand proud.
    set: ({ closed, powered }) => {
      press.reset.goal = closed ? 0 : 1;
      led.material.emissiveIntensity = closed && powered ? 2.4 : 0;
    },
    push: (name) => { press[name].value = 1; if (name === 'test') press.test.goal = 0; },
    tick: (s) => [press.test.tick(s), press.reset.tick(s)].some(Boolean),
  };
}

function lampholder(job, box) {
  const { group, screws } = screwsFor(job, box);
  group.add(place(lathe([[0, 1.75], [0.5, 1.75], [0.62, 1.66], [0.66, 1.5], [0.66, -0.3], [0.6, -0.34], [0.6, -0.42], [0.66, -0.46], [0.66, -0.62], [0.6, -0.66], [0.6, -0.74], [0.66, -0.78], [0.78, -1.2], [0.78, -2.95], [0.74, -3.04], [0.6, -3.06], [0.6, -2.6], [0, -2.6]], MATERIALS.porcelain), 0, 0, 0.08));
  return { group, screws, hits: [], set() {}, tick: () => false };
}

function panel(job, box) {
  const group = openBox(PANEL.width, PANEL.height, BOX.depth, 0.12, MATERIALS.tub, MATERIALS.tubInside);
  const screws = {};
  const bar = (y, count, material, id, spare) => {
    group.add(place(block(0.42, count * 0.42 + 0.2, 0.3, 0.05, material), 1.02, y, 0.32));
    const [, taken] = screwSpot(job, box.id, id);
    for (let i = 0; i < count; i++) {
      const at = y + ((count - 1) / 2 - i) * 0.42;
      const used = Math.abs(at - taken) < 0.03;
      const mesh = place(screw(used && id === 'g' ? 'green' : spare), 1.02, at, 0.5);
      if (used) screws[id] = mesh;
      group.add(mesh);
    }
  };
  bar(0.6, 5, MATERIALS.silver, 'neutral', 'silver');
  bar(-1.5, 3, MATERIALS.silver, 'g', 'silver');
  group.add(place(block(0.22, 0.9, 0.08, 0.03, MATERIALS.steel), 1.02, -0.62, 0.22)); // the bonding strap

  group.add(place(block(0.5, 5, 0.12, 0.05, MATERIALS.steel), -1.1, -0.1, -0.35));
  for (const y of [1.62, -0.52, -1.59]) group.add(place(block(1.75, 0.96, 0.6, 0.07, MATERIALS.tubInside), -1, y, 0.12));
  const body = place(block(1.75, 0.98, 0.95, 0.08, MATERIALS.breaker), -1, 0.55, 0.3);
  const well = place(block(0.86, 0.46, 0.05, 0.03, MATERIALS.slot), -1.02, 0.55, 0.78);
  const handle = new THREE.Group();
  handle.add(place(block(0.32, 0.36, 0.42, 0.07, MATERIALS.white), 0, 0, 0.12), place(label('15', 0.3, 0.2, { size: 88, width: 144 }), 0, 0, 0.335));
  const flag = place(solid(new THREE.BoxGeometry(0.16, 0.34, 0.03), new THREE.MeshStandardMaterial({ color: 0xff453a, emissive: 0xff453a, emissiveIntensity: 0.7 }), false), -1.02, 0.55, 0.81);
  screws.breaker = place(screw('steel', 1), ...screwSpot(job, box.id, 'breaker'));
  group.add(body, well, handle, flag, screws.breaker);
  group.add(place(label('ON', 0.34, 0.13, { size: 64, color: '#ffffff' }), -1.27, 0.93, 0.78), place(label('OFF', 0.34, 0.13, { size: 64, color: '#ffffff' }), -0.77, 0.93, 0.78));
  const slide = new Glide(-0.24, 24, (x) => { handle.position.set(-1.02 + x, 0.55, 0.82); });
  return {
    group, screws, hits: [{ action: { type: 'breaker' }, spot: [-1.02, 0.55, 1.1], meshes: [body, well, ...handle.children] }],
    set: ({ breaker }) => {
      slide.goal = { on: -0.24, off: 0.24, tripped: 0.02 }[breaker];
      flag.visible = breaker === 'tripped';
    },
    tick: (s) => slide.tick(s),
  };
}

const BUILDERS = { panel, switch: toggleSwitch, threeWay: toggleSwitch, fourWay: toggleSwitch, light: lampholder, outlet, gfci };

export function buildDevice(job, box) {
  const device = BUILDERS[box.part](job, box);
  if (box.part !== 'panel') device.group.add(blueBox());
  return device;
}
