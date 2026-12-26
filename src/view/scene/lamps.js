// Things that give off light: the bare bulb, the table lamp and the night light.
// Each returns { group, set(brightness), tick } with brightness from 0 to 1.

import * as THREE from '../../../vendor/three/three.module.min.js';
import { MATERIALS } from './materials.js';
import { block, halo, lathe, place, rod, solid } from './shapes.js';
import { Glide } from './devices.js';
import { sample, Strand } from './strand.js';

const WARM = 0xffb469;

// A clear bulb hanging base up, with the glass bottom at y = 0.
function bulb() {
  const group = new THREE.Group();
  const outline = [[0, 0], [0.42, 0.05], [0.78, 0.23], [1.02, 0.55], [1.12, 0.98], [1.06, 1.42], [0.86, 1.85], [0.62, 2.25], [0.48, 2.6], [0.45, 2.85]];
  const curve = new THREE.SplineCurve(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const glass = solid(new THREE.LatheGeometry(curve.getPoints(48), 64), MATERIALS.glass, false);
  glass.renderOrder = 6;
  const threads = [[0.47, 2.78]];
  for (let i = 0; i < 5; i++) threads.push([0.53, 2.84 + i * 0.11], [0.48, 2.895 + i * 0.11]);
  group.add(glass, lathe([...threads, [0.4, 3.42], [0, 3.42]], MATERIALS.brass));
  group.add(place(lathe([[0, 0], [0.09, 0.02], [0.12, 0.4], [0.2, 0.85], [0.34, 1.05], [0, 1.05]], MATERIALS.glass, 24), 0, 1.75, 0));

  const wire = new THREE.MeshStandardMaterial({ color: 0x6b5a4a, roughness: 0.4, metalness: 0.6, emissive: 0xffc27a, emissiveIntensity: 0 });
  const zigzag = [];
  for (let i = 0; i <= 8; i++) {
    const angle = (i / 8) * Math.PI * 1.7 + 0.45;
    zigzag.push([Math.cos(angle) * 0.42, i % 2 ? 0.72 : 1.5, Math.sin(angle) * 0.42]);
  }
  const filament = new Strand(8 * 10 + 1, 0.02, wire, 6);
  filament.shape(sample(zigzag, 10));
  filament.mesh.castShadow = false;
  group.add(filament.mesh);
  for (const [i, [x, , z]] of zigzag.entries()) {
    if (i % 2) continue;
    const support = rod(0.01, 0.7, MATERIALS.steel, 6);
    support.position.set(x * 0.6, 1.75, z * 0.6);
    support.rotation.set(-z * 0.9, 0, x * 0.9);
    group.add(support);
  }
  const glow = place(halo(WARM, 8.5), 0, 1.1, 0);
  const light = place(new THREE.PointLight(WARM, 0, 40, 2), 0, 1.05, 0);
  group.add(glow, light);
  return { group, light, apply(level) {
    wire.emissiveIntensity = level * 9;
    glow.material.opacity = level * 0.4;
    light.intensity = level * 170;
  } };
}

function hangingBulb() {
  const { group, light, apply } = bulb();
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.bias = -0.002;
  light.shadow.normalBias = 0.04;
  light.shadow.camera.near = 0.6;
  light.shadow.radius = 4;
  return glowing(place(group, 0, -5.95, 0.08), apply);
}

const glowing = (group, apply) => {
  const level = new Glide(0, 13, apply);
  return { group, set: (brightness) => { level.goal = brightness; }, tick: (s) => level.tick(s) };
};

/** `from` is where the plug sits, `to` is where the lamp stands. */
function tableLamp(from, to) {
  const group = new THREE.Group();
  const lamp = place(new THREE.Group(), ...to);
  lamp.add(lathe([[0, 0.26], [0.2, 0.25], [1.05, 0.19], [1.16, 0.12], [1.17, 0], [0, 0]], MATERIALS.breaker));
  lamp.add(place(rod(0.075, 3.5, MATERIALS.brass), 0, 1.95, 0), place(rod(0.26, 0.7, MATERIALS.brass), 0, 3.75, 0));
  const { group: globe, light, apply } = bulb();
  globe.rotation.x = Math.PI;
  globe.scale.setScalar(0.72);
  const shade = solid(new THREE.CylinderGeometry(1.15, 1.95, 2.5, 64, 1, true), MATERIALS.shade.clone());
  shade.castShadow = false;
  lamp.add(place(globe, 0, 6.35, 0), place(shade, 0, 5.4, 0));

  const plug = place(block(0.86, 0.82, 0.62, 0.16, MATERIALS.breaker), from[0], from[1], from[2] + 0.3);
  const cord = new Strand(6 * 14 + 1, 0.07, MATERIALS.breaker);
  const [x, y, z] = [from[0], from[1], from[2] + 0.55];
  cord.shape(sample([[x, y, z], [x + 0.9, y - 0.6, z + 0.5], [x + 1.9, 1.4, z + 0.35], [x + 2.8, 0.12, z + 0.2], [to[0] - 2.4, 0.1, to[2] + 0.7], [to[0] - 1.5, 0.1, to[2] + 0.1], [to[0] - 1, 0.12, to[2]]], 14));
  group.add(lamp, plug, cord.mesh);
  return glowing(group, (level) => {
    apply(level);
    light.intensity *= 0.55;
    shade.material.emissiveIntensity = level * 0.75;
  });
}

function nightLight([x, y, z]) {
  const group = place(new THREE.Group(), x, y - 0.08, z);
  const lens = new THREE.MeshStandardMaterial({ color: 0xe9e2d2, roughness: 0.45, emissive: WARM, emissiveIntensity: 0 });
  const dome = solid(new THREE.SphereGeometry(0.34, 32, 20), lens);
  dome.scale.set(1, 1.15, 0.62);
  const glow = place(halo(WARM, 2.6), 0, 0, 0.5);
  const light = place(new THREE.PointLight(WARM, 0, 9, 2), 0, 0, 0.75);
  group.add(place(block(0.9, 0.98, 0.34, 0.15, MATERIALS.white), 0, 0, 0.16), place(dome, 0, 0, 0.32), glow, light);
  return glowing(group, (level) => {
    lens.emissiveIntensity = level * 0.75;
    glow.material.opacity = level * 0.42;
    light.intensity = level * 1.6;
  });
}

export const LAMPS = { bulb: hangingBulb, tableLamp, nightLight };
