// Every conductor in the wall: cables, wire ends, wire nuts, the glow on live
// wires and the dots that stand for current.

import * as THREE from '../../../vendor/three/three.module.min.js';
import { boxOf, endsOf, isSplice, panelWiring, wiresOf } from '../../core/wiring.js';
import { insulation, MATERIALS } from './materials.js';
import { Glide } from './devices.js';
import { lathe, solid } from './shapes.js';
import { sample, Strand } from './strand.js';
import { bareTail, cablePath, centerOf, groundNut, laneOffsets, looseSpot, screwSpot, spotOf, TAIL_POINTS, tailPath } from './layout.js';

const PER = 6; // samples between control points
const RADIUS = 0.088;
const STRIP = 0.34; // bare copper at the tip
const GLIDE_SECONDS = 0.42;
const DOT_GAP = 0.7;
const DOT_SPEED = 2.6;
const MAX_DOTS = 1400;
const SHOWN_AMPS = 0.0008; // anything less is rounding, not current

const ease = (t) => 1 - (1 - t) ** 3;
const matrix = new THREE.Matrix4();
const spot = new THREE.Vector3();

// Draws the back faces a little outside the wire, which reads as a bright edge.
const liveMaterial = new THREE.MeshBasicMaterial({ color: 0xffa51f, side: THREE.BackSide, toneMapped: false });
liveMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.05;');
};

export class Wires {
  constructor(job) {
    this.job = job;
    this.group = new THREE.Group();
    this.wiring = {};
    this.phase = 0;
    this.speed = 1;
    this.runs = wiresOf(job).map((wire) => this.makeRun(wire));
    this.bare = job.cables.map((cable) => this.makeBare(cable));
    for (const cable of job.cables) this.group.add(jacket(job, cable));
    for (const { id, part } of job.boxes) if (part !== 'panel') this.makeGroundNut(id);
    this.nuts = new Map();
    const dot = new THREE.MeshBasicMaterial({ color: 0xffd860, toneMapped: false });
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.088, 14, 10), dot, MAX_DOTS);
    this.dots.count = 0;
    this.dots.frustumCulled = false;
    this.group.add(this.dots);
  }

  makeRun(wire) {
    const controls = (wire.cable ? 2 * TAIL_POINTS + this.cableOf(wire).middle.length : 2 * TAIL_POINTS - 1);
    const strand = new Strand((controls - 1) * PER + 1, RADIUS, insulation(wire.color));
    strand.mesh.userData.ownMaterial = true;
    const live = new THREE.Mesh(strand.mesh.geometry, liveMaterial);
    live.frustumCulled = false;
    live.visible = false;
    const tips = wire.ends.map(() => new Strand(8, RADIUS * 0.66, MATERIALS.copper));
    const bands = wire.taped ? wire.ends.map(() => new Strand(8, RADIUS * 1.16, MATERIALS.breaker)) : [];
    this.group.add(strand.mesh, live, ...[...tips, ...bands].map(({ mesh }) => mesh));
    return { wire, strand, live, tips, bands, target: null, from: null, clock: 1, amps: 0 };
  }

  cableOf(wire) {
    const cable = this.job.cables.find(({ id }) => id === wire.cable);
    return { cable, middle: cablePath(this.job, cable, laneOffsets(cable)[wire.color]).slice(1, -1) };
  }

  makeBare(cable) {
    const { job } = this;
    const path = [
      ...bareTail(job, cable, cable.from).reverse(),
      ...cablePath(job, cable, laneOffsets(cable).bare).slice(1, -1),
      ...bareTail(job, cable, cable.to),
    ];
    const strand = new Strand((path.length - 1) * PER + 1, 0.062, MATERIALS.copper);
    strand.shape(sample(path, PER));
    this.group.add(strand.mesh);
    return { id: `${cable.id}.bare`, strand, amps: 0 };
  }

  makeGroundNut(boxId) {
    const [cx, cy, cz] = centerOf(this.job, boxId);
    const [x, y, z] = groundNut(this.job, boxId);
    const [sx, sy, sz] = screwSpot(this.job, boxId, 'g');
    const out = Math.sign(sx);
    const nut = wireNut(MATERIALS.groundNut);
    nut.position.set(cx + x, cy + y, cz + z);
    const tail = new Strand(5 * PER + 1, 0.062, MATERIALS.copper);
    tail.shape(sample([[x, y + 0.1, z], [x + out * 0.1, y + 0.55, z + 0.1], [out * 1.25, y + 0.75, z + 0.35], [out * 1.55, sy - 0.25, sz - 0.4], [out * 1.35, sy, sz - 0.02], [sx, sy, sz]].map(([a, b, c]) => [cx + a, cy + b, cz + c]), PER));
    this.group.add(nut, tail.mesh);
  }

  // ------------------------------------------------------------- positions

  placeOf(end) {
    return boxOf(end) === 'panel' ? panelWiring(this.job)[end] : this.wiring[end];
  }

  samplesFor(wire, held) {
    const [first, second] = wire.ends.map((end) => {
      const place = held?.end === end ? null : this.placeOf(end);
      const free = place ? null : held?.end === end ? held.position : looseSpot(this.job, end);
      const seat = place && isSplice(place) ? this.membersOf(place).indexOf(end) : 0;
      return tailPath(this.job, end, place, free, seat);
    });
    const middle = wire.cable ? this.cableOf(wire).middle : [];
    return sample([...first.reverse(), ...middle, ...(wire.cable ? second : second.slice(1))], PER);
  }

  membersOf(place) {
    return endsOf(this.job).filter((end) => this.wiring[end] === place);
  }

  /** Moves every wire to where `wiring` says it is. */
  arrange(wiring, still) {
    this.wiring = wiring;
    for (const run of this.runs) {
      run.target = this.samplesFor(run.wire);
      if (still || !run.from) {
        run.from = run.target;
        run.clock = 1;
        this.shape(run, run.target);
      } else if (run.strand.points.some((point, i) => point.distanceToSquared(run.target[i]) > 1e-6)) {
        run.from = run.strand.points.map((point) => point.clone());
        run.clock = 0;
      }
    }
    for (const { id } of this.job.boxes) {
      for (let i = 0; i < 3; i++) this.showNut(`${id}#${i}`, still);
    }
  }

  showNut(place, still) {
    const used = this.membersOf(place).length > 0;
    let nut = this.nuts.get(place);
    if (!nut) {
      if (!used) return;
      const mesh = wireNut(MATERIALS.nut);
      mesh.position.set(...spotOf(this.job, place));
      this.group.add(mesh);
      nut = new Glide(still ? 1 : 0, 12, (t) => {
        mesh.visible = t > 0.02;
        mesh.scale.setScalar(Math.max(t, 0.02));
        mesh.rotation.y = (1 - t) * 7;
      });
      this.nuts.set(place, nut);
    }
    nut.goal = used ? 1 : 0;
  }

  /** Puts one wire end in the user's hand. */
  hold(end, position) {
    const run = this.runs.find(({ wire }) => wire.ends.includes(end));
    run.clock = 1;
    this.shape(run, this.samplesFor(run.wire, { end, position }));
  }

  shape(run, points) {
    const { strand, tips, bands } = run;
    strand.shape(points);
    const { length, count, sides, lengths } = strand;
    // Stop the insulation short of each tip and draw copper from there on.
    let [start, stop] = [0, count - 1];
    while (lengths[start] < STRIP) start += 1;
    while (length - lengths[stop] < STRIP) stop -= 1;
    strand.mesh.geometry.setDrawRange(start * sides * 6, (stop - start) * sides * 6);
    const slice = (piece, from, to) => piece.shape(piece.points.map((_, i) => strand.at(from + ((to - from) * i) / (piece.count - 1), new THREE.Vector3())));
    slice(tips[0], 0, lengths[start] + 0.02);
    slice(tips[1], length, lengths[stop] - 0.02);
    if (bands.length) {
      slice(bands[0], 0.62, 1.12);
      slice(bands[1], length - 0.62, length - 1.12);
    }
  }

  /** Where to grab a wire end: just behind its tip. */
  gripOf(end, out) {
    const { strand, wire } = this.runs.find((run) => run.wire.ends.includes(end));
    const back = this.wiring[end] ? 0.62 : 0.3;
    return strand.at(wire.ends[0] === end ? back : strand.length - back, out);
  }

  /** Points along the parts of a wire that show inside its boxes, for the tester. */
  * probes() {
    for (const { wire, strand } of this.runs) {
      for (const [i, end] of wire.ends.entries()) {
        for (let back = 0.1; back < 3; back += 0.35) {
          if (back < strand.length) yield { place: end, position: strand.at(i === 0 ? back : strand.length - back, spot) };
        }
      }
    }
  }

  // --------------------------------------------------------------- current

  /** @param live outline every conductor that is live */
  energize(solution, { live, flow }) {
    for (const run of this.runs) {
      run.live.visible = live && solution.live(run.wire.ends[0]);
      run.amps = flow ? solution.amps[run.wire.id] : 0;
    }
    for (const bare of this.bare) bare.amps = flow ? solution.amps[bare.id] : 0;
    this.placeDots();
  }

  placeDots() {
    let n = 0;
    for (const { strand, amps } of [...this.runs, ...this.bare]) {
      if (Math.abs(amps) < SHOWN_AMPS) continue;
      const count = Math.max(1, Math.round(strand.length / DOT_GAP));
      const size = Math.abs(amps) > 0.02 ? 1 : 0.72;
      for (let i = 0; i < count && n < MAX_DOTS; i++) {
        const along = (i + (amps > 0 ? this.phase : 1 - this.phase)) / count;
        // Ride on the front of the wire, so a dot reads as a bead and not a stripe.
        strand.at(along * strand.length, spot).z += 0.065;
        this.dots.setMatrixAt(n++, matrix.makeScale(size, size, size).setPosition(spot));
      }
    }
    this.dots.count = n;
    this.dots.instanceMatrix.needsUpdate = true;
  }

  /** @returns {{moving: boolean, flowing: boolean}} */
  tick(seconds, still) {
    let moving = false;
    for (const run of this.runs) {
      if (run.clock >= 1) continue;
      moving = true;
      run.clock = still ? 1 : Math.min(1, run.clock + seconds / GLIDE_SECONDS);
      const t = ease(run.clock);
      this.shape(run, run.target.map((point, i) => new THREE.Vector3().lerpVectors(run.from[i], point, t)));
    }
    for (const nut of this.nuts.values()) if (nut.tick(still ? 9 : seconds)) moving = true;
    const flowing = this.dots.count > 0;
    if (flowing && !still) {
      this.phase = (this.phase + (seconds * DOT_SPEED * this.speed) / DOT_GAP) % 1;
      this.placeDots();
    }
    return { moving, flowing: flowing && !still };
  }
}

function wireNut(material) {
  const nut = lathe([[0, -0.5], [0.14, -0.5], [0.19, -0.45], [0.24, 0.02], [0.33, 0.28], [0.33, 0.36], [0.27, 0.36], [0.24, 0.1], [0, 0.1]], material, 24);
  for (let i = 0; i < 12; i++) {
    const rib = solid(new THREE.BoxGeometry(0.035, 0.5, 0.05), material);
    rib.position.set(Math.cos((i / 6) * Math.PI) * 0.225, -0.2, Math.sin((i / 6) * Math.PI) * 0.225);
    rib.rotation.y = -(i / 6) * Math.PI;
    nut.add(rib);
  }
  return nut;
}

// The flat cable jacket, drawn as clear plastic so the wires inside can be seen.
function jacket(job, cable) {
  const path = sample(cablePath(job, cable, 0), 5);
  const flat = ((cable.wires.length + 1) * 0.21) / 2 - 0.02;
  const ring = Array.from({ length: 20 }, (_, i) => {
    const angle = ((i + 0.5) / 20) * Math.PI * 2;
    return [Math.cos(angle) * 0.15 + Math.sign(Math.cos(angle)) * flat, Math.sin(angle) * 0.15];
  });
  const positions = [];
  const index = [];
  for (const [i, point] of path.entries()) {
    const ahead = path[Math.min(i + 1, path.length - 1)];
    const behind = path[Math.max(i - 1, 0)];
    const [dx, dy] = [ahead.x - behind.x, ahead.y - behind.y];
    const size = Math.hypot(dx, dy);
    for (const [across, deep] of ring) positions.push(point.x - (dy / size) * across, point.y + (dx / size) * across, point.z + deep);
    if (i === path.length - 1) continue;
    for (let j = 0; j < 20; j++) {
      const [a, b] = [i * 20 + j, i * 20 + ((j + 1) % 20)];
      index.push(a, a + 20, b, b, a + 20, b + 20);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = solid(geometry, MATERIALS.jacket, false);
  mesh.renderOrder = 4;
  return mesh;
}
