// The cutaway wall: studs, plates and dark sheathing behind them.

import * as THREE from '../../../vendor/three/three.module.min.js';
import { columnsOf, PITCH, STUD, wallWidth } from './layout.js';
import { MATERIALS } from './materials.js';
import { block, place, solid } from './shapes.js';

const PLATE = 0.85;

export function buildWall(job) {
  const group = new THREE.Group();
  const width = wallWidth(job);
  const count = columnsOf(job).length + 1;
  for (let i = 0; i < count; i++) {
    const stud = block(STUD.width, STUD.height - PLATE * 2, STUD.depth, 0.05, i ? boardOf(i) : MATERIALS.wood);
    group.add(place(stud, (i - (count - 1) / 2) * PITCH, STUD.height / 2, -0.1));
  }
  const board = boardOf(3);
  for (const y of [PLATE / 2, STUD.height - PLATE / 2]) {
    const plate = block(PLATE, width, STUD.depth, 0.05, board);
    plate.rotation.z = Math.PI / 2;
    group.add(place(plate, 0, y, -0.1));
  }
  group.add(place(solid(new THREE.BoxGeometry(width, STUD.height, 0.16), MATERIALS.sheathing), 0, STUD.height / 2, -1.34));
  return group;
}

const boards = new Map();

// The same pine, cut from a different place, so no two studs match.
function boardOf(i) {
  if (boards.has(i)) return boards.get(i);
  const material = MATERIALS.wood.clone();
  boards.set(i, material);
  material.map = MATERIALS.wood.map.clone();
  material.map.wrapS = material.map.wrapT = THREE.RepeatWrapping;
  material.map.offset.set(i * 0.37, i * 0.21);
  return material;
}
