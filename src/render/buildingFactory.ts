import * as THREE from 'three';
import { CELL_SIZE } from '../engine/types';
import type { Direction, Tile, TileKind } from '../engine/types';

export interface ThemePalette {
  bg: number;
  fog: number;
  ground: number;
  groundEdge: number;
  mountain: number;
  water: number;
  bank: number;
  gridLine: number;
  asphalt: number;
  avenue: number;
  curb: number;
  laneMark: number;
  bridgeDeck: number;
  concreteLight: number;
  concreteMid: number;
  steelDark: number;
  glass: number;
  resAccent: number;
  comAccent: number;
  indAccent: number;
  parkGrass: number;
  treeDark: number;
  treeLight: number;
  gasAccent: number;
  solarPanel: number;
  subAccent: number;
  hubAccent: number;
}

export const DAYLIGHT_PALETTE: ThemePalette = {
  bg: 0xb9c9ce,
  fog: 0xb9c9ce,
  ground: 0x7a9b59,
  groundEdge: 0x6d8c4f,
  mountain: 0x8b928d,
  water: 0x3b82a6,
  bank: 0x8c9298,
  gridLine: 0x56703c,
  asphalt: 0x414850,
  avenue: 0x343b43,
  curb: 0xd4d6d2,
  laneMark: 0xf0f2ee,
  bridgeDeck: 0xc2c6c8,
  concreteLight: 0xebe6dc,
  concreteMid: 0xd0d4d7,
  steelDark: 0x57616b,
  glass: 0x3484a6,
  resAccent: 0xd97434,
  comAccent: 0x2c8bb0,
  indAccent: 0xc98b2e,
  parkGrass: 0x7ba457,
  treeDark: 0x3d663a,
  treeLight: 0x69964e,
  gasAccent: 0xe08b26,
  solarPanel: 0x225a75,
  subAccent: 0xdda825,
  hubAccent: 0x3f80c2,
};

export const BLUEPRINT_PALETTE: ThemePalette = {
  bg: 0x0e1723,
  fog: 0x0e1723,
  ground: 0x152231,
  groundEdge: 0x0f1925,
  mountain: 0x132030,
  water: 0x164466,
  bank: 0x2d4660,
  gridLine: 0x26405b,
  asphalt: 0x223246,
  avenue: 0x1a293d,
  curb: 0x37526d,
  laneMark: 0x9ec6e8,
  bridgeDeck: 0x2a4058,
  concreteLight: 0x3e5975,
  concreteMid: 0x2e4660,
  steelDark: 0x223447,
  glass: 0x38a3c7,
  resAccent: 0xe69148,
  comAccent: 0x49b4d6,
  indAccent: 0xdba038,
  parkGrass: 0x214138,
  treeDark: 0x2f6853,
  treeLight: 0x3c8469,
  gasAccent: 0xf09d35,
  solarPanel: 0x2382a6,
  subAccent: 0xf2c037,
  hubAccent: 0x5aa6ee,
};

export const GREYSCALE_PALETTE: ThemePalette = {
  bg: 0xd5d8dc,
  fog: 0xd5d8dc,
  ground: 0xc9cdd1,
  groundEdge: 0xb7bcc2,
  mountain: 0xc3c7cb,
  water: 0x9aa3ab,
  bank: 0xb1b6bc,
  gridLine: 0xa6acb2,
  asphalt: 0x565b61,
  avenue: 0x484d53,
  curb: 0xc4c8cc,
  laneMark: 0xe1e4e7,
  bridgeDeck: 0xb9bec3,
  concreteLight: 0xd2d5d8,
  concreteMid: 0xb8bdc2,
  steelDark: 0x73787e,
  glass: 0x858b91,
  resAccent: 0x9ea3a9,
  comAccent: 0x8e9399,
  indAccent: 0x82878d,
  parkGrass: 0xb8bcc0,
  treeDark: 0x8c9197,
  treeLight: 0xa1a6ac,
  gasAccent: 0x7f848a,
  solarPanel: 0x767b81,
  subAccent: 0x8f949a,
  hubAccent: 0x8a8f95,
};

export function lerpColorHex(a: number, b: number, t: number): number {
  const c1 = new THREE.Color(a);
  const c2 = new THREE.Color(b);
  c1.lerp(c2, Math.max(0, Math.min(1, t)));
  return c1.getHex();
}

export function congestionColor(v: number): number {
  if (v < 0.45) return lerpColorHex(0x2fb36d, 0xe8a82e, v / 0.45);
  return lerpColorHex(0xe8a82e, 0xdc4437, (v - 0.45) / 0.55);
}

export function heatColor(v: number): number {
  if (v < 0.3) return lerpColorHex(0x4a7ea8, 0x44b07e, v / 0.3);
  if (v < 0.62) return lerpColorHex(0x44b07e, 0xeb9e2b, (v - 0.3) / 0.32);
  return lerpColorHex(0xeb9e2b, 0xd93829, (v - 0.62) / 0.38);
}

export function powerColor(powered: boolean, loadRatio: number): number {
  if (!powered) return 0xdc3b32;
  if (loadRatio < 0.7) return lerpColorHex(0x27b56b, 0xe6ac2e, loadRatio / 0.7);
  return lerpColorHex(0xe6ac2e, 0xdc4335, Math.min(1, (loadRatio - 0.7) / 0.45));
}

export function valueColor(v: number): number {
  if (v < 0.5) return lerpColorHex(0xd64b3b, 0xe5aa32, v / 0.5);
  return lerpColorHex(0xe5aa32, 0x2fb36d, (v - 0.5) / 0.5);
}

export interface MaterialPaletteEntry {
  mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  role: keyof ThemePalette;
}

export interface TileMeshBundle {
  group: THREE.Group;
  primaryMat: THREE.MeshStandardMaterial | null; // main tintable surface for lenses
  roadMat: THREE.MeshStandardMaterial | null;
  accentMat: THREE.MeshStandardMaterial | null;
  paletteMats: MaterialPaletteEntry[];
  nsBulbMats: THREE.MeshBasicMaterial[];
  ewBulbMats: THREE.MeshBasicMaterial[];
  beaconMat: THREE.MeshBasicMaterial | null;
  beaconMesh: THREE.Group | null;
  smokeAnchors: THREE.Vector3[];
  baseY: number;
}

function makeStd(
  list: MaterialPaletteEntry[],
  palette: ThemePalette,
  role: keyof ThemePalette,
  roughness: number,
  metalness = 0.05,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: palette[role], roughness, metalness });
  list.push({ mat, role });
  return mat;
}

function makeBeaconPin(colorHex: number, y: number): { group: THREE.Group; mat: THREE.MeshBasicMaterial } {
  const g = new THREE.Group();
  g.position.set(0, y, 0);
  const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.94 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 6), mat);
  stem.position.y = -0.22;
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mat);
  g.add(stem, gem);
  g.visible = false;
  return { group: g, mat };
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  return m;
}

function addCyl(
  parent: THREE.Object3D,
  rt: number,
  rb: number,
  h: number,
  seg: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addTree(
  parent: THREE.Object3D,
  x: number,
  z: number,
  scale: number,
  trunkMat: THREE.Material,
  leafMat: THREE.Material,
  conifer = false,
): void {
  addCyl(parent, 0.04 * scale, 0.055 * scale, 0.24 * scale, 5, x, 0.12 * scale, z, trunkMat, false);
  if (conifer) {
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.19 * scale, 0.42 * scale, 6), leafMat);
    c1.position.set(x, 0.36 * scale, z);
    c1.castShadow = true;
    parent.add(c1);
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.13 * scale, 0.32 * scale, 6), leafMat);
    c2.position.set(x, 0.56 * scale, z);
    c2.castShadow = true;
    parent.add(c2);
  } else {
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.19 * scale, 0), leafMat);
    crown.position.set(x, 0.35 * scale, z);
    crown.castShadow = true;
    parent.add(crown);
  }
}

export function buildRoadTileMesh(
  tile: Tile,
  neighborMask: number,
  palette: ThemePalette,
  isLensMode: boolean,
): TileMeshBundle {
  const group = new THREE.Group();
  const isBridge = tile.terrain === 'water';
  const isAvenue = tile.kind === 'avenue';
  const paletteMats: MaterialPaletteEntry[] = [];
  const roadMat = makeStd(paletteMats, palette, isAvenue ? 'avenue' : 'asphalt', 0.88, 0.05);
  const curbMat = makeStd(paletteMats, palette, isBridge ? 'bridgeDeck' : 'curb', 0.82, 0.04);
  const markMat = new THREE.MeshBasicMaterial({
    color: palette.laneMark,
    transparent: isLensMode,
    opacity: isLensMode ? 0.55 : 0.9,
  });
  paletteMats.push({ mat: markMat, role: 'laneMark' });
  const steelMat = makeStd(paletteMats, palette, 'steelDark', 0.55, 0.45);

  const roadW = isAvenue ? 1.56 : 1.18;
  const curbW = isAvenue ? 1.76 : 1.38;
  const deckY = 0.03;

  // Bridge substructure over water (arched concrete deck, spandrel ribs, guardrails & river piers)
  if (isBridge) {
    const hasEW = (neighborMask & 2) !== 0 || (neighborMask & 8) !== 0 || ((neighborMask & 5) === 0);
    const bridgeSub = new THREE.Group();
    if (!hasEW) {
      bridgeSub.rotation.y = Math.PI / 2;
    }

    // Concrete bridge deck slab + raised stone side curbs
    addBox(bridgeSub, CELL_SIZE + 0.04, 0.12, curbW + 0.14, 0, -0.04, 0, curbMat, true, true);
    addBox(bridgeSub, CELL_SIZE + 0.04, 0.09, 0.1, 0, 0.065, -(curbW / 2 + 0.02), curbMat, true, true);
    addBox(bridgeSub, CELL_SIZE + 0.04, 0.09, 0.1, 0, 0.065, curbW / 2 + 0.02, curbMat, true, true);

    // Steel side guardrails + vertical handrail stanchions
    for (const sideZ of [-(curbW / 2 + 0.03), curbW / 2 + 0.03]) {
      addBox(bridgeSub, CELL_SIZE + 0.02, 0.04, 0.05, 0, 0.21, sideZ, steelMat, true, false);
      addBox(bridgeSub, CELL_SIZE + 0.02, 0.03, 0.04, 0, 0.14, sideZ, steelMat, true, false);
      for (const px of [-0.78, -0.26, 0.26, 0.78]) {
        addBox(bridgeSub, 0.05, 0.14, 0.05, px, 0.14, sideZ, steelMat, true, false);
      }
    }

    // Arched concrete underside ribs along front & back bridge faces
    const archSpanSegs = 6;
    const archZOffsets = [-(curbW * 0.41), curbW * 0.41];
    for (let i = 0; i < archSpanSegs; i++) {
      const u0 = -1 + (i * 2) / archSpanSegs;
      const u1 = -1 + ((i + 1) * 2) / archSpanSegs;
      const um = (u0 + u1) * 0.5;
      const x0 = u0 * 0.94;
      const x1 = u1 * 0.94;
      const y0 = -0.09 - 0.23 * u0 * u0;
      const y1 = -0.09 - 0.23 * u1 * u1;
      const segLen = Math.hypot(x1 - x0, y1 - y0) + 0.03;
      const segTilt = Math.atan2(y1 - y0, x1 - x0);
      const xm = (x0 + x1) * 0.5;
      const ym = (y0 + y1) * 0.5;
      for (const rz of archZOffsets) {
        const rib = addBox(bridgeSub, segLen, 0.09, 0.13, xm, ym, rz, curbMat, true, true);
        rib.rotation.z = segTilt;
      }
      if (i === 1 || i === archSpanSegs - 2) {
        const hStrut = Math.max(0.08, 0.03 + 0.23 * um * um);
        for (const rz of archZOffsets) {
          addBox(bridgeSub, 0.08, hStrut, 0.1, xm, -0.06 - hStrut * 0.5, rz, steelMat, true, false);
        }
      }
    }

    // Twin concrete support piers + waterline footings descending into river bed
    for (const pierX of [-0.94, 0.94]) {
      addBox(bridgeSub, 0.18, 0.62, curbW * 0.88, pierX, -0.39, 0, curbMat, true, true);
      addBox(bridgeSub, 0.26, 0.16, curbW * 0.96, pierX, -0.58, 0, steelMat, true, true);
    }

    group.add(bridgeSub);
  } else {
    // Crisp curb plinth at tile center
    addBox(group, curbW, 0.05, curbW, 0, 0.025, 0, curbMat, false, true);
  }

  // Asphalt center box
  addBox(group, roadW, 0.06, roadW, 0, deckY, 0, roadMat, false, true);

  const halfArm = (CELL_SIZE - roadW) / 2 + 0.01;
  const armLen = halfArm + 0.02;
  const armCenter = roadW / 2 + halfArm / 2;

  const connN = (neighborMask & 1) !== 0;
  const connE = (neighborMask & 2) !== 0;
  const connS = (neighborMask & 4) !== 0;
  const connW = (neighborMask & 8) !== 0;

  if (connN) {
    if (!isBridge) addBox(group, curbW, 0.05, armLen, 0, 0.025, -armCenter, curbMat, false, true);
    addBox(group, roadW, 0.06, armLen, 0, deckY, -armCenter, roadMat, false, true);
    addBox(group, isAvenue ? 0.06 : 0.04, 0.01, armLen * 0.72, 0, deckY + 0.036, -armCenter, markMat, false, false);
  }
  if (connS) {
    if (!isBridge) addBox(group, curbW, 0.05, armLen, 0, 0.025, armCenter, curbMat, false, true);
    addBox(group, roadW, 0.06, armLen, 0, deckY, armCenter, roadMat, false, true);
    addBox(group, isAvenue ? 0.06 : 0.04, 0.01, armLen * 0.72, 0, deckY + 0.036, armCenter, markMat, false, false);
  }
  if (connE) {
    if (!isBridge) addBox(group, armLen, 0.05, curbW, armCenter, 0.025, 0, curbMat, false, true);
    addBox(group, armLen, 0.06, roadW, armCenter, deckY, 0, roadMat, false, true);
    addBox(group, armLen * 0.72, 0.01, isAvenue ? 0.06 : 0.04, armCenter, deckY + 0.036, 0, markMat, false, false);
  }
  if (connW) {
    if (!isBridge) addBox(group, armLen, 0.05, curbW, -armCenter, 0.025, 0, curbMat, false, true);
    addBox(group, armLen, 0.06, roadW, -armCenter, deckY, 0, roadMat, false, true);
    addBox(group, armLen * 0.72, 0.01, isAvenue ? 0.06 : 0.04, -armCenter, deckY + 0.036, 0, markMat, false, false);
  }

  // Painted double center lines / outer lane markings for arterial avenues
  if (isAvenue && !tile.signal.isIntersection) {
    const amberMark = new THREE.MeshBasicMaterial({ color: 0xe6b64c });
    if (connN || connS) {
      addBox(group, 0.04, 0.012, 0.65, -0.05, deckY + 0.036, 0, amberMark, false, false);
      addBox(group, 0.04, 0.012, 0.65, 0.05, deckY + 0.036, 0, amberMark, false, false);
      addBox(group, 0.03, 0.011, 0.25, -0.4, deckY + 0.036, 0, markMat, false, false);
      addBox(group, 0.03, 0.011, 0.25, 0.4, deckY + 0.036, 0, markMat, false, false);
    }
    if (connE || connW) {
      addBox(group, 0.65, 0.012, 0.04, 0, deckY + 0.036, -0.05, amberMark, false, false);
      addBox(group, 0.65, 0.012, 0.04, 0, deckY + 0.036, 0.05, amberMark, false, false);
      addBox(group, 0.25, 0.011, 0.03, 0, deckY + 0.036, -0.4, markMat, false, false);
      addBox(group, 0.25, 0.011, 0.03, 0, deckY + 0.036, 0.4, markMat, false, false);
    }
  }

  // Crosswalk stripes & live signalized traffic light gantry poles
  const nsBulbMats: THREE.MeshBasicMaterial[] = [];
  const ewBulbMats: THREE.MeshBasicMaterial[] = [];

  if (tile.signal.isIntersection && !isBridge) {
    // Zebra crosswalk stripes
    for (let s = -2; s <= 2; s++) {
      if (connN) addBox(group, 0.09, 0.01, 0.24, s * 0.2, deckY + 0.036, -roadW * 0.48, markMat, false, false);
      if (connS) addBox(group, 0.09, 0.01, 0.24, s * 0.2, deckY + 0.036, roadW * 0.48, markMat, false, false);
      if (connE) addBox(group, 0.24, 0.01, 0.09, roadW * 0.48, deckY + 0.036, s * 0.2, markMat, false, false);
      if (connW) addBox(group, 0.24, 0.01, 0.09, -roadW * 0.48, deckY + 0.036, s * 0.2, markMat, false, false);
    }

    // Corner gantry poles with live NS / EW signal bulbs
    const corners: Array<[number, number]> = [
      [-roadW / 2 - 0.1, -roadW / 2 - 0.1],
      [roadW / 2 + 0.1, roadW / 2 + 0.1],
    ];
    for (const [cx, cz] of corners) {
      addCyl(group, 0.03, 0.04, 0.62, 6, cx, 0.31, cz, steelMat, true);
      const nsMat = new THREE.MeshBasicMaterial({ color: 0x33d17a });
      const ewMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      nsBulbMats.push(nsMat);
      ewBulbMats.push(ewMat);
      // Signal head housing + bulbs facing NS and EW
      addBox(group, 0.12, 0.2, 0.12, cx, 0.64, cz, steelMat, true, false);
      addBox(group, 0.08, 0.08, 0.04, cx, 0.67, cz + (cz > 0 ? -0.065 : 0.065), nsMat, false, false);
      addBox(group, 0.04, 0.08, 0.08, cx + (cx > 0 ? -0.065 : 0.065), 0.67, cz, ewMat, false, false);
    }
  }

  // Diegetic pin beacon for congested junctions
  const beacon = makeBeaconPin(0xef4444, 1.45);
  group.add(beacon.group);

  return {
    group,
    primaryMat: roadMat,
    roadMat,
    accentMat: null,
    paletteMats,
    nsBulbMats,
    ewBulbMats,
    beaconMat: beacon.mat,
    beaconMesh: beacon.group,
    smokeAnchors: [],
    baseY: 0,
  };
}

export function buildStructureTileMesh(
  tile: Tile,
  palette: ThemePalette,
): TileMeshBundle {
  const group = new THREE.Group();
  const level = tile.level;
  const variant = tile.variant;
  const smokeAnchors: THREE.Vector3[] = [];
  const paletteMats: MaterialPaletteEntry[] = [];

  const plinthMat = makeStd(paletteMats, palette, 'curb', 0.85, 0.04);
  const wallMat = makeStd(paletteMats, palette, 'concreteLight', 0.78, 0.06);
  const midMat = makeStd(paletteMats, palette, 'concreteMid', 0.75, 0.1);
  const steelMat = makeStd(paletteMats, palette, 'steelDark', 0.55, 0.42);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5b4a, roughness: 0.9 });
  const leafDarkMat = makeStd(paletteMats, palette, 'treeDark', 0.85, 0.02);
  const leafLightMat = makeStd(paletteMats, palette, 'treeLight', 0.85, 0.02);

  let primaryMat: THREE.MeshStandardMaterial | null = wallMat;
  let accentMat: THREE.MeshStandardMaterial | null = null;

  const basePlinth = () => addBox(group, 1.82, 0.08, 1.82, 0, 0.04, 0, plinthMat, false, true);

  if (tile.kind === 'residential') {
    accentMat = makeStd(paletteMats, palette, 'resAccent', 0.68, 0.05);
    const grassMat = makeStd(paletteMats, palette, 'parkGrass', 0.9, 0.0);
    addBox(group, 1.86, 0.07, 1.86, 0, 0.035, 0, grassMat, false, true);
    addBox(group, 1.62, 0.06, 1.62, 0, 0.06, 0, plinthMat, false, true);

    if (level === 1) {
      // Paired gable houses with terracotta/amber roofs
      const offsets: Array<[number, number]> = variant === 0 ? [[-0.36, -0.25], [0.36, 0.25]] : [[-0.38, 0.2], [0.38, -0.2]];
      for (const [ox, oz] of offsets) {
        addBox(group, 0.62, 0.52, 0.62, ox, 0.34, oz, wallMat);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.34, 4), accentMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.set(ox, 0.77, oz);
        roof.castShadow = true;
        group.add(roof);
      }
      addTree(group, 0.45, 0.52, 0.72, trunkMat, leafLightMat, false);
      addTree(group, -0.52, 0.48, 0.68, trunkMat, leafDarkMat, false);
    } else if (level === 2) {
      // Courtyard mid-rise townhouse block
      addBox(group, 1.32, 0.92, 0.66, 0, 0.54, -0.32, wallMat);
      addBox(group, 0.56, 0.78, 0.68, -0.38, 0.47, 0.32, midMat);
      addBox(group, 1.38, 0.14, 0.72, 0, 1.07, -0.32, accentMat);
      addBox(group, 0.62, 0.12, 0.74, -0.38, 0.92, 0.32, accentMat);
      addTree(group, 0.42, 0.38, 0.75, trunkMat, leafLightMat, false);
    } else {
      // L3 stepped terrace residential tower with amber balconies
      addBox(group, 1.38, 1.15, 1.24, 0, 0.65, 0, wallMat);
      addBox(group, 1.12, 0.95, 0.96, -0.06, 1.65, -0.08, wallMat);
      // Warm accent horizontal terrace bands
      addBox(group, 1.44, 0.08, 1.3, 0, 1.22, 0, accentMat);
      addBox(group, 1.18, 0.09, 1.02, -0.06, 2.15, -0.08, accentMat);
      addBox(group, 0.56, 0.24, 0.48, 0.18, 2.3, -0.18, midMat);
      addTree(group, 0.66, 0.66, 0.65, trunkMat, leafDarkMat, true);
    }
    primaryMat = wallMat;
  } else if (tile.kind === 'commercial') {
    accentMat = makeStd(paletteMats, palette, 'comAccent', 0.32, 0.35);
    const glassMat = makeStd(paletteMats, palette, 'glass', 0.22, 0.55);
    basePlinth();

    if (level === 1) {
      // Corner retail block with awning band
      addBox(group, 1.42, 0.85, 1.34, 0, 0.5, 0, midMat);
      addBox(group, 1.48, 0.14, 1.4, 0, 0.32, 0, accentMat);
      addBox(group, 1.26, 0.14, 1.18, 0, 0.96, 0, steelMat);
      addBox(group, 0.36, 0.2, 0.36, 0.32, 1.12, -0.25, wallMat);
    } else if (level === 2) {
      // Glass mid-rise office with vertical steel fins
      addBox(group, 1.46, 0.55, 1.42, 0, 0.35, 0, midMat);
      addBox(group, 1.18, 1.75, 1.12, 0, 1.45, 0, glassMat);
      // Horizontal floor slab bands
      for (let h = 0.9; h <= 2.2; h += 0.45) {
        addBox(group, 1.24, 0.08, 1.18, 0, h, 0, wallMat);
      }
      addBox(group, 0.72, 0.28, 0.58, -0.1, 2.46, 0.05, steelMat);
    } else {
      // L3 crisp setback skyscraper with spire
      const h = 3.1 + variant * 0.45;
      addBox(group, 1.5, 0.58, 1.5, 0, 0.36, 0, midMat);
      addBox(group, 1.24, h * 0.65, 1.18, 0, 0.6 + h * 0.325, 0, glassMat);
      addBox(group, 0.88, h * 0.42, 0.88, 0, 0.6 + h * 0.65 + h * 0.2, 0, glassMat);
      // Crisp mullions / fins
      addBox(group, 1.32, 0.1, 1.26, 0, 0.6 + h * 0.65, 0, accentMat);
      addBox(group, 0.96, 0.12, 0.96, 0, 0.6 + h * 0.65 + h * 0.41, 0, steelMat);
      addCyl(group, 0.02, 0.04, 0.85, 6, 0, 0.6 + h * 1.06 + 0.42, 0, accentMat, true);
    }
    primaryMat = midMat;
  } else if (tile.kind === 'industrial') {
    accentMat = makeStd(paletteMats, palette, 'indAccent', 0.6, 0.2);
    basePlinth();

    if (level === 1) {
      // Saw-tooth warehouse shed
      addBox(group, 1.48, 0.68, 1.34, 0, 0.42, 0, steelMat);
      addBox(group, 1.52, 0.12, 0.32, 0, 0.82, -0.36, midMat);
      addBox(group, 1.52, 0.12, 0.32, 0, 0.82, 0.24, midMat);
      addBox(group, 0.52, 0.38, 0.08, 0.3, 0.27, 0.68, accentMat);
    } else if (level === 2) {
      // Warehouse + twin storage silos + short stack
      addBox(group, 1.04, 0.92, 1.38, -0.26, 0.54, 0, steelMat);
      addBox(group, 1.08, 0.14, 1.42, -0.26, 1.02, 0, accentMat);
      addCyl(group, 0.22, 0.22, 1.38, 10, 0.56, 0.77, -0.28, midMat);
      addCyl(group, 0.22, 0.22, 1.12, 10, 0.56, 0.64, 0.32, midMat);
      addCyl(group, 0.09, 0.13, 1.85, 8, -0.52, 1.0, -0.46, steelMat);
      smokeAnchors.push(new THREE.Vector3(-0.52, 2.02, -0.46));
    } else {
      // L3 heavy industrial complex with twin tall smokestacks
      addBox(group, 1.54, 1.04, 1.44, 0, 0.6, 0, steelMat);
      addBox(group, 0.88, 0.68, 0.88, -0.28, 1.42, 0.18, midMat);
      addBox(group, 1.58, 0.12, 1.48, 0, 1.14, 0, accentMat);
      addCyl(group, 0.24, 0.24, 1.55, 10, 0.48, 0.85, -0.35, midMat);
      addCyl(group, 0.1, 0.15, 2.35, 8, 0.42, 1.24, 0.38, steelMat);
      addCyl(group, 0.1, 0.15, 2.08, 8, 0.08, 1.1, 0.44, steelMat);
      addBox(group, 0.24, 0.14, 0.24, 0.42, 2.32, 0.38, accentMat);
      smokeAnchors.push(new THREE.Vector3(0.42, 2.52, 0.38));
      smokeAnchors.push(new THREE.Vector3(0.08, 2.25, 0.44));
    }
    primaryMat = steelMat;
  } else if (tile.kind === 'park') {
    const grassMat = makeStd(paletteMats, palette, 'parkGrass', 0.92, 0.0);
    const waterMat = makeStd(paletteMats, palette, 'water', 0.2, 0.15);
    accentMat = grassMat;
    addBox(group, 1.84, 0.08, 1.84, 0, 0.04, 0, plinthMat, false, true);
    addBox(group, 1.66, 0.06, 1.66, 0, 0.06, 0, grassMat, false, true);
    // Stone plaza circle + fountain basin
    addCyl(group, 0.44, 0.48, 0.1, 14, 0, 0.08, 0, plinthMat, false);
    addCyl(group, 0.33, 0.33, 0.12, 14, 0, 0.09, 0, waterMat, false);
    addCyl(group, 0.07, 0.11, 0.26, 8, 0, 0.18, 0, wallMat, true);
    addTree(group, -0.56, -0.54, 0.92, trunkMat, leafDarkMat, true);
    addTree(group, 0.56, -0.52, 0.85, trunkMat, leafLightMat, false);
    addTree(group, -0.54, 0.54, 0.88, trunkMat, leafLightMat, false);
    addTree(group, 0.54, 0.55, 0.96, trunkMat, leafDarkMat, true);
    primaryMat = grassMat;
  } else if (tile.kind === 'power_gas') {
    accentMat = makeStd(paletteMats, palette, 'gasAccent', 0.45, 0.25);
    basePlinth();
    // Turbine hall + cooling radiator fins + twin heavy exhaust stacks
    addBox(group, 1.24, 1.02, 0.98, -0.18, 0.59, 0.12, steelMat);
    addBox(group, 1.3, 0.16, 1.04, -0.18, 1.12, 0.12, accentMat);
    addBox(group, 0.44, 0.62, 1.26, 0.56, 0.39, 0, midMat);
    // Radiator louver ribs
    for (let i = -2; i <= 2; i++) {
      addBox(group, 0.48, 0.06, 0.08, 0.56, 0.72, i * 0.22, steelMat);
    }
    addCyl(group, 0.15, 0.22, 2.55, 10, -0.45, 1.34, -0.46, midMat);
    addCyl(group, 0.15, 0.22, 2.55, 10, 0.08, 1.34, -0.46, midMat);
    addBox(group, 0.38, 0.16, 0.38, -0.45, 2.48, -0.46, accentMat);
    addBox(group, 0.38, 0.16, 0.38, 0.08, 2.48, -0.46, accentMat);
    smokeAnchors.push(new THREE.Vector3(-0.45, 2.75, -0.46));
    smokeAnchors.push(new THREE.Vector3(0.08, 2.75, -0.46));
    primaryMat = steelMat;
  } else if (tile.kind === 'power_solar') {
    accentMat = makeStd(paletteMats, palette, 'solarPanel', 0.22, 0.6);
    const frameMat = makeStd(paletteMats, palette, 'concreteLight', 0.5, 0.35);
    basePlinth();
    // 3 angled rows of clean photovoltaic arrays on steel struts
    for (let r = -1; r <= 1; r++) {
      const zOff = r * 0.52;
      addBox(group, 1.44, 0.26, 0.06, 0, 0.18, zOff - 0.1, steelMat);
      const panel = addBox(group, 1.5, 0.05, 0.42, 0, 0.35, zOff, accentMat);
      panel.rotation.x = 0.42;
      const trim = addBox(group, 1.54, 0.03, 0.04, 0, 0.27, zOff + 0.19, frameMat, false, false);
      trim.rotation.x = 0.42;
    }
    addBox(group, 0.28, 0.34, 0.28, 0.66, 0.24, -0.68, frameMat);
    primaryMat = accentMat;
  } else if (tile.kind === 'substation') {
    accentMat = makeStd(paletteMats, palette, 'subAccent', 0.42, 0.3);
    basePlinth();
    // Open steel gantry frame + ceramic insulators + transformer core
    addBox(group, 0.72, 0.68, 0.72, 0, 0.42, 0, steelMat);
    addBox(group, 0.78, 0.1, 0.78, 0, 0.78, 0, accentMat);
    // Corner gantry pylons
    for (const [px, pz] of [[-0.64, -0.64], [0.64, -0.64], [-0.64, 0.64], [0.64, 0.64]]) {
      addCyl(group, 0.04, 0.05, 1.45, 6, px, 0.78, pz, steelMat);
    }
    addBox(group, 1.38, 0.08, 0.08, 0, 1.36, -0.64, steelMat);
    addBox(group, 1.38, 0.08, 0.08, 0, 1.36, 0.64, steelMat);
    addCyl(group, 0.09, 0.09, 0.46, 8, -0.32, 0.96, 0.3, wallMat);
    addCyl(group, 0.09, 0.09, 0.46, 8, 0.32, 0.96, -0.3, wallMat);
    primaryMat = steelMat;
  } else if (tile.kind === 'transit_hub') {
    accentMat = makeStd(paletteMats, palette, 'hubAccent', 0.35, 0.25);
    const glassMat = makeStd(paletteMats, palette, 'glass', 0.2, 0.5);
    basePlinth();
    // Cantilevered transit canopy + glass concourse + clock/telemetry pylon
    addBox(group, 1.32, 0.56, 1.12, 0, 0.36, 0, glassMat);
    const roof = addBox(group, 1.68, 0.16, 1.54, 0, 0.78, 0, wallMat);
    roof.castShadow = true;
    addBox(group, 1.72, 0.1, 1.58, 0, 0.88, 0, accentMat);
    addBox(group, 0.26, 2.05, 0.26, -0.58, 1.06, -0.52, wallMat);
    addBox(group, 0.3, 0.32, 0.3, -0.58, 1.94, -0.52, accentMat);
    primaryMat = wallMat;
  }

  // Rotate according to tile.rotation
  group.rotation.y = -(tile.rotation as Direction) * (Math.PI / 2);

  // Pulsing status pin beacon for alerts (no power / overload / overheat)
  const topY =
    tile.kind === 'commercial' && level === 3 ? 4.5 :
    tile.kind === 'power_gas' ? 3.3 :
    tile.kind === 'industrial' && level === 3 ? 3.0 :
    tile.kind === 'commercial' && level === 2 ? 2.95 :
    tile.kind === 'residential' && level === 3 ? 2.85 :
    tile.kind === 'transit_hub' ? 2.6 :
    2.0;
  const beacon = makeBeaconPin(0xf59e0b, topY);
  group.add(beacon.group);

  return {
    group,
    primaryMat,
    roadMat: null,
    accentMat,
    paletteMats,
    nsBulbMats: [],
    ewBulbMats: [],
    beaconMat: beacon.mat,
    beaconMesh: beacon.group,
    smokeAnchors,
    baseY: 0,
  };
}

export function buildGhostMesh(tool: TileKind, palette: ThemePalette): THREE.Group {
  const dummy: Tile = {
    x: 0,
    z: 0,
    index: 0,
    terrain: 'land',
    kind: tool,
    rotation: 0,
    level: 1,
    growthProgress: 0,
    variant: 0,
    speedLimit: 4.8,
    dispatchPct: 100,
    powered: true,
    powerSupplyMW: 0,
    powerDemandMW: 0,
    powerLoadRatio: 0,
    hasSubstationCover: false,
    hasHubCover: false,
    hasParkCover: false,
    congestion: 0,
    heat: 0,
    landValue: 0.5,
    population: 0,
    jobs: 0,
    signal: {
      isIntersection: false,
      cycleDuration: 14,
      greenSplit: 0.5,
      adaptive: false,
      phaseTimer: 0,
      phase: 'ns_green',
      queueNS: 0,
      queueEW: 0,
      waitSecondsAvg: 0,
    },
    alert: null,
    alertSeverity: 0,
    builtAtTick: 0,
  };
  const bundle = tool === 'road' || tool === 'avenue'
    ? buildRoadTileMesh(dummy, 0b1111, palette, false)
    : buildStructureTileMesh(dummy, palette);
  bundle.beaconMesh && (bundle.beaconMesh.visible = false);
  return bundle.group;
}
