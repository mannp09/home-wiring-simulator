// Things that are about the lesson and not about the wall: target rings, the
// spark of a short, and the non-contact tester.

import * as THREE from '../../../vendor/three/three.module.min.js';
import { MATERIALS } from './materials.js';
import { block, halo, lathe, place, rod } from './shapes.js';

const ringTexture = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d');
  pen.strokeStyle = '#fff';
  pen.lineWidth = 11;
  pen.beginPath();
  pen.arc(64, 64, 50, 0, Math.PI * 2);
  pen.stroke();
  pen.globalAlpha = 0.22;
  pen.fillStyle = '#fff';
  pen.fill();
  return new THREE.CanvasTexture(canvas);
};

/** Blue rings over every place a wire can go. */
export class Rings {
  constructor() {
    this.group = new THREE.Group();
    this.texture = ringTexture();
    this.clock = 0;
  }

  /** @param spots world positions, with `strong` on the one being aimed at */
  show(spots) {
    while (this.group.children.length < spots.length) {
      this.group.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, color: 0x2997ff, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })));
    }
    this.group.children.forEach((ring, i) => {
      ring.visible = i < spots.length;
      ring.renderOrder = 10;
      if (!ring.visible) return;
      ring.position.set(...spots[i].position);
      ring.userData.strong = spots[i].strong;
    });
    this.tick(0);
  }

  tick(seconds) {
    this.clock += seconds;
    let any = false;
    for (const ring of this.group.children) {
      if (!ring.visible) continue;
      any = true;
      const pulse = Math.sin(this.clock * 5) * 0.05;
      ring.scale.setScalar(ring.userData.strong ? 0.95 : 0.62 + pulse);
      ring.material.opacity = ring.userData.strong ? 1 : 0.8;
    }
    return any;
  }
}

const SPARKS = 26;

/** One bright pop with a handful of falling sparks. */
export class Spark {
  constructor() {
    this.group = new THREE.Group();
    this.flash = halo(0xcfe4ff, 5);
    this.light = new THREE.PointLight(0xcfe4ff, 0, 14, 2);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
    this.points = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xffd98a, size: 0.12, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.points.frustumCulled = false;
    this.group.add(this.flash, this.light, this.points);
    this.group.visible = false;
    this.age = Infinity;
  }

  fire([x, y, z]) {
    this.group.position.set(x, y, z + 0.4);
    this.group.visible = true;
    this.age = 0;
  }

  tick(seconds) {
    if (!this.group.visible) return false;
    this.age += seconds;
    const fade = Math.max(0, 1 - this.age / 0.75);
    const flicker = this.age < 0.34 ? 0.65 + 0.35 * Math.sin(this.age * 130) : Math.max(0, 1 - (this.age - 0.34) / 0.12);
    this.flash.material.opacity = flicker;
    this.light.intensity = flicker * 120;
    const position = this.points.geometry.attributes.position;
    for (let i = 0; i < SPARKS; i++) {
      const angle = i * 2.399;
      const speed = 2.2 + ((i * 7) % 5) * 0.7;
      const t = this.age;
      position.setXYZ(i, Math.cos(angle) * speed * t, Math.sin(angle) * speed * t + 1.4 * t - 7 * t * t, (((i * 3) % 7) / 7) * 2.4 * t);
    }
    position.needsUpdate = true;
    this.points.material.opacity = fade;
    this.group.visible = fade > 0;
    return this.group.visible;
  }
}

/** The pen-shaped tester. Its tip is at the group's origin. */
export class Tester {
  constructor() {
    this.group = new THREE.Group();
    const pen = new THREE.Group();
    this.tip = new THREE.MeshPhysicalMaterial({ color: 0xf3f3ee, roughness: 0.3, transparent: true, opacity: 0.85, emissive: 0xff2d1a, emissiveIntensity: 0 });
    pen.add(
      place(lathe([[0, 0], [0.09, 0.04], [0.12, 0.5], [0.24, 0.85], [0.24, 1.05], [0, 1.05]], this.tip), 0, 0, 0),
      place(rod(0.3, 2.9, MATERIALS.breaker, 36), 0, 2.5, 0),
      place(rod(0.315, 0.34, MATERIALS.tape, 36), 0, 1.22, 0),
      place(block(0.12, 1.5, 0.14, 0.05, MATERIALS.steel), 0, 3.4, 0.36),
      place(rod(0.26, 0.18, MATERIALS.tape, 36), 0, 4.02, 0),
    );
    pen.rotation.set(0.75, 0, -0.62);
    this.glow = halo(0xff3b20, 3.2);
    this.light = place(new THREE.PointLight(0xff3b20, 0, 6, 2), 0, 0.3, 0.5);
    this.group.add(pen, this.glow, this.light);
    this.group.visible = false;
    this.clock = 0;
  }

  show(position, live) {
    this.group.visible = Boolean(position);
    if (position) this.group.position.copy(position);
    this.live = live;
    this.tick(0);
  }

  tick(seconds, still) {
    this.clock += seconds;
    const beat = this.live ? (still ? 1 : 0.6 + 0.4 * Math.sign(Math.sin(this.clock * 22))) : 0;
    this.tip.emissiveIntensity = beat * 3;
    this.glow.material.opacity = beat * 0.85;
    this.light.intensity = beat * 9;
    return this.group.visible && this.live;
  }
}
