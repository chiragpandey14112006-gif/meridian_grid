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
  curtainGlass: number;
  windowGlass: number;
  slateRoof: number;
  coalDark: number;
  windWhite: number;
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
  asphalt: 0x3c424a,
  avenue: 0x323840,
  curb: 0xd6d7d2,
  laneMark: 0xf1f3ef,
  bridgeDeck: 0xc2c6c8,
  concreteLight: 0xeee8dc,
  concreteMid: 0xd1d5d8,
  steelDark: 0x525c66,
  glass: 0x4a8ba8,
  curtainGlass: 0x2f5f78,
  windowGlass: 0x2a4556,
  slateRoof: 0x4f5b67,
  coalDark: 0x2a2e34,
  windWhite: 0xf1f4f6,
  resAccent: 0xd87234,
  comAccent: 0x2f8fb0,
  indAccent: 0xc98b2e,
  parkGrass: 0x78a256,
  treeDark: 0x3c6639,
  treeLight: 0x68954d,
  gasAccent: 0xe08b26,
  solarPanel: 0x235c78,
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
  curtainGlass: 0x246d8d,
  windowGlass: 0x193f56,
  slateRoof: 0x2d4a66,
  coalDark: 0x13202e,
  windWhite: 0x6f96b8,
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
  curtainGlass: 0x70757b,
  windowGlass: 0x62676d,
  slateRoof: 0x7e8389,
  coalDark: 0x55595f,
  windWhite: 0xd8dce0,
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
  primaryMat: THREE.MeshStandardMaterial | null;
  roadMat: THREE.MeshStandardMaterial | null;
  accentMat: THREE.MeshStandardMaterial | null;
  emissiveVentMats: THREE.MeshStandardMaterial[];
  windowMats: THREE.MeshStandardMaterial[];
  paletteMats: MaterialPaletteEntry[];
  nsBulbMats: THREE.MeshBasicMaterial[];
  ewBulbMats: THREE.MeshBasicMaterial[];
  beaconMat: THREE.MeshBasicMaterial | null;
  beaconMesh: THREE.Group | null;
  smokeAnchors: THREE.Vector3[];
  rotorGroups: THREE.Group[];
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
  addCyl(parent, 0.036 * scale, 0.052 * scale, 0.24 * scale, 5, x, 0.12 * scale, z, trunkMat, false);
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
    const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 * scale, 0), leafMat);
    c1.position.set(x, 0.34 * scale, z);
    c1.scale.set(1.08, 0.9, 1.0);
    c1.castShadow = true;
    const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12 * scale, 0), leafMat);
    c2.position.set(x + 0.05 * scale, 0.42 * scale, z - 0.04 * scale);
    c2.castShadow = true;
    parent.add(c1, c2);
  }
}

/** Architectural pitched house mass with eaves overhang, recessed windows & optional chimney */
function addResidentialMass(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  ox: number,
  baseY: number,
  oz: number,
  wallMat: THREE.Material,
  roofMat: THREE.Material,
  eaveMat: THREE.Material,
  windowMat: THREE.Material,
  hasChimney = true,
): void {
  const cy = baseY + h / 2;
  addBox(parent, w, h, d, ox, cy, oz, wallMat);

  // Subtle recessed dark window mullions on front/back and side facades
  const stories = h > 0.72 ? 2 : 1;
  for (let s = 0; s < stories; s++) {
    const wy = baseY + (s + 0.55) * (h / stories);
    const winW = Math.min(w * 0.68, 0.42);
    const winD = Math.min(d * 0.68, 0.42);
    addBox(parent, winW, 0.11, d + 0.015, ox, wy, oz, windowMat, false, false);
    addBox(parent, w + 0.015, 0.11, winD, ox, wy, oz, windowMat, false, false);
  }

  // Overhanging eaves soffit plate
  const roofBaseY = baseY + h;
  addBox(parent, w + 0.1, 0.035, d + 0.1, ox, roofBaseY + 0.015, oz, eaveMat);

  // Pitched hipped pyramid roof scaled cleanly to footprint
  const roofH = Math.max(0.24, Math.min(w, d) * 0.46);
  const maxDim = Math.max(w, d);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(maxDim * 0.72, roofH, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set((w + 0.08) / maxDim, 1, (d + 0.08) / maxDim);
  roof.position.set(ox, roofBaseY + roofH / 2 + 0.025, oz);
  roof.castShadow = true;
  roof.receiveShadow = true;
  parent.add(roof);

  if (hasChimney) {
    addBox(parent, 0.08, 0.18, 0.08, ox + w * 0.24, roofBaseY + roofH * 0.62, oz - d * 0.2, eaveMat, true, false);
  }
}

/** Build a sleek 3-blade spinning wind turbine bundle (also used by meadow wind farm) */
export function buildWindTurbineGroup(
  palette: ThemePalette,
  paletteMats: MaterialPaletteEntry[],
): { group: THREE.Group; rotorGroup: THREE.Group } {
  const group = new THREE.Group();
  const towerMat = makeStd(paletteMats, palette, 'windWhite', 0.42, 0.12);
  const darkMat = makeStd(paletteMats, palette, 'steelDark', 0.55, 0.45);
  const accentMat = makeStd(paletteMats, palette, 'gasAccent', 0.4, 0.25);

  // Concrete pad + tapered tower + streamlined nacelle
  addCyl(group, 0.26, 0.3, 0.1, 8, 0, 0.05, 0, darkMat, false);
  addCyl(group, 0.05, 0.11, 2.35, 10, 0, 1.24, 0, towerMat, true);
  addBox(group, 0.16, 0.16, 0.36, 0, 2.42, -0.04, towerMat, true, true);
  addBox(group, 0.08, 0.05, 0.08, 0, 2.52, -0.16, accentMat, false, false);

  const rotorGroup = new THREE.Group();
  rotorGroup.position.set(0, 2.42, 0.16);
  const hub = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 8), towerMat);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = 0.06;
  rotorGroup.add(hub);

  const bladeGeom = new THREE.BoxGeometry(0.075, 1.05, 0.02);
  for (let b = 0; b < 3; b++) {
    const arm = new THREE.Group();
    arm.rotation.z = (b * Math.PI * 2) / 3;
    const blade = new THREE.Mesh(bladeGeom, towerMat);
    blade.position.y = 0.54;
    blade.rotation.y = 0.18;
    blade.castShadow = true;
    arm.add(blade);
    rotorGroup.add(arm);
  }
  group.add(rotorGroup);
  return { group, rotorGroup };
}

/** Open steel-lattice transmission pylon for always-on overhead power corridors */
export function buildTransmissionPylonMesh(
  palette: ThemePalette,
  paletteMats: MaterialPaletteEntry[],
): THREE.Group {
  const group = new THREE.Group();
  const steelMat = makeStd(paletteMats, palette, 'steelDark', 0.52, 0.5);
  const insMat = makeStd(paletteMats, palette, 'curb', 0.45, 0.1);

  // Tapered 4-leg lattice mast (height 2.55)
  const corners: Array<[number, number, number, number]> = [
    [-0.24, -0.24, -0.07, -0.07],
    [0.24, -0.24, 0.07, -0.07],
    [-0.24, 0.24, -0.07, 0.07],
    [0.24, 0.24, 0.07, 0.07],
  ];
  for (const [bx, bz, tx, tz] of corners) {
    const start = new THREE.Vector3(bx, 0, bz);
    const end = new THREE.Vector3(tx, 2.55, tz);
    const len = start.distanceTo(end);
    const mid = start.clone().lerp(end, 0.5);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, len, 5), steelMat);
    leg.position.copy(mid);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
    leg.castShadow = true;
    group.add(leg);
  }
  // Horizontal brace collars & twin cross-arms
  for (const y of [0.65, 1.35, 1.98, 2.42]) {
    const span = y < 1.0 ? 0.38 : y < 1.8 ? 0.28 : 0.18;
    addBox(group, span, 0.035, span, 0, y, 0, steelMat, true, false);
  }
  addBox(group, 1.15, 0.045, 0.06, 0, 2.02, 0, steelMat, true, false);
  addBox(group, 0.92, 0.045, 0.06, 0, 2.42, 0, steelMat, true, false);
  // Insulator drops
  for (const ix of [-0.52, 0.52]) {
    addCyl(group, 0.03, 0.03, 0.18, 6, ix, 1.91, 0, insMat, false);
  }
  for (const ix of [-0.41, 0.41]) {
    addCyl(group, 0.03, 0.03, 0.16, 6, ix, 2.32, 0, insMat, false);
  }
  return group;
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

  const roadW = isAvenue ? 1.54 : 1.16;
  const curbW = isAvenue ? 1.78 : 1.42;
  const deckY = 0.03;

  // Bridge substructure over water (arched concrete deck, spandrel ribs, guardrails & river piers)
  if (isBridge) {
    const hasEW = (neighborMask & 2) !== 0 || (neighborMask & 8) !== 0 || ((neighborMask & 5) === 0);
    const bridgeSub = new THREE.Group();
    if (!hasEW) {
      bridgeSub.rotation.y = Math.PI / 2;
    }

    addBox(bridgeSub, CELL_SIZE + 0.04, 0.12, curbW + 0.14, 0, -0.04, 0, curbMat, true, true);
    addBox(bridgeSub, CELL_SIZE + 0.04, 0.09, 0.1, 0, 0.065, -(curbW / 2 + 0.02), curbMat, true, true);
    addBox(bridgeSub, CELL_SIZE + 0.04, 0.09, 0.1, 0, 0.065, curbW / 2 + 0.02, curbMat, true, true);

    for (const sideZ of [-(curbW / 2 + 0.03), curbW / 2 + 0.03]) {
      addBox(bridgeSub, CELL_SIZE + 0.02, 0.04, 0.05, 0, 0.21, sideZ, steelMat, true, false);
      addBox(bridgeSub, CELL_SIZE + 0.02, 0.03, 0.04, 0, 0.14, sideZ, steelMat, true, false);
      for (const px of [-0.78, -0.26, 0.26, 0.78]) {
        addBox(bridgeSub, 0.05, 0.14, 0.05, px, 0.14, sideZ, steelMat, true, false);
      }
    }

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

    for (const pierX of [-0.94, 0.94]) {
      addBox(bridgeSub, 0.18, 0.62, curbW * 0.88, pierX, -0.39, 0, curbMat, true, true);
      addBox(bridgeSub, 0.26, 0.16, curbW * 0.96, pierX, -0.58, 0, steelMat, true, true);
    }

    group.add(bridgeSub);
  } else {
    // Raised sidewalks with rounded outer corner curb bolsters
    const cornerR = 0.12;
    addBox(group, curbW - cornerR * 2, 0.055, curbW, 0, 0.027, 0, curbMat, false, true);
    addBox(group, curbW, 0.055, curbW - cornerR * 2, 0, 0.027, 0, curbMat, false, true);
    for (const [cx, cz] of [
      [-curbW / 2 + cornerR, -curbW / 2 + cornerR],
      [curbW / 2 - cornerR, -curbW / 2 + cornerR],
      [-curbW / 2 + cornerR, curbW / 2 - cornerR],
      [curbW / 2 - cornerR, curbW / 2 - cornerR],
    ]) {
      addCyl(group, cornerR, cornerR, 0.055, 8, cx, 0.027, cz, curbMat, false);
    }
  }

  // Clean asphalt center tile + connecting directional arms
  addBox(group, roadW, 0.06, roadW, 0, deckY, 0, roadMat, false, true);

  const halfArm = (CELL_SIZE - roadW) / 2 + 0.01;
  const armLen = halfArm + 0.02;
  const armCenter = roadW / 2 + halfArm / 2;

  const connN = (neighborMask & 1) !== 0;
  const connE = (neighborMask & 2) !== 0;
  const connS = (neighborMask & 4) !== 0;
  const connW = (neighborMask & 8) !== 0;

  if (connN) {
    if (!isBridge) addBox(group, curbW, 0.055, armLen, 0, 0.027, -armCenter, curbMat, false, true);
    addBox(group, roadW, 0.06, armLen, 0, deckY, -armCenter, roadMat, false, true);
    addBox(group, isAvenue ? 0.06 : 0.04, 0.01, armLen * 0.68, 0, deckY + 0.036, -armCenter, markMat, false, false);
  }
  if (connS) {
    if (!isBridge) addBox(group, curbW, 0.055, armLen, 0, 0.027, armCenter, curbMat, false, true);
    addBox(group, roadW, 0.06, armLen, 0, deckY, armCenter, roadMat, false, true);
    addBox(group, isAvenue ? 0.06 : 0.04, 0.01, armLen * 0.68, 0, deckY + 0.036, armCenter, markMat, false, false);
  }
  if (connE) {
    if (!isBridge) addBox(group, armLen, 0.055, curbW, armCenter, 0.027, 0, curbMat, false, true);
    addBox(group, armLen, 0.06, roadW, armCenter, deckY, 0, roadMat, false, true);
    addBox(group, armLen * 0.68, 0.01, isAvenue ? 0.06 : 0.04, armCenter, deckY + 0.036, 0, markMat, false, false);
  }
  if (connW) {
    if (!isBridge) addBox(group, armLen, 0.055, curbW, -armCenter, 0.027, 0, curbMat, false, true);
    addBox(group, armLen, 0.06, roadW, -armCenter, deckY, 0, roadMat, false, true);
    addBox(group, armLen * 0.68, 0.01, isAvenue ? 0.06 : 0.04, -armCenter, deckY + 0.036, 0, markMat, false, false);
  }

  // Painted center lane dashes for non-intersection stretches
  if (!tile.signal.isIntersection) {
    const amberMark = new THREE.MeshBasicMaterial({ color: 0xe6b64c });
    const centerMat = isAvenue ? amberMark : markMat;
    if ((connN || connS) && !(connE || connW)) {
      if (isAvenue) {
        addBox(group, 0.035, 0.012, 0.68, -0.05, deckY + 0.036, 0, centerMat, false, false);
        addBox(group, 0.035, 0.012, 0.68, 0.05, deckY + 0.036, 0, centerMat, false, false);
        addBox(group, 0.03, 0.011, 0.25, -0.4, deckY + 0.036, 0, markMat, false, false);
        addBox(group, 0.03, 0.011, 0.25, 0.4, deckY + 0.036, 0, markMat, false, false);
      } else {
        addBox(group, 0.04, 0.011, 0.42, 0, deckY + 0.036, 0, markMat, false, false);
      }
    }
    if ((connE || connW) && !(connN || connS)) {
      if (isAvenue) {
        addBox(group, 0.68, 0.012, 0.035, 0, deckY + 0.036, -0.05, centerMat, false, false);
        addBox(group, 0.68, 0.012, 0.035, 0, deckY + 0.036, 0.05, centerMat, false, false);
        addBox(group, 0.25, 0.011, 0.03, 0, deckY + 0.036, -0.4, markMat, false, false);
        addBox(group, 0.25, 0.011, 0.03, 0, deckY + 0.036, 0.4, markMat, false, false);
      } else {
        addBox(group, 0.42, 0.011, 0.04, 0, deckY + 0.036, 0, markMat, false, false);
      }
    }
  }

  const nsBulbMats: THREE.MeshBasicMaterial[] = [];
  const ewBulbMats: THREE.MeshBasicMaterial[] = [];

  if (tile.signal.isIntersection && !isBridge) {
    for (let s = -2; s <= 2; s++) {
      if (connN) addBox(group, 0.09, 0.01, 0.24, s * 0.2, deckY + 0.036, -roadW * 0.48, markMat, false, false);
      if (connS) addBox(group, 0.09, 0.01, 0.24, s * 0.2, deckY + 0.036, roadW * 0.48, markMat, false, false);
      if (connE) addBox(group, 0.24, 0.01, 0.09, roadW * 0.48, deckY + 0.036, s * 0.2, markMat, false, false);
      if (connW) addBox(group, 0.24, 0.01, 0.09, -roadW * 0.48, deckY + 0.036, s * 0.2, markMat, false, false);
    }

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
      addBox(group, 0.12, 0.2, 0.12, cx, 0.64, cz, steelMat, true, false);
      addBox(group, 0.08, 0.08, 0.04, cx, 0.67, cz + (cz > 0 ? -0.065 : 0.065), nsMat, false, false);
      addBox(group, 0.04, 0.08, 0.08, cx + (cx > 0 ? -0.065 : 0.065), 0.67, cz, ewMat, false, false);
    }
  }

  const beacon = makeBeaconPin(0xef4444, 1.45);
  group.add(beacon.group);

  return {
    group,
    primaryMat: roadMat,
    roadMat,
    accentMat: null,
    emissiveVentMats: [],
    windowMats: [],
    paletteMats,
    nsBulbMats,
    ewBulbMats,
    beaconMat: beacon.mat,
    beaconMesh: beacon.group,
    smokeAnchors: [],
    rotorGroups: [],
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
  const resSeed = (tile.x * 7 + tile.z * 13 + tile.variant) % 3;
  const smokeAnchors: THREE.Vector3[] = [];
  const rotorGroups: THREE.Group[] = [];
  const emissiveVentMats: THREE.MeshStandardMaterial[] = [];
  const windowMats: THREE.MeshStandardMaterial[] = [];
  const paletteMats: MaterialPaletteEntry[] = [];

  const plinthMat = makeStd(paletteMats, palette, 'curb', 0.85, 0.04);
  const wallMat = makeStd(paletteMats, palette, 'concreteLight', 0.78, 0.05);
  const midMat = makeStd(paletteMats, palette, 'concreteMid', 0.75, 0.1);
  const steelMat = makeStd(paletteMats, palette, 'steelDark', 0.55, 0.42);
  const windowMat = makeStd(paletteMats, palette, 'windowGlass', 0.22, 0.45);
  windowMats.push(windowMat);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5b4a, roughness: 0.9 });
  const leafDarkMat = makeStd(paletteMats, palette, 'treeDark', 0.85, 0.02);
  const leafLightMat = makeStd(paletteMats, palette, 'treeLight', 0.85, 0.02);

  let primaryMat: THREE.MeshStandardMaterial | null = wallMat;
  let accentMat: THREE.MeshStandardMaterial | null = null;

  const basePlinth = () => addBox(group, 1.84, 0.08, 1.84, 0, 0.04, 0, plinthMat, false, true);

  if (tile.kind === 'residential') {
    accentMat = makeStd(paletteMats, palette, 'resAccent', 0.68, 0.05);
    const slateRoofMat = makeStd(paletteMats, palette, 'slateRoof', 0.68, 0.08);
    const grassMat = makeStd(paletteMats, palette, 'parkGrass', 0.9, 0.0);
    addBox(group, 1.88, 0.06, 1.88, 0, 0.03, 0, grassMat, false, true);
    addBox(group, 1.56, 0.05, 1.56, 0, 0.055, 0, plinthMat, false, true);

    if (level === 1) {
      if (resSeed === 0) {
        // Paired diagonal cottages with terracotta pitched roofs + eaves
        addResidentialMass(group, 0.64, 0.46, 0.58, -0.36, 0.08, -0.24, wallMat, accentMat, plinthMat, windowMat, true);
        addResidentialMass(group, 0.64, 0.46, 0.58, 0.36, 0.08, 0.26, wallMat, accentMat, plinthMat, windowMat, true);
        addTree(group, 0.46, -0.5, 0.72, trunkMat, leafLightMat, false);
        addTree(group, -0.52, 0.48, 0.68, trunkMat, leafDarkMat, true);
      } else if (resSeed === 1) {
        // L-shaped courtyard slate-roof villa with yard trees
        addResidentialMass(group, 0.98, 0.48, 0.54, -0.14, 0.08, -0.34, wallMat, slateRoofMat, plinthMat, windowMat, true);
        addResidentialMass(group, 0.52, 0.44, 0.6, 0.36, 0.08, 0.16, wallMat, accentMat, plinthMat, windowMat, false);
        addTree(group, -0.45, 0.38, 0.76, trunkMat, leafLightMat, false);
        addTree(group, -0.16, 0.58, 0.55, trunkMat, leafDarkMat, false);
      } else {
        // Paired front-gable townhomes mixing slate & terracotta roofs
        addResidentialMass(group, 0.56, 0.5, 0.98, -0.38, 0.08, -0.02, wallMat, accentMat, plinthMat, windowMat, true);
        addResidentialMass(group, 0.56, 0.48, 0.92, 0.36, 0.08, 0.06, wallMat, slateRoofMat, plinthMat, windowMat, true);
        addBox(group, 0.38, 0.03, 0.28, 0, 0.075, 0.66, plinthMat, false, true);
        addTree(group, 0.52, -0.6, 0.65, trunkMat, leafDarkMat, true);
      }
    } else if (level === 2) {
      if (resSeed === 0) {
        // Two-wing L courtyard apartments with pitched terracotta roofs
        addResidentialMass(group, 1.32, 0.9, 0.64, 0, 0.08, -0.32, wallMat, accentMat, plinthMat, windowMat, true);
        addResidentialMass(group, 0.56, 0.76, 0.66, -0.38, 0.08, 0.34, wallMat, slateRoofMat, plinthMat, windowMat, false);
        addTree(group, 0.4, 0.38, 0.8, trunkMat, leafLightMat, false);
      } else if (resSeed === 1) {
        // Twin facing gable manor blocks around a garden plaza
        addResidentialMass(group, 0.58, 0.94, 1.24, -0.4, 0.08, 0, wallMat, slateRoofMat, plinthMat, windowMat, true);
        addResidentialMass(group, 0.58, 0.88, 1.24, 0.4, 0.08, 0, wallMat, accentMat, plinthMat, windowMat, true);
        addTree(group, 0, -0.38, 0.65, trunkMat, leafDarkMat, false);
        addTree(group, 0, 0.42, 0.7, trunkMat, leafLightMat, false);
      } else {
        // Stepped townhouse block with warm stucco dormer & pitched slate cap
        addResidentialMass(group, 1.26, 0.76, 1.06, 0, 0.08, -0.06, wallMat, slateRoofMat, plinthMat, windowMat, true);
        addResidentialMass(group, 0.74, 0.48, 0.64, 0.14, 0.84, -0.1, wallMat, accentMat, plinthMat, windowMat, false);
        addTree(group, -0.58, 0.58, 0.75, trunkMat, leafLightMat, true);
      }
    } else {
      // L3 multi-story stepped residential towers with terracotta penthouse roofs & terraces
      const rMat = resSeed === 1 ? slateRoofMat : accentMat;
      addResidentialMass(group, 1.38, 1.12, 1.22, 0, 0.08, 0, wallMat, accentMat, plinthMat, windowMat, false);
      addResidentialMass(group, 1.04, 0.86, 0.92, resSeed === 2 ? 0.08 : -0.06, 1.18, -0.06, wallMat, rMat, plinthMat, windowMat, true);
      addBox(group, 1.46, 0.07, 1.3, 0, 1.16, 0, accentMat);
      addTree(group, 0.66, 0.66, 0.72, trunkMat, leafDarkMat, true);
      addTree(group, -0.66, 0.64, 0.66, trunkMat, leafLightMat, false);
    }
    primaryMat = wallMat;
  } else if (tile.kind === 'commercial') {
    accentMat = makeStd(paletteMats, palette, 'comAccent', 0.3, 0.38);
    const glassMat = makeStd(paletteMats, palette, 'glass', 0.15, 0.65);
    const curtainMat = makeStd(paletteMats, palette, 'curtainGlass', 0.2, 0.58);
    windowMats.push(glassMat);
    basePlinth();

    if (level === 1) {
      // Modern retail gallery with recessed ground glass storefront + rooftop HVAC
      addBox(group, 1.46, 0.12, 1.4, 0, 0.14, 0, wallMat);
      addBox(group, 1.36, 0.34, 1.28, 0, 0.36, 0, glassMat);
      addBox(group, 1.5, 0.08, 1.44, 0, 0.54, 0, accentMat);
      addBox(group, 1.34, 0.38, 1.26, 0, 0.76, 0, curtainMat);
      addBox(group, 1.42, 0.09, 1.34, 0, 0.98, 0, wallMat);
      addBox(group, 0.44, 0.16, 0.34, 0.24, 1.1, -0.22, steelMat);
      addCyl(group, 0.1, 0.1, 0.06, 8, -0.26, 1.05, 0.18, midMat);
    } else if (level === 2) {
      // Mid-rise curtain-wall glass office with alternating floor plates & rooftop chillers
      addBox(group, 1.52, 0.44, 1.48, 0, 0.3, 0, midMat);
      addBox(group, 1.26, 1.85, 1.2, 0, 1.44, 0, curtainMat);
      for (let h = 0.74; h <= 2.24; h += 0.38) {
        addBox(group, 1.28, 0.22, 1.22, 0, h + 0.12, 0, glassMat);
        addBox(group, 1.34, 0.075, 1.28, 0, h, 0, wallMat);
      }
      // Vertical steel mullions + penthouse HVAC deck
      for (const fx of [-0.42, 0, 0.42]) {
        addBox(group, 0.06, 1.86, 1.26, fx, 1.44, 0, steelMat);
      }
      addBox(group, 1.32, 0.1, 1.26, 0, 2.4, 0, wallMat);
      addBox(group, 0.62, 0.24, 0.48, -0.14, 2.57, 0.08, steelMat);
      addCyl(group, 0.12, 0.12, 0.08, 8, 0.3, 2.49, -0.2, midMat);
    } else {
      // L3 stepped high-rise curtain-wall skyscraper with concrete floor plates, HVAC & rooftop Helipad
      const h = 3.25 + variant * 0.42;
      const lowerH = h * 0.6;
      const upperH = h * 0.42;
      addBox(group, 1.56, 0.52, 1.56, 0, 0.34, 0, midMat);
      addBox(group, 1.42, 0.16, 1.42, 0, 0.32, 0, glassMat);

      // Lower curtain shaft + alternating specular glazing & concrete floor-plate ledges
      addBox(group, 1.28, lowerH, 1.22, 0, 0.6 + lowerH / 2, 0, curtainMat);
      const bands = 4;
      for (let b = 0; b < bands; b++) {
        const y = 0.68 + ((b + 0.45) / bands) * lowerH;
        addBox(group, 1.3, lowerH / bands * 0.52, 1.24, 0, y, 0, glassMat);
        addBox(group, 1.36, 0.07, 1.3, 0, y - lowerH / bands * 0.28, 0, wallMat);
      }
      addBox(group, 1.38, 0.1, 1.32, 0, 0.6 + lowerH, 0, accentMat);

      // Stepped upper shaft
      const upperBase = 0.65 + lowerH;
      addBox(group, 0.92, upperH, 0.92, 0, upperBase + upperH / 2, 0, curtainMat);
      for (let b = 0; b < 3; b++) {
        const y = upperBase + 0.14 + ((b + 0.4) / 3) * upperH;
        addBox(group, 0.94, upperH / 3 * 0.52, 0.94, 0, y, 0, glassMat);
        addBox(group, 1.0, 0.06, 1.0, 0, y - upperH / 3 * 0.26, 0, wallMat);
      }

      const roofY = upperBase + upperH;
      addBox(group, 1.02, 0.1, 1.02, 0, roofY + 0.05, 0, steelMat);
      // Rooftop HVAC unit + Helipad landing circle
      addBox(group, 0.3, 0.18, 0.26, -0.26, roofY + 0.18, -0.24, midMat);
      addCyl(group, 0.32, 0.34, 0.05, 14, 0.12, roofY + 0.12, 0.12, steelMat, false);
      addCyl(group, 0.24, 0.24, 0.055, 14, 0.12, roofY + 0.125, 0.12, accentMat, false);
      addBox(group, 0.05, 0.06, 0.22, 0.04, roofY + 0.13, 0.12, wallMat, false, false);
      addBox(group, 0.05, 0.06, 0.22, 0.2, roofY + 0.13, 0.12, wallMat, false, false);
      addBox(group, 0.16, 0.06, 0.05, 0.12, roofY + 0.13, 0.12, wallMat, false, false);
      if (variant !== 1) {
        addCyl(group, 0.015, 0.035, 0.72, 6, -0.26, roofY + 0.62, -0.24, accentMat, true);
      }
    }
    primaryMat = midMat;
  } else if (tile.kind === 'industrial') {
    accentMat = makeStd(paletteMats, palette, 'indAccent', 0.58, 0.22);
    const coalMat = makeStd(paletteMats, palette, 'coalDark', 0.94, 0.04);
    basePlinth();

    if (level === 1) {
      // Chamfered saw-tooth warehouse hall + roll-up bays + exterior fuel bunker
      addBox(group, 1.46, 0.64, 1.18, -0.04, 0.4, -0.1, steelMat);
      for (const zRoof of [-0.38, 0.08]) {
        const saw = addBox(group, 1.5, 0.14, 0.42, -0.04, 0.78, zRoof, midMat);
        saw.rotation.x = 0.22;
      }
      addBox(group, 0.52, 0.38, 0.06, -0.35, 0.27, 0.51, accentMat);
      addBox(group, 0.52, 0.38, 0.06, 0.32, 0.27, 0.51, accentMat);
      // Small coal/scrap storage pad
      addBox(group, 0.68, 0.1, 0.36, 0.4, 0.12, 0.64, plinthMat);
      const heap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), coalMat);
      heap.scale.set(1.4, 0.65, 1.0);
      heap.position.set(0.4, 0.21, 0.64);
      group.add(heap);
    } else if (level === 2) {
      // Manufacturing plant + twin vertical storage silos + coal bunker + smokestack
      addBox(group, 1.04, 0.92, 1.32, -0.28, 0.54, -0.04, steelMat);
      addBox(group, 1.08, 0.14, 1.36, -0.28, 1.03, -0.04, accentMat);
      addCyl(group, 0.22, 0.22, 1.42, 10, 0.56, 0.79, -0.32, midMat);
      addCyl(group, 0.22, 0.22, 1.16, 10, 0.56, 0.66, 0.26, midMat);
      // Elevated pipe bridge
      addBox(group, 0.68, 0.08, 0.08, 0.22, 1.05, -0.32, steelMat);
      // Fuel yard & coal heap
      addBox(group, 0.56, 0.12, 0.4, 0.48, 0.14, 0.62, plinthMat);
      const heap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), coalMat);
      heap.scale.set(1.3, 0.7, 1.0);
      heap.position.set(0.48, 0.24, 0.62);
      group.add(heap);
      addCyl(group, 0.09, 0.14, 1.92, 8, -0.54, 1.04, -0.46, coalMat);
      addBox(group, 0.22, 0.1, 0.22, -0.54, 1.88, -0.46, accentMat);
      smokeAnchors.push(new THREE.Vector3(-0.54, 2.08, -0.46));
    } else {
      // L3 heavy foundry with stepped boiler house, twin silos, fuel yard & dual tall stacks
      addBox(group, 1.48, 1.02, 1.32, -0.04, 0.59, -0.08, steelMat);
      addBox(group, 0.88, 0.68, 0.86, -0.3, 1.42, 0.12, midMat);
      addBox(group, 1.54, 0.12, 1.36, -0.04, 1.12, -0.08, accentMat);
      addCyl(group, 0.24, 0.24, 1.58, 10, 0.48, 0.87, -0.38, midMat);
      // Coal bunker yard front-right
      addBox(group, 0.68, 0.14, 0.42, 0.42, 0.14, 0.68, plinthMat);
      const heap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), coalMat);
      heap.scale.set(1.4, 0.7, 0.95);
      heap.position.set(0.42, 0.26, 0.68);
      group.add(heap);
      addCyl(group, 0.1, 0.15, 2.42, 8, 0.44, 1.28, 0.34, coalMat);
      addCyl(group, 0.1, 0.15, 2.14, 8, 0.08, 1.14, 0.4, coalMat);
      addBox(group, 0.24, 0.14, 0.24, 0.44, 2.38, 0.34, accentMat);
      smokeAnchors.push(new THREE.Vector3(0.44, 2.58, 0.34));
      smokeAnchors.push(new THREE.Vector3(0.08, 2.3, 0.4));
    }
    primaryMat = steelMat;
  } else if (tile.kind === 'park') {
    const grassMat = makeStd(paletteMats, palette, 'parkGrass', 0.92, 0.0);
    const waterMat = makeStd(paletteMats, palette, 'water', 0.18, 0.16);
    accentMat = grassMat;
    addBox(group, 1.86, 0.07, 1.86, 0, 0.035, 0, plinthMat, false, true);
    addBox(group, 1.72, 0.05, 1.72, 0, 0.055, 0, grassMat, false, true);
    // Walking paths cross
    addBox(group, 1.72, 0.06, 0.26, 0, 0.058, 0, wallMat, false, true);
    addBox(group, 0.26, 0.06, 1.72, 0, 0.058, 0, wallMat, false, true);
    // Central stone fountain basin + stepped obelisk spout
    addCyl(group, 0.44, 0.48, 0.11, 14, 0, 0.085, 0, plinthMat, false);
    addCyl(group, 0.34, 0.34, 0.12, 14, 0, 0.095, 0, waterMat, false);
    addCyl(group, 0.1, 0.14, 0.22, 8, 0, 0.18, 0, wallMat, true);
    addCyl(group, 0.04, 0.07, 0.18, 8, 0, 0.34, 0, wallMat, true);
    // Benches facing central plaza
    addBox(group, 0.28, 0.07, 0.09, -0.58, 0.11, 0.18, accentMat, true, false);
    addBox(group, 0.28, 0.07, 0.09, 0.58, 0.11, -0.18, accentMat, true, false);
    addBox(group, 0.09, 0.07, 0.28, 0.18, 0.11, 0.58, accentMat, true, false);
    addTree(group, -0.58, -0.56, 0.94, trunkMat, leafDarkMat, true);
    addTree(group, 0.56, -0.54, 0.88, trunkMat, leafLightMat, false);
    addTree(group, -0.54, 0.56, 0.88, trunkMat, leafLightMat, false);
    addTree(group, 0.56, 0.56, 0.98, trunkMat, leafDarkMat, true);
    primaryMat = grassMat;
  } else if (tile.kind === 'power_gas') {
    accentMat = makeStd(paletteMats, palette, 'gasAccent', 0.45, 0.25);
    const coalMat = makeStd(paletteMats, palette, 'coalDark', 0.92, 0.05);
    const ventMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.72,
      roughness: 0.35,
    });
    emissiveVentMats.push(ventMat);
    basePlinth();

    // Chamfered main turbine hall with warm glowing intake vents
    addBox(group, 1.18, 0.94, 0.98, -0.22, 0.55, 0.22, steelMat);
    addBox(group, 1.24, 0.14, 1.04, -0.22, 1.06, 0.22, accentMat);
    // Warm lit turbine side vents
    for (let v = -1; v <= 1; v++) {
      addBox(group, 0.22, 0.16, 0.04, -0.22 + v * 0.32, 0.62, 0.72, ventMat, false, false);
    }

    // Hyperboloid-style twin cooling towers on north deck
    for (const tx of [-0.46, 0.1]) {
      addCyl(group, 0.18, 0.26, 0.86, 12, tx, 0.51, -0.46, midMat);
      addCyl(group, 0.23, 0.18, 0.52, 12, tx, 1.18, -0.46, midMat);
      addCyl(group, 0.21, 0.21, 0.05, 12, tx, 1.43, -0.46, coalMat, false);
      smokeAnchors.push(new THREE.Vector3(tx, 1.54, -0.46));
    }

    // Tall striped exhaust stack + coal/fuel bunker yard
    addCyl(group, 0.11, 0.16, 2.38, 10, 0.54, 1.27, -0.46, coalMat);
    addBox(group, 0.28, 0.14, 0.28, 0.54, 2.28, -0.46, accentMat);
    smokeAnchors.push(new THREE.Vector3(0.54, 2.52, -0.46));

    addBox(group, 0.58, 0.14, 0.64, 0.56, 0.15, 0.36, plinthMat);
    const fuelHeap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), coalMat);
    fuelHeap.scale.set(1.25, 0.72, 1.15);
    fuelHeap.position.set(0.56, 0.28, 0.36);
    group.add(fuelHeap);
    primaryMat = steelMat;
  } else if (tile.kind === 'power_solar') {
    accentMat = makeStd(paletteMats, palette, 'solarPanel', 0.2, 0.65);
    const frameMat = makeStd(paletteMats, palette, 'concreteLight', 0.45, 0.35);
    basePlinth();
    // 3 rows of tilted aluminum-trimmed solar modules + inverter cabinet
    for (let r = -1; r <= 1; r++) {
      const zOff = r * 0.52;
      addBox(group, 1.44, 0.24, 0.06, 0, 0.17, zOff - 0.1, steelMat);
      const panel = addBox(group, 1.5, 0.05, 0.42, 0, 0.34, zOff, accentMat);
      panel.rotation.x = 0.42;
      const trim = addBox(group, 1.54, 0.03, 0.04, 0, 0.26, zOff + 0.19, frameMat, false, false);
      trim.rotation.x = 0.42;
    }
    addBox(group, 0.28, 0.34, 0.28, 0.66, 0.24, -0.68, frameMat);
    primaryMat = accentMat;
  } else if (tile.kind === 'substation') {
    accentMat = makeStd(paletteMats, palette, 'subAccent', 0.42, 0.3);
    basePlinth();
    // Twin finned power transformers + high-voltage steel gantry + ceramic insulators
    addBox(group, 0.42, 0.66, 0.72, -0.24, 0.41, 0, steelMat);
    addBox(group, 0.42, 0.66, 0.72, 0.26, 0.41, 0, steelMat);
    addBox(group, 0.46, 0.09, 0.76, -0.24, 0.76, 0, accentMat);
    addBox(group, 0.46, 0.09, 0.76, 0.26, 0.76, 0, accentMat);
    for (const [px, pz] of [[-0.64, -0.64], [0.64, -0.64], [-0.64, 0.64], [0.64, 0.64]]) {
      addCyl(group, 0.04, 0.05, 1.5, 6, px, 0.81, pz, steelMat);
    }
    addBox(group, 1.38, 0.08, 0.08, 0, 1.42, -0.64, steelMat);
    addBox(group, 1.38, 0.08, 0.08, 0, 1.42, 0.64, steelMat);
    addBox(group, 0.08, 0.08, 1.34, -0.64, 1.42, 0, steelMat);
    addBox(group, 0.08, 0.08, 1.34, 0.64, 1.42, 0, steelMat);
    for (const [ix, iz] of [[-0.32, 0.3], [0.32, -0.3], [-0.32, -0.3], [0.32, 0.3]]) {
      addCyl(group, 0.075, 0.075, 0.46, 8, ix, 0.98, iz, wallMat);
    }
    primaryMat = steelMat;
  } else if (tile.kind === 'transit_hub') {
    accentMat = makeStd(paletteMats, palette, 'hubAccent', 0.35, 0.25);
    const glassMat = makeStd(paletteMats, palette, 'glass', 0.18, 0.58);
    windowMats.push(glassMat);
    basePlinth();
    addBox(group, 1.34, 0.56, 1.12, 0, 0.36, 0, glassMat);
    const roof = addBox(group, 1.68, 0.16, 1.54, 0, 0.78, 0, wallMat);
    roof.castShadow = true;
    addBox(group, 1.72, 0.1, 1.58, 0, 0.88, 0, accentMat);
    addBox(group, 0.26, 2.05, 0.26, -0.58, 1.06, -0.52, wallMat);
    addBox(group, 0.3, 0.32, 0.3, -0.58, 1.94, -0.52, accentMat);
    primaryMat = wallMat;
  }

  group.rotation.y = -(tile.rotation as Direction) * (Math.PI / 2);

  const topY =
    tile.kind === 'commercial' && level === 3 ? 4.5 :
    tile.kind === 'power_gas' ? 3.2 :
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
    emissiveVentMats,
    windowMats,
    paletteMats,
    nsBulbMats: [],
    ewBulbMats: [],
    beaconMat: beacon.mat,
    beaconMesh: beacon.group,
    smokeAnchors,
    rotorGroups,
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
    enabled: true,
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
  if (bundle.beaconMesh) bundle.beaconMesh.visible = false;
  return bundle.group;
}
