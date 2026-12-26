// A tube that can change shape every frame. The geometry is allocated once and
// its points are rewritten in place, so dragging a wire costs almost nothing.

import * as THREE from '../../../vendor/three/three.module.min.js';

const tangent = new THREE.Vector3();
const normal = new THREE.Vector3();
const binormal = new THREE.Vector3();

export class Strand {
  /** @param count number of samples along the tube */
  constructor(count, radius, material, sides = 9) {
    this.count = count;
    this.radius = radius;
    this.sides = sides;
    this.points = Array.from({ length: count }, () => new THREE.Vector3());
    this.lengths = new Float32Array(count);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * sides * 3), 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * sides * 3), 3));
    const index = [];
    for (let i = 0; i < count - 1; i++) {
      for (let j = 0; j < sides; j++) {
        const [a, b] = [i * sides + j, i * sides + ((j + 1) % sides)];
        index.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    // Its bounds change all the time and it is nearly always in view.
    this.mesh.frustumCulled = false;
  }

  /** Copies the sample points in and rebuilds the tube around them. */
  shape(points) {
    points.forEach((point, i) => this.points[i].copy(point));
    this.update();
  }

  update() {
    const { points, count, sides, radius, lengths } = this;
    const position = this.mesh.geometry.attributes.position;
    const normals = this.mesh.geometry.attributes.normal;
    normal.set(0, 0, 1);
    lengths[0] = 0;
    for (let i = 0; i < count; i++) {
      if (i) lengths[i] = lengths[i - 1] + points[i].distanceTo(points[i - 1]);
      tangent.subVectors(points[Math.min(i + 1, count - 1)], points[Math.max(i - 1, 0)]).normalize();
      // Carry the last normal along instead of recomputing it, so the tube never twists.
      normal.addScaledVector(tangent, -normal.dot(tangent));
      if (normal.lengthSq() < 1e-6) normal.set(1, 0, 0).addScaledVector(tangent, -tangent.x);
      normal.normalize();
      binormal.crossVectors(tangent, normal);
      for (let j = 0; j < sides; j++) {
        const angle = (j / sides) * Math.PI * 2;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const [x, y, z] = [normal.x * c + binormal.x * s, normal.y * c + binormal.y * s, normal.z * c + binormal.z * s];
        const at = i * sides + j;
        normals.setXYZ(at, x, y, z);
        position.setXYZ(at, points[i].x + x * radius, points[i].y + y * radius, points[i].z + z * radius);
      }
    }
    position.needsUpdate = true;
    normals.needsUpdate = true;
  }

  get length() {
    return this.lengths[this.count - 1];
  }

  /** The point `distance` along the tube. */
  at(distance, out) {
    const { lengths, points, count } = this;
    let low = 0;
    let high = count - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (lengths[middle] > distance) high = middle;
      else low = middle;
    }
    const span = lengths[high] - lengths[low] || 1;
    return out.lerpVectors(points[low], points[high], (distance - lengths[low]) / span);
  }

  dispose() {
    this.mesh.geometry.dispose();
  }
}

/** Samples a smooth curve through control points, `per` samples between neighbors. */
export function sample(controls, per) {
  const curve = new THREE.CatmullRomCurve3(controls.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const steps = (controls.length - 1) * per;
  return Array.from({ length: steps + 1 }, (_, i) => curve.getPoint(i / steps));
}
