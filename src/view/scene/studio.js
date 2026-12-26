// The dark room: renderer, soft boxes, key light and floor.

import * as THREE from '../../../vendor/three/three.module.min.js';

export function makeStudio(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.environment = softBoxes(renderer);
  scene.environmentIntensity = 0.55;

  const key = new THREE.SpotLight(0xfff1e0, 2100, 0, 0.5, 0.9, 2);
  key.position.set(-15, 27, 27);
  key.target.position.set(0, 5.5, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 15;
  key.shadow.camera.far = 70;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 5;
  scene.add(key, key.target);

  const rim = new THREE.DirectionalLight(0x9fc4ff, 0.5);
  rim.position.set(20, 9, -6);
  scene.add(rim);

  scene.add(floor());
  return { renderer, scene };
}

// Three light panels in a black room, baked into an environment map. They are
// what the screws, the bulb glass and the wire jackets reflect.
function softBoxes(renderer) {
  const room = new THREE.Scene();
  const panel = (width, height, power, position) => {
    const light = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(power), side: THREE.DoubleSide }));
    light.position.set(...position);
    light.lookAt(0, 0, 0);
    room.add(light);
  };
  panel(9, 5, 9, [-7, 8, 7]);
  panel(3, 11, 5, [11, 2, 4]);
  panel(14, 2.4, 3.2, [0, 11, -3]);
  panel(30, 9, 1.1, [0, 9, 15]);
  panel(30, 14, 0.42, [0, -3, 15]);
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.03);
  generator.dispose();
  return texture;
}

// Dark and polished, fading to black so the wall seems to stand in open space.
function floor() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d');
  const fade = pen.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(0.45, '#777');
  fade.addColorStop(1, '#000');
  pen.fillStyle = fade;
  pen.fillRect(0, 0, size, size);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 50),
    new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.42, metalness: 0.1, transparent: true, alphaMap: new THREE.CanvasTexture(canvas) }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return mesh;
}
