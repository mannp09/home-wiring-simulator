// Small building blocks shared by every device.

import * as THREE from '../../../vendor/three/three.module.min.js';
import { RoundedBoxGeometry } from '../../../vendor/three/RoundedBoxGeometry.js';
import { MATERIALS } from './materials.js';

export function place(mesh, x = 0, y = 0, z = 0) {
  mesh.position.set(x, y, z);
  return mesh;
}

export function solid(geometry, material, shadows = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows;
  return mesh;
}

export const block = (w, h, d, radius, material) => solid(new RoundedBoxGeometry(w, h, d, 4, Math.min(radius, w / 2.01, h / 2.01, d / 2.01)), material);
export const rod = (radius, length, material, sides = 24) => solid(new THREE.CylinderGeometry(radius, radius, length, sides), material);

/** Spins a profile of [radius, height] points. Either direction faces outward. */
export function lathe(profile, material, sides = 48) {
  const area = profile.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = profile[(i + 1) % profile.length];
    return sum + x * nextY - nextX * y;
  }, 0);
  const points = profile.map(([x, y]) => new THREE.Vector2(x, y));
  return solid(new THREE.LatheGeometry(area > 0 ? points : points.reverse(), sides), material);
}

export function roundedRect(shape, w, h, r) {
  const [x, y] = [-w / 2, -h / 2];
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  shape.lineTo(x + w, y + h - r);
  shape.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  shape.lineTo(x + r, y + h);
  shape.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(x, y + r);
  shape.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return shape;
}

/** An open box: four walls, a back and a soft front lip. */
export function openBox(width, height, depth, wall, outside, inside) {
  const group = new THREE.Group();
  const frame = roundedRect(new THREE.Shape(), width, height, 0.34);
  frame.holes.push(roundedRect(new THREE.Path(), width - wall * 2, height - wall * 2, 0.24));
  const walls = new THREE.ExtrudeGeometry(frame, { depth: depth - 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 3, curveSegments: 10 });
  group.add(place(solid(walls, outside), 0, 0, -depth / 2 + 0.04));
  group.add(place(block(width - wall, height - wall, 0.1, 0.05, inside), 0, 0, -depth / 2 + 0.06));
  return group;
}

const headProfile = [[0, 0.11], [0.12, 0.105], [0.18, 0.085], [0.215, 0.045], [0.215, 0], [0, 0]];

/** A slotted terminal screw facing the viewer, on a small metal plate. */
export function screw(finish, plateSide = 0) {
  const group = new THREE.Group();
  const material = MATERIALS[finish];
  const head = lathe(headProfile, material, 28);
  head.rotation.x = Math.PI / 2;
  const shank = rod(0.085, 0.34, material, 14);
  shank.rotation.x = Math.PI / 2;
  const slot = place(solid(new THREE.BoxGeometry(0.33, 0.05, 0.03), MATERIALS.slot, false), 0, 0, 0.1);
  slot.rotation.z = 0.5;
  group.add(head, place(shank, 0, 0, -0.15), slot);
  if (plateSide) group.add(place(block(0.5, 0.3, 0.06, 0.03, MATERIALS[`${finish}Plate`] ?? material), plateSide * -0.2, 0, -0.2));

  // Bare copper wrapped clockwise around the screw, shown while a wire is on it.
  const hook = place(solid(new THREE.TorusGeometry(0.24, 0.056, 10, 28, Math.PI * 1.55), MATERIALS.copper), 0, 0, -0.05);
  hook.rotation.z = plateSide > 0 ? -0.2 : Math.PI - 1.4;
  hook.visible = false;
  group.add(hook);
  group.userData.hook = hook;
  return group;
}

const glowTexture = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d');
  const fade = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.18, 'rgba(255,255,255,0.46)');
  fade.addColorStop(0.5, 'rgba(255,255,255,0.1)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
})();

/** A soft additive glow around something that gives off light. */
export function halo(color, scale) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, toneMapped: false,
  }));
  sprite.scale.setScalar(scale);
  return sprite;
}
