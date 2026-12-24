import * as THREE from 'three';
import { SimEngine } from '../engine/SimEngine';
import { CELL_SIZE, GRID_SIZE, HALF_WORLD, type VisualTheme } from '../engine/types';
import type { ThemePalette } from './buildingFactory';

export interface DioramaEnvironment {
  group: THREE.Group;
  updatePalette: (pal: ThemePalette, theme: VisualTheme, isLensMode: boolean) => void;
  setDesaturateMix: (pal: ThemePalette, theme: VisualTheme, mix: number) => void;
  animateWater: (dt: number, clockSec: number) => void;
  dispose: () => void;
}

function hash2D(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Smooth continuous world-space X center of the river for north/south extensions */
export function riverChannelCenterX(wz: number): number {
  if (wz <= -HALF_WORLD) {
    const t = Math.min(1, (-HALF_WORLD - wz) / 48);
    return 10.0 + Math.sin(t * Math.PI * 1.1) * 2.6;
  }
  if (wz >= HALF_WORLD) {
    const t = Math.min(1, (wz - HALF_WORLD) / 48);
    return 14.0 - Math.sin(t * Math.PI * 1.05) * 2.4;
  }
  return wz < 0 ? 10.0 : 14.0;
}

/** Compute deterministic elevation of outer hills & carved river corridor */
export function sampleOuterHeight(vx: number, vz: number): number {
  const insideCity = Math.abs(vx) < HALF_WORLD - 0.35 && Math.abs(vz) < HALF_WORLD - 0.35;
  if (insideCity) return -1.25;

  const dx = Math.max(0, Math.abs(vx) - HALF_WORLD);
  const dz = Math.max(0, Math.abs(vz) - HALF_WORLD);
  const edgeDist = Math.hypot(dx, dz);

  // Carve north/south continuation of river valley smoothly into a wide natural gorge
  let valleyFactor = 1.0;
  let carvedBedY = 0;
  if (Math.abs(vz) >= HALF_WORLD - 0.6) {
    const dRiver = Math.abs(vx - riverChannelCenterX(vz));
    if (dRiver < 1.95) {
      return -0.74;
    }
    if (dRiver < 12.0) {
      valleyFactor = smoothstep(2.8, 12.0, dRiver);
      const bankSlope = smoothstep(1.95, 3.2, dRiver);
      carvedBedY = -0.74 * (1 - bankSlope);
    }
  }

  // Rolling green foothills ramping out into faceted mountain perimeter
  const hillMask = smoothstep(4.0, 20.0, edgeDist);
  const peakMask = smoothstep(18.0, 48.0, edgeDist);

  const n1 = Math.sin(vx * 0.095 + 0.4) * Math.cos(vz * 0.088 - 0.3);
  const n2 = Math.sin(vx * 0.19 - vz * 0.16 + 1.2) * 0.55;
  const n3 = Math.cos(vx * 0.34 + vz * 0.29) * 0.28;
  const ridge = Math.abs(n1 * 0.72 + n2 * 0.55 + n3 * 0.3);

  const hillH = (1.8 + ridge * 5.6) * hillMask;
  const mountainH = (4.8 + Math.pow(ridge, 0.85) * 18.5) * peakMask;

  // Keep immediate border around city nearly flush (-0.01) so outer meadow blends seamlessly
  const borderDrop = -0.01 * (1 - hillMask);
  return borderDrop + (hillH + mountainH) * valleyFactor + carvedBedY * (1 - valleyFactor);
}

/** Generate a seamless tangent-space ripple normal texture on an HTML-free buffer */
function createWaterNormalTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const tau = Math.PI * 2;

  const sampleHeight = (u: number, v: number): number => {
    const a = u * tau;
    const b = v * tau;
    return (
      Math.sin(a * 3 + b * 2) * 0.38 +
      Math.cos(a * 5 - b * 4) * 0.24 +
      Math.sin(a * 2 + b * 7) * 0.2 +
      Math.cos(a * 8 + b * 3) * 0.12
    );
  };

  const eps = 1 / size;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const dx = (sampleHeight(u + eps, v) - sampleHeight(u - eps, v)) * 2.2;
      const dy = (sampleHeight(u, v + eps) - sampleHeight(u, v - eps)) * 2.2;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.6, 2.4);
  tex.needsUpdate = true;
  return tex;
}

export function buildDioramaEnvironment(sim: SimEngine, initialPalette: ThemePalette): DioramaEnvironment {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Flat playable meadow grid with subtle per-tile organic turf tint variation
  const groundMat = new THREE.MeshStandardMaterial({
    color: initialPalette.ground,
    roughness: 0.92,
    metalness: 0.0,
  });
  const shoreWallMat = new THREE.MeshStandardMaterial({
    color: initialPalette.bank,
    roughness: 0.86,
    metalness: 0.04,
  });
  const shoreWallDarkMat = new THREE.MeshStandardMaterial({
    color: 0x6e747b,
    roughness: 0.9,
    metalness: 0.05,
  });
  const shoreSandMat = new THREE.MeshStandardMaterial({
    color: 0xb7aa88,
    roughness: 0.94,
    metalness: 0.0,
  });
  const riverBedMat = new THREE.MeshStandardMaterial({
    color: 0x4f6166,
    roughness: 0.95,
    metalness: 0.0,
  });
  disposables.push(groundMat, shoreWallMat, shoreWallDarkMat, shoreSandMat, riverBedMat);

  const landTiles = sim.tiles.filter((t) => t.terrain === 'land');
  const landGeom = new THREE.BoxGeometry(CELL_SIZE + 0.01, 0.36, CELL_SIZE + 0.01);
  disposables.push(landGeom);
  const landInst = new THREE.InstancedMesh(landGeom, groundMat, landTiles.length);
  landInst.receiveShadow = true;
  landInst.castShadow = false;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  landTiles.forEach((t, i) => {
    dummy.position.set(sim.tileToWorldX(t.x), -0.18, sim.tileToWorldZ(t.z));
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    landInst.setMatrixAt(i, dummy.matrix);

    // Subtle organic meadow variation (#6D8C4F .. #8FAE68 multiplier around 1.0)
    const n = hash2D(t.x, t.z);
    const wave = Math.sin(t.x * 0.42 + t.z * 0.35) * 0.5 + 0.5;
    const blend = n * 0.65 + wave * 0.35;
    const mult = 0.89 + blend * 0.21; // 0.89 .. 1.10
    col.setRGB(mult * 0.99, mult * 1.01, mult * 0.96);
    landInst.setColorAt(i, col);
  });
  landInst.instanceMatrix.needsUpdate = true;
  if (landInst.instanceColor) landInst.instanceColor.needsUpdate = true;
  disposables.push(landInst);
  group.add(landInst);

  // 2. Sculpted outer foothills & mountain ring (vertex-colored low-poly geometry)
  const terrainSize = 180;
  const terrainSegs = 90;
  const outerGeom = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  outerGeom.rotateX(-Math.PI / 2);
  const posAttr = outerGeom.attributes.position as THREE.BufferAttribute;
  const vCount = posAttr.count;
  const dayColors = new Float32Array(vCount * 3);
  const greyColors = new Float32Array(vCount * 3);
  const blueColors = new Float32Array(vCount * 3);

  for (let i = 0; i < vCount; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = sampleOuterHeight(vx, vz);
    posAttr.setY(i, vy);
  }
  outerGeom.computeVertexNormals();
  const normAttr = outerGeom.attributes.normal as THREE.BufferAttribute;

  const cSand = new THREE.Color(0xa69c7e);
  const cMeadowDark = new THREE.Color(0x6d8c4f);
  const cMeadowMid = new THREE.Color(0x7a9b59);
  const cMeadowLight = new THREE.Color(0x8fae68);
  const cSlope = new THREE.Color(0x7b8963);
  const cRockLow = new THREE.Color(0x9ba096);
  const cRockDark = new THREE.Color(0x7c8488);
  const cPeakLight = new THREE.Color(0xb1b7af);

  const cGWater = new THREE.Color(0x9ea4aa);
  const cGLow = new THREE.Color(0xc2c6ca);
  const cGMid = new THREE.Color(0xafb4ba);
  const cGHigh = new THREE.Color(0xc8ccd0);

  const cBWater = new THREE.Color(0x102235);
  const cBLow = new THREE.Color(0x142233);
  const cBMid = new THREE.Color(0x1c2f45);
  const cBHigh = new THREE.Color(0x28415c);

  const tmp = new THREE.Color();
  for (let i = 0; i < vCount; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const ny = normAttr.getY(i);
    const jitter = hash2D(Math.round(vx), Math.round(vz)) * 0.08 - 0.04;

    // Daylight terrain coloring
    if (vy < -0.22) {
      tmp.copy(cSand).lerp(cRockDark, smoothstep(-0.22, -0.74, vy));
    } else if (vy < 3.6 && ny > 0.78) {
      const m = smoothstep(0.0, 3.2, vy);
      tmp.copy(cMeadowDark).lerp(cMeadowLight, clamp(0.45 + Math.sin(vx * 0.14 + vz * 0.12) * 0.45 + jitter, 0, 1));
      if (m > 0.5) tmp.lerp(cMeadowMid, 0.35);
    } else if (vy < 7.8 && ny > 0.68) {
      tmp.copy(cSlope).lerp(cRockLow, smoothstep(3.6, 7.8, vy));
    } else {
      const rockMix = smoothstep(7.5, 16.5, vy);
      tmp.copy(ny < 0.74 ? cRockDark : cRockLow).lerp(cPeakLight, rockMix * 0.65);
    }
    tmp.offsetHSL(0, 0, jitter * 0.35);
    dayColors[i * 3] = tmp.r;
    dayColors[i * 3 + 1] = tmp.g;
    dayColors[i * 3 + 2] = tmp.b;

    // Greyscale data-lens colors
    if (vy < -0.22) tmp.copy(cGWater);
    else if (vy < 4.0) tmp.copy(cGLow);
    else if (vy < 10.0) tmp.copy(cGMid);
    else tmp.copy(cGHigh);
    greyColors[i * 3] = tmp.r;
    greyColors[i * 3 + 1] = tmp.g;
    greyColors[i * 3 + 2] = tmp.b;

    // Blueprint colors
    if (vy < -0.22) tmp.copy(cBWater);
    else if (vy < 4.0) tmp.copy(cBLow);
    else if (vy < 10.0) tmp.copy(cBMid);
    else tmp.copy(cBHigh);
    blueColors[i * 3] = tmp.r;
    blueColors[i * 3 + 1] = tmp.g;
    blueColors[i * 3 + 2] = tmp.b;
  }

  const outerColorAttr = new THREE.BufferAttribute(dayColors.slice(), 3);
  outerGeom.setAttribute('color', outerColorAttr);
  const outerMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    flatShading: true,
  });
  const outerMesh = new THREE.Mesh(outerGeom, outerMat);
  outerMesh.receiveShadow = true;
  group.add(outerMesh);
  disposables.push(outerGeom, outerMat);

  // 3. Recessed Stone-Banked Canal Embankments + Shoreline Ledges + Riverbed
  const copingNSGeom = new THREE.BoxGeometry(0.22, 0.1, CELL_SIZE + 0.12);
  const copingEWGeom = new THREE.BoxGeometry(CELL_SIZE + 0.12, 0.1, 0.22);
  const wallNSGeom = new THREE.BoxGeometry(0.18, 0.56, CELL_SIZE + 0.04);
  const wallEWGeom = new THREE.BoxGeometry(CELL_SIZE + 0.04, 0.56, 0.18);
  const sandNSGeom = new THREE.BoxGeometry(0.28, 0.12, CELL_SIZE + 0.04);
  const sandEWGeom = new THREE.BoxGeometry(CELL_SIZE + 0.04, 0.12, 0.28);
  const bedGeom = new THREE.PlaneGeometry(CELL_SIZE + 0.06, CELL_SIZE + 0.06);
  bedGeom.rotateX(-Math.PI / 2);
  disposables.push(copingNSGeom, copingEWGeom, wallNSGeom, wallEWGeom, sandNSGeom, sandEWGeom, bedGeom);

  const bankGroup = new THREE.Group();
  for (const t of sim.tiles) {
    if (t.terrain !== 'water') continue;
    const wx = sim.tileToWorldX(t.x);
    const wz = sim.tileToWorldZ(t.z);

    // Canal floor below translucent water
    const bed = new THREE.Mesh(bedGeom, riverBedMat);
    bed.position.set(wx, -0.66, wz);
    bed.receiveShadow = true;
    bankGroup.add(bed);

    const edges: Array<{ nx: number; nz: number; ox: number; oz: number; isNS: boolean }> = [
      { nx: t.x - 1, nz: t.z, ox: -CELL_SIZE / 2, oz: 0, isNS: true },
      { nx: t.x + 1, nz: t.z, ox: CELL_SIZE / 2, oz: 0, isNS: true },
      { nx: t.x, nz: t.z - 1, ox: 0, oz: -CELL_SIZE / 2, isNS: false },
      { nx: t.x, nz: t.z + 1, ox: 0, oz: CELL_SIZE / 2, isNS: false },
    ];
    for (const e of edges) {
      const nb = sim.getTile(e.nx, e.nz);
      if (!nb || nb.terrain !== 'land') continue;

      const coping = new THREE.Mesh(e.isNS ? copingNSGeom : copingEWGeom, shoreWallMat);
      coping.position.set(wx + e.ox * 0.96, -0.04, wz + e.oz * 0.96);
      coping.receiveShadow = true;
      bankGroup.add(coping);

      const wall = new THREE.Mesh(e.isNS ? wallNSGeom : wallEWGeom, shoreWallDarkMat);
      wall.position.set(wx + e.ox * 0.98, -0.34, wz + e.oz * 0.98);
      wall.receiveShadow = true;
      bankGroup.add(wall);

      const sand = new THREE.Mesh(e.isNS ? sandNSGeom : sandEWGeom, shoreSandMat);
      sand.position.set(wx + e.ox * 0.78, -0.44, wz + e.oz * 0.78);
      sand.receiveShadow = true;
      bankGroup.add(sand);
    }
  }
  group.add(bankGroup);

  // 4. Layered Depth-Tinted Shimmering Water (shallow #67B0C9 edges -> #3B82A6 deep channel)
  const waterNormalTex = createWaterNormalTexture();
  disposables.push(waterNormalTex);
  const waterMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    normalMap: waterNormalTex,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.14,
    metalness: 0.14,
    transparent: true,
    opacity: 0.9,
  });
  disposables.push(waterMat);

  // Build unified multi-segment water ribbon from z = -80 to z = +80 matching river tile pairs
  const waterPositions: number[] = [];
  const waterNormals: number[] = [];
  const waterUvs: number[] = [];
  const waterIndices: number[] = [];
  const waterDayColors: number[] = [];
  const waterGreyColors: number[] = [];
  const waterBlueColors: number[] = [];

  const cDeepDay = new THREE.Color(0x3b82a6);
  const cShallowDay = new THREE.Color(0x67b0c9);
  const cDeepGrey = new THREE.Color(0x889199);
  const cShallowGrey = new THREE.Color(0xabb3bb);
  const cDeepBlue = new THREE.Color(0x133c5d);
  const cShallowBlue = new THREE.Color(0x215b85);

  const crossSegs = 6;
  const rows: Array<{ z: number; xL: number; xR: number }> = [];

  // North corridor z = -80 -> -24
  for (let i = 0; i < 20; i++) {
    const z = -80 + (i / 20) * (80 - HALF_WORLD);
    const cx = riverChannelCenterX(z);
    rows.push({ z, xL: cx - CELL_SIZE, xR: cx + CELL_SIZE });
  }
  // In-city rows (exact alignment per Z tile so water turns match recessed tile embankments cleanly)
  for (let tz = 0; tz < GRID_SIZE; tz++) {
    const zTop = tz * CELL_SIZE - HALF_WORLD;
    const zBot = zTop + CELL_SIZE;
    let minX = GRID_SIZE;
    let maxX = -1;
    for (let tx = 0; tx < GRID_SIZE; tx++) {
      if (sim.getTile(tx, tz)?.terrain === 'water') {
        if (tx < minX) minX = tx;
        if (tx > maxX) maxX = tx;
      }
    }
    const xL = minX * CELL_SIZE - HALF_WORLD;
    const xR = (maxX + 1) * CELL_SIZE - HALF_WORLD;
    rows.push({ z: zTop, xL, xR });
    rows.push({ z: zBot, xL, xR });
  }
  // South corridor z = +24 -> +80
  for (let i = 1; i <= 20; i++) {
    const z = HALF_WORLD + (i / 20) * (80 - HALF_WORLD);
    const cx = riverChannelCenterX(z);
    rows.push({ z, xL: cx - CELL_SIZE, xR: cx + CELL_SIZE });
  }

  for (let r = 0; r < rows.length; r++) {
    const { z, xL, xR } = rows[r];
    for (let c = 0; c <= crossSegs; c++) {
      const u = c / crossSegs;
      const x = xL + (xR - xL) * u;
      waterPositions.push(x, -0.23, z);
      waterNormals.push(0, 1, 0);
      waterUvs.push(u * 1.4, z * 0.08);

      // Depth profile: 0 at bank (u=0 or u=1), 1 in mid channel (u=0.5)
      const depth = Math.sin(u * Math.PI);
      tmp.copy(cShallowDay).lerp(cDeepDay, depth);
      waterDayColors.push(tmp.r, tmp.g, tmp.b);

      tmp.copy(cShallowGrey).lerp(cDeepGrey, depth);
      waterGreyColors.push(tmp.r, tmp.g, tmp.b);

      tmp.copy(cShallowBlue).lerp(cDeepBlue, depth);
      waterBlueColors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  const rowStride = crossSegs + 1;
  for (let r = 0; r < rows.length - 1; r++) {
    for (let c = 0; c < crossSegs; c++) {
      const a = r * rowStride + c;
      const b = a + 1;
      const d = (r + 1) * rowStride + c;
      const e = d + 1;
      waterIndices.push(a, d, b, b, d, e);
    }
  }

  const waterGeom = new THREE.BufferGeometry();
  waterGeom.setAttribute('position', new THREE.Float32BufferAttribute(waterPositions, 3));
  waterGeom.setAttribute('normal', new THREE.Float32BufferAttribute(waterNormals, 3));
  waterGeom.setAttribute('uv', new THREE.Float32BufferAttribute(waterUvs, 2));
  const waterColorAttr = new THREE.Float32BufferAttribute(waterDayColors.slice(), 3);
  waterGeom.setAttribute('color', waterColorAttr);
  waterGeom.setIndex(waterIndices);
  disposables.push(waterGeom);

  const waterMesh = new THREE.Mesh(waterGeom, waterMat);
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // 5. Multi-Species Instanced Foliage & Boulders around Hills & Outer Riverbanks
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5846, roughness: 0.94 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, flatShading: true });
  const decMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, flatShading: true });
  const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, flatShading: true });
  disposables.push(trunkMat, pineMat, decMat, bushMat, rockMat);

  interface PropPlacement {
    x: number;
    y: number;
    z: number;
    scale: number;
    yaw: number;
    rx: number;
    rz: number;
    dayColor: number;
  }

  const pines: PropPlacement[] = [];
  const deciduous: PropPlacement[] = [];
  const bushes: PropPlacement[] = [];
  const rocks: PropPlacement[] = [];

  const isPropClear = (px: number, pz: number): boolean => {
    if (Math.abs(px) < HALF_WORLD + 1.0 && Math.abs(pz) < HALF_WORLD + 1.0) return false;
    if (Math.abs(px) > 64 || Math.abs(pz) > 64) return false;
    if (Math.abs(pz) >= HALF_WORLD - 0.5) {
      const dRiver = Math.abs(px - riverChannelCenterX(pz));
      if (dRiver < 3.6) return false;
    }
    return true;
  };

  // Seed deterministic clustered groves closer along immediate meadow borders + foothills
  for (let cluster = 0; cluster < 84; cluster++) {
    const h1 = hash2D(cluster * 3.1, 7.7);
    const h2 = hash2D(cluster * 5.9, 13.3);
    const angle = h1 * Math.PI * 2;
    const dist = 25.4 + h2 * 28;
    const cx = Math.cos(angle) * dist;
    const cz = Math.sin(angle) * dist;
    const baseY = sampleOuterHeight(cx, cz);
    if (!isPropClear(cx, cz) || baseY < -0.02 || baseY > 7.4) continue;

    const kindSeed = hash2D(cluster, 41.2);
    const memberCount = 2 + Math.floor(hash2D(cluster, 19.1) * 4);
    for (let m = 0; m < memberCount; m++) {
      const ox = (hash2D(cluster * 11 + m, 3.3) - 0.5) * 4.4;
      const oz = (hash2D(cluster * 17 + m, 9.1) - 0.5) * 4.4;
      const px = cx + ox;
      const pz = cz + oz;
      if (!isPropClear(px, pz)) continue;
      const py = sampleOuterHeight(px, pz);
      if (py < -0.02 || py > 7.8) continue;

      const sc = 0.8 + hash2D(cluster + m, 61.5) * 0.55;
      const yaw = hash2D(cluster + m, 88.2) * Math.PI * 2;
      if (kindSeed < 0.44) {
        const shade = [0x3d683a, 0x4b7942, 0x355c35][m % 3];
        pines.push({ x: px, y: py, z: pz, scale: sc, yaw, rx: 0, rz: 0, dayColor: shade });
      } else if (kindSeed < 0.78) {
        const shade = [0x699848, 0x7ca654, 0x59863f][m % 3];
        deciduous.push({ x: px, y: py, z: pz, scale: sc, yaw, rx: 0, rz: 0, dayColor: shade });
      } else {
        const shade = [0x5d8944, 0x729c52, 0x4d773c][m % 3];
        bushes.push({ x: px, y: py, z: pz, scale: sc * 0.95, yaw, rx: 0, rz: 0, dayColor: shade });
      }
    }
  }

  // Dedicated riverbank shrubs & low-poly boulders along rocky foothill slopes and river margins
  for (let i = 0; i < 95; i++) {
    const h1 = hash2D(i * 2.3, 101.7);
    const h2 = hash2D(i * 4.7, 203.1);
    let px: number;
    let pz: number;
    if (i < 42) {
      // Bankside boulders & reeds outside the city river mouth
      const north = i % 2 === 0;
      pz = north ? -(HALF_WORLD + 2.2 + h1 * 32) : HALF_WORLD + 2.2 + h1 * 32;
      const side = i % 4 < 2 ? -1 : 1;
      px = riverChannelCenterX(pz) + side * (3.7 + h2 * 3.0);
    } else {
      const ang = h1 * Math.PI * 2;
      const dist = 28 + h2 * 32;
      px = Math.cos(ang) * dist;
      pz = Math.sin(ang) * dist;
    }
    if (!isPropClear(px, pz)) continue;
    const py = sampleOuterHeight(px, pz);
    if (py < -0.08 || py > 10.5) continue;

    const sc = 0.65 + hash2D(i, 33.4) * 0.85;
    const yaw = hash2D(i, 55.1) * Math.PI * 2;
    if (i % 3 === 0 && py < 4.5) {
      bushes.push({ x: px, y: py, z: pz, scale: sc * 0.85, yaw, rx: 0, rz: 0, dayColor: 0x628e48 });
    } else {
      rocks.push({
        x: px,
        y: py,
        z: pz,
        scale: sc,
        yaw,
        rx: hash2D(i, 71.2) * 0.4,
        rz: hash2D(i, 91.8) * 0.4,
        dayColor: [0x8b9088, 0x7c8488, 0x9aa096][i % 3],
      });
    }
  }

  // Helper to build InstancedMesh cleanly with stored dayColors for instant Lens/Blueprint recolor
  const instancedReqs: Array<{ mesh: THREE.InstancedMesh; items: PropPlacement[]; mode: 'foliage' | 'rock' }> = [];

  if (pines.length > 0) {
    const pTrunkGeo = new THREE.CylinderGeometry(0.07, 0.1, 0.42, 6);
    const pLowGeo = new THREE.ConeGeometry(0.46, 0.82, 6);
    const pTopGeo = new THREE.ConeGeometry(0.32, 0.68, 6);
    disposables.push(pTrunkGeo, pLowGeo, pTopGeo);

    const pTrunks = new THREE.InstancedMesh(pTrunkGeo, trunkMat, pines.length);
    const pLow = new THREE.InstancedMesh(pLowGeo, pineMat, pines.length);
    const pTop = new THREE.InstancedMesh(pTopGeo, pineMat, pines.length);
    pLow.castShadow = true;
    pLow.receiveShadow = true;
    pTop.castShadow = true;
    pTop.receiveShadow = true;

    pines.forEach((p, idx) => {
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(p.scale);
      dummy.position.set(p.x, p.y + 0.21 * p.scale, p.z);
      dummy.updateMatrix();
      pTrunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 0.64 * p.scale, p.z);
      dummy.updateMatrix();
      pLow.setMatrixAt(idx, dummy.matrix);

      dummy.rotation.set(0, p.yaw + 0.45, 0);
      dummy.position.set(p.x, p.y + 1.05 * p.scale, p.z);
      dummy.updateMatrix();
      pTop.setMatrixAt(idx, dummy.matrix);

      col.setHex(p.dayColor);
      pLow.setColorAt(idx, col);
      pTop.setColorAt(idx, col.clone().offsetHSL(0, 0, 0.05));
    });
    group.add(pTrunks, pLow, pTop);
    disposables.push(pTrunks, pLow, pTop);
    instancedReqs.push({ mesh: pLow, items: pines, mode: 'foliage' }, { mesh: pTop, items: pines, mode: 'foliage' });
  }

  if (deciduous.length > 0) {
    const dTrunkGeo = new THREE.CylinderGeometry(0.06, 0.09, 0.46, 6);
    const dCrownGeo = new THREE.DodecahedronGeometry(0.42, 0);
    disposables.push(dTrunkGeo, dCrownGeo);

    const dTrunks = new THREE.InstancedMesh(dTrunkGeo, trunkMat, deciduous.length);
    const dCrowns = new THREE.InstancedMesh(dCrownGeo, decMat, deciduous.length);
    dCrowns.castShadow = true;
    dCrowns.receiveShadow = true;

    deciduous.forEach((p, idx) => {
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(p.scale);
      dummy.position.set(p.x, p.y + 0.23 * p.scale, p.z);
      dummy.updateMatrix();
      dTrunks.setMatrixAt(idx, dummy.matrix);

      dummy.scale.set(p.scale * 1.05, p.scale * 0.92, p.scale);
      dummy.position.set(p.x, p.y + 0.72 * p.scale, p.z);
      dummy.updateMatrix();
      dCrowns.setMatrixAt(idx, dummy.matrix);

      col.setHex(p.dayColor);
      dCrowns.setColorAt(idx, col);
    });
    group.add(dTrunks, dCrowns);
    disposables.push(dTrunks, dCrowns);
    instancedReqs.push({ mesh: dCrowns, items: deciduous, mode: 'foliage' });
  }

  if (bushes.length > 0) {
    const bGeo = new THREE.DodecahedronGeometry(0.26, 0);
    disposables.push(bGeo);
    const bMesh = new THREE.InstancedMesh(bGeo, bushMat, bushes.length);
    bMesh.castShadow = true;
    bMesh.receiveShadow = true;
    bushes.forEach((p, idx) => {
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scale * 1.2, p.scale * 0.72, p.scale);
      dummy.position.set(p.x, p.y + 0.14 * p.scale, p.z);
      dummy.updateMatrix();
      bMesh.setMatrixAt(idx, dummy.matrix);
      col.setHex(p.dayColor);
      bMesh.setColorAt(idx, col);
    });
    group.add(bMesh);
    disposables.push(bMesh);
    instancedReqs.push({ mesh: bMesh, items: bushes, mode: 'foliage' });
  }

  if (rocks.length > 0) {
    const rGeo = new THREE.DodecahedronGeometry(0.36, 0);
    disposables.push(rGeo);
    const rMesh = new THREE.InstancedMesh(rGeo, rockMat, rocks.length);
    rMesh.castShadow = true;
    rMesh.receiveShadow = true;
    rocks.forEach((p, idx) => {
      dummy.rotation.set(p.rx, p.yaw, p.rz);
      dummy.scale.set(p.scale * 1.25, p.scale * 0.65, p.scale);
      dummy.position.set(p.x, p.y + 0.12 * p.scale, p.z);
      dummy.updateMatrix();
      rMesh.setMatrixAt(idx, dummy.matrix);
      col.setHex(p.dayColor);
      rMesh.setColorAt(idx, col);
    });
    group.add(rMesh);
    disposables.push(rMesh);
    instancedReqs.push({ mesh: rMesh, items: rocks, mode: 'rock' });
  }

  return {
    group,
    updatePalette: (pal: ThemePalette, theme: VisualTheme, isLensMode: boolean) => {
      groundMat.color.setHex(pal.ground);
      shoreWallMat.color.setHex(pal.bank);
      shoreWallDarkMat.color.setHex(isLensMode ? 0x9ea4aa : theme === 'blueprint' ? 0x1d3449 : 0x6e747b);
      shoreSandMat.color.setHex(isLensMode ? 0xb4b8be : theme === 'blueprint' ? 0x263f57 : 0xb7aa88);
      riverBedMat.color.setHex(isLensMode ? 0x7b8288 : theme === 'blueprint' ? 0x0e2133 : 0x4f6166);
      trunkMat.color.setHex(isLensMode ? 0x767b81 : theme === 'blueprint' ? 0x2a3b4c : 0x6b5846);

      // Swap outer terrain & water vertex colors cleanly
      const targetOuter = isLensMode ? greyColors : theme === 'blueprint' ? blueColors : dayColors;
      (outerColorAttr.array as Float32Array).set(targetOuter);
      outerColorAttr.needsUpdate = true;

      const targetWater = isLensMode ? waterGreyColors : theme === 'blueprint' ? waterBlueColors : waterDayColors;
      (waterColorAttr.array as Float32Array).set(targetWater);
      waterColorAttr.needsUpdate = true;

      // Update instanced natural prop palette tints cleanly
      for (const req of instancedReqs) {
        req.items.forEach((p, idx) => {
          if (isLensMode) {
            col.setHex(req.mode === 'rock' ? 0xa3a8ae : 0x8f949a);
          } else if (theme === 'blueprint') {
            col.setHex(req.mode === 'rock' ? 0x354d66 : 0x24554d);
          } else {
            col.setHex(p.dayColor);
          }
          req.mesh.setColorAt(idx, col);
        });
        if (req.mesh.instanceColor) req.mesh.instanceColor.needsUpdate = true;
      }
    },
    setDesaturateMix: (pal: ThemePalette, theme: VisualTheme, mix: number) => {
      const m = clamp(mix, 0, 1);
      groundMat.color.setHex(pal.ground);
      shoreWallMat.color.setHex(pal.bank);

      const baseDark = theme === 'blueprint' ? 0x1d3449 : 0x6e747b;
      const baseSand = theme === 'blueprint' ? 0x263f57 : 0xb7aa88;
      const baseBed = theme === 'blueprint' ? 0x0e2133 : 0x4f6166;
      const baseTrunk = theme === 'blueprint' ? 0x2a3b4c : 0x6b5846;

      const c2 = new THREE.Color();
      shoreWallDarkMat.color.setHex(baseDark).lerp(c2.setHex(0x9ea4aa), m);
      shoreSandMat.color.setHex(baseSand).lerp(c2.setHex(0xb4b8be), m);
      riverBedMat.color.setHex(baseBed).lerp(c2.setHex(0x7b8288), m);
      trunkMat.color.setHex(baseTrunk).lerp(c2.setHex(0x767b81), m);

      const baseOuter = theme === 'blueprint' ? blueColors : dayColors;
      const outArr = outerColorAttr.array as Float32Array;
      for (let i = 0; i < outArr.length; i++) {
        outArr[i] = baseOuter[i] + (greyColors[i] - baseOuter[i]) * m;
      }
      outerColorAttr.needsUpdate = true;

      const baseWater = theme === 'blueprint' ? waterBlueColors : waterDayColors;
      const wArr = waterColorAttr.array as Float32Array;
      for (let i = 0; i < wArr.length; i++) {
        wArr[i] = baseWater[i] + (waterGreyColors[i] - baseWater[i]) * m;
      }
      waterColorAttr.needsUpdate = true;

      for (const req of instancedReqs) {
        req.items.forEach((p, idx) => {
          const baseCol = theme === 'blueprint' ? (req.mode === 'rock' ? 0x354d66 : 0x24554d) : p.dayColor;
          const greyCol = req.mode === 'rock' ? 0xa3a8ae : 0x8f949a;
          col.setHex(baseCol).lerp(c2.setHex(greyCol), m);
          req.mesh.setColorAt(idx, col);
        });
        if (req.mesh.instanceColor) req.mesh.instanceColor.needsUpdate = true;
      }
    },
    animateWater: (dt: number) => {
      waterNormalTex.offset.y -= dt * 0.16;
      waterNormalTex.offset.x += dt * 0.025;
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
