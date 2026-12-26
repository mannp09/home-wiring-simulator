// A long lens on a short leash. It eases between framed views and lets you look
// around each one a little, never behind the wall.

import * as THREE from '../../../vendor/three/three.module.min.js';

const LIMIT = { turn: 0.62, low: -0.1, high: 0.42, near: 0.55, far: 1.25 };
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export class Rig {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(24, 1, 1, 200);
    this.now = { x: 0, y: 6, z: 0, width: 20, height: 13, turn: -0.2, tilt: 0.1, zoom: 1 };
    this.goal = { ...this.now };
    this.shake = 0;
  }

  /** @param frame center and size of what has to fit on screen */
  look(frame, { turn, tilt }, still) {
    this.goal = { ...frame, turn, tilt, zoom: 1 };
    if (still) this.now = { ...this.goal };
  }

  orbit(dx, dy) {
    this.goal.turn = clamp(this.goal.turn - dx, -LIMIT.turn, LIMIT.turn);
    this.goal.tilt = clamp(this.goal.tilt + dy, LIMIT.low, LIMIT.high);
  }

  zoom(factor) {
    this.goal.zoom = clamp(this.goal.zoom * factor, LIMIT.near, LIMIT.far);
  }

  tick(seconds, still) {
    const pull = still ? 1 : 1 - Math.exp(-5.2 * seconds);
    let moving = false;
    for (const key of Object.keys(this.goal)) {
      const gap = this.goal[key] - this.now[key];
      if (Math.abs(gap) < 0.0004) this.now[key] = this.goal[key];
      else {
        this.now[key] += gap * pull;
        moving = true;
      }
    }
    this.shake = this.shake < 0.002 || still ? 0 : this.shake * Math.exp(-9 * seconds);
    this.apply();
    return moving || this.shake > 0;
  }

  apply() {
    const { camera, now } = this;
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const distance = Math.max(now.height / 2 / half, now.width / 2 / (half * camera.aspect)) * now.zoom;
    camera.position.set(
      now.x + Math.sin(now.turn) * Math.cos(now.tilt) * distance,
      now.y + Math.sin(now.tilt) * distance + Math.sin(this.shake * 90) * this.shake,
      now.z + Math.cos(now.turn) * Math.cos(now.tilt) * distance,
    );
    camera.lookAt(now.x, now.y, now.z);
    camera.updateMatrixWorld();
  }
}
