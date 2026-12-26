// Every surface in the scene, made once and shared.

import * as THREE from '../../../vendor/three/three.module.min.js';

const solid = (color, roughness, extra) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const metal = (color, roughness) => solid(color, roughness, { metalness: 1 });

export const MATERIALS = {
  wood: solid(0xe2dcd6, 0.78, { map: grain() }),
  sheathing: solid(0x34353a, 0.95),
  blueBox: solid(0x1f66b8, 0.5),
  blueInside: solid(0x18508f, 0.62),
  white: new THREE.MeshPhysicalMaterial({ color: 0xf2f1ec, roughness: 0.32, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
  porcelain: new THREE.MeshPhysicalMaterial({ color: 0xf6f4ee, roughness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
  slot: solid(0x0b0b0c, 0.8),
  body: solid(0x38393d, 0.55),
  tub: solid(0x6a6e75, 0.5, { metalness: 0.55 }),
  tubInside: solid(0x4c5057, 0.6, { metalness: 0.4 }),
  breaker: solid(0x141416, 0.42),
  brass: metal(0xe0a83a, 0.24),
  brassPlate: solid(0xe9b64c, 0.42, { metalness: 0.7 }),
  silverPlate: solid(0xdcdfe4, 0.42, { metalness: 0.7 }),
  silver: metal(0xe4e6ea, 0.22),
  steel: metal(0xc4c8ce, 0.36),
  dark: metal(0x6a4c3c, 0.34),
  green: metal(0x2fa84f, 0.3),
  copper: metal(0xe08a55, 0.26),
  tape: solid(0xe9c21d, 0.6),
  nut: solid(0xf2b01e, 0.42),
  groundNut: solid(0x2b9a4a, 0.45),
  shade: solid(0xe9dfcb, 0.9, { side: THREE.DoubleSide, emissive: 0xffa552, emissiveMap: shadeGlow(), emissiveIntensity: 0 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.13, envMapIntensity: 3, clearcoat: 1, depthWrite: false }),
  jacket: new THREE.MeshPhysicalMaterial({ color: 0xf4f4f0, roughness: 0.3, transparent: true, opacity: 0.27, clearcoat: 0.6, clearcoatRoughness: 0.2, depthWrite: false }),
};

const INSULATION = { black: [0x101012, 0.3], red: [0xc9151b, 0.34], white: [0xefeee8, 0.36] };

/** One per wire, because each wire lights up by itself. */
export function insulation(color) {
  const [tint, roughness] = INSULATION[color];
  return new THREE.MeshPhysicalMaterial({ color: tint, roughness, clearcoat: 0.55, clearcoatRoughness: 0.25 });
}

// Pine: long soft streaks along the board and a couple of knots.
function grain() {
  const [width, height] = [256, 1024];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#ad7f4e';
  pen.fillRect(0, 0, width, height);
  let seed = 5;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 210; i++) {
    const x = random() * width;
    const sway = 3 + random() * 9;
    const phase = random() * 6;
    pen.strokeStyle = random() > 0.42 ? `rgba(112, 72, 34, ${0.04 + random() * 0.15})` : `rgba(240, 208, 160, ${0.05 + random() * 0.12})`;
    pen.lineWidth = 0.6 + random() * 2.6;
    pen.beginPath();
    for (let y = -10; y <= height + 10; y += 16) pen.lineTo(x + Math.sin(y / 210 + phase) * sway, y);
    pen.stroke();
  }
  for (const [x, y] of [[70, 260], [185, 720]]) {
    for (let r = 13; r > 0; r -= 1.6) {
      pen.strokeStyle = `rgba(84, 48, 20, ${0.1 + (13 - r) * 0.03})`;
      pen.beginPath();
      pen.ellipse(x, y, r * 0.75, r * 1.5, 0, 0, Math.PI * 2);
      pen.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// A lit shade is brightest level with the bulb and falls off toward its rims.
function shadeGlow() {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 128;
  const pen = canvas.getContext('2d');
  const fade = pen.createLinearGradient(0, 0, 0, 128);
  fade.addColorStop(0, '#8a8a8a');
  fade.addColorStop(0.45, '#fff');
  fade.addColorStop(1, '#5c5c5c');
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 4, 128);
  return new THREE.CanvasTexture(canvas);
}

/** Small lettering for LINE, LOAD, 15 and the like. */
export function lettering(text, { size = 64, color = '#1d1d1f', width = 256, height = 96 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d');
  pen.font = `800 ${size}px Manrope, system-ui, sans-serif`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillStyle = color;
  pen.fillText(text, width / 2, height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, color: 0xbbbbbb });
}
