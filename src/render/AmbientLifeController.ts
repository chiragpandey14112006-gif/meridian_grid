import * as THREE from 'three';
import { isRoadKind } from '../engine/catalog';
import { SimEngine } from '../engine/SimEngine';
import { CELL_SIZE, GRID_SIZE, HALF_WORLD, type DataLens, type SimSpeed, type VisualTheme } from '../engine/types';
import { riverChannelCenterX, sampleOuterHeight } from './environmentBuilder';
import {
  buildTransmissionPylonMesh,
  buildWindTurbineGroup,
  type MaterialPaletteEntry,
  type ThemePalette,
} from './StructureFactory';

const MAX_SEDANS = 180;
const MAX_VANS = 90;
const MAX_TRUCKS = 90;
const MAX_BUSES = 40;
const MAX_SMOKE = 180;

interface SmokeEmitter {
  anchor: THREE.Vector3;
  age: number;
  life: number;
  driftX: number;
  driftZ: number;
}

interface BargeState {
  group: THREE.Group;
  wakeLeft: THREE.Mesh;
  wakeRight: THREE.Mesh;
  wakeMat: THREE.MeshBasicMaterial;
  hullMat: THREE.MeshStandardMaterial;
  cargoMat: THREE.MeshStandardMaterial;
  baseCargoHex: number;
  laneSide: number; // -1 west half of canal, +1 east half of canal
  zMin: number;
  zMax: number;
  zPos: number;
  dir: 1 | -1;
  speed: number;
  phaseYaw: number;
}

interface InstancedArchetypePool {
  body: THREE.InstancedMesh;
  cabin: THREE.InstancedMesh;
  cargo: THREE.InstancedMesh | null;
  brake: THREE.InstancedMesh;
  capacity: number;
  bodyMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshStandardMaterial;
  cargoMat: THREE.MeshStandardMaterial | null;
  brakeMat: THREE.MeshBasicMaterial;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class AmbientLifeController {
  readonly group = new THREE.Group();

  private sim: SimEngine;
  private disposables: Array<{ dispose: () => void }> = [];

  // Pooled InstancedMesh vehicle fleets
  private sedanPool: InstancedArchetypePool;
  private vanPool: InstancedArchetypePool;
  private truckPool: InstancedArchetypePool;
  private busPool: InstancedArchetypePool;

  // Pooled InstancedMesh lightweight smoke puffs
  private smokeInst: THREE.InstancedMesh;
  private smokeMat: THREE.MeshBasicMaterial;
  private smokeEmitters: SmokeEmitter[] = [];

  // Spinning wind turbine cluster + animated rotors
  private turbineGroup = new THREE.Group();
  private turbineRotors: THREE.Group[] = [];
  private paletteMats: MaterialPaletteEntry[] = [];

  // Always-on steel transmission pylons & overhead catenary wires
  private powerCorridorGroup = new THREE.Group();
  private pylonPaletteMats: MaterialPaletteEntry[] = [];
  private wireMat: THREE.MeshBasicMaterial;

  // Gliding canal cargo barges
  private bargeGroup = new THREE.Group();
  private barges: BargeState[] = [];
  private bridgeZonesZ: number[] = [];

  // Zero-allocation scratch objects for per-frame updates
  private readonly scratchObj = new THREE.Object3D();
  private readonly scratchObj2 = new THREE.Object3D();
  private readonly scratchColor = new THREE.Color();
  private readonly scratchBrakeColor = new THREE.Color();

  constructor(sim: SimEngine, initialPalette: ThemePalette) {
    this.sim = sim;

    this.sedanPool = this.createVehiclePool('sedan', MAX_SEDANS);
    this.vanPool = this.createVehiclePool('van', MAX_VANS);
    this.truckPool = this.createVehiclePool('truck', MAX_TRUCKS);
    this.busPool = this.createVehiclePool('bus', MAX_BUSES);

    // Lightweight instanced smoke particles
    const smokeGeo = new THREE.DodecahedronGeometry(0.17, 0);
    this.smokeMat = new THREE.MeshBasicMaterial({
      color: 0xd5dce3,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    this.smokeInst = new THREE.InstancedMesh(smokeGeo, this.smokeMat, MAX_SMOKE);
    this.smokeInst.count = 0;
    this.smokeInst.frustumCulled = false;
    this.disposables.push(smokeGeo, this.smokeMat, this.smokeInst);

    this.wireMat = new THREE.MeshBasicMaterial({
      color: 0x2a313a,
      transparent: true,
      opacity: 0.78,
    });
    this.disposables.push(this.wireMat);

    this.group.add(
      this.sedanPool.body,
      this.sedanPool.cabin,
      this.sedanPool.brake,
      this.vanPool.body,
      this.vanPool.cabin,
      this.vanPool.brake,
      this.truckPool.body,
      this.truckPool.cabin,
      this.truckPool.cargo!,
      this.truckPool.brake,
      this.busPool.body,
      this.busPool.cabin,
      this.busPool.brake,
      this.smokeInst,
      this.turbineGroup,
      this.powerCorridorGroup,
      this.bargeGroup,
    );

    this.buildWindTurbineFarm(initialPalette);
    this.buildRiverBarges();
    this.rebuildPowerCorridor(initialPalette);
  }

  private createVehiclePool(kind: 'sedan' | 'van' | 'truck' | 'bus', capacity: number): InstancedArchetypePool {
    let bw = 0.28;
    let bh = 0.15;
    let bl = 0.56;
    if (kind === 'van') { bw = 0.3; bh = 0.24; bl = 0.68; }
    else if (kind === 'truck') { bw = 0.34; bh = 0.26; bl = 0.9; }
    else if (kind === 'bus') { bw = 0.34; bh = 0.28; bl = 1.04; }

    const bodyGeo = kind === 'truck'
      ? new THREE.BoxGeometry(bw * 0.96, 0.22, 0.28)
      : new THREE.BoxGeometry(bw, bh, bl);
    const cabinGeo = kind === 'sedan'
      ? new THREE.BoxGeometry(bw * 0.86, 0.11, bl * 0.5)
      : kind === 'truck'
        ? new THREE.BoxGeometry(bw * 0.9, 0.11, 0.16)
        : new THREE.BoxGeometry(bw * 1.01, 0.08, bl * 0.76);
    const cargoGeo = kind === 'truck'
      ? new THREE.BoxGeometry(bw * 1.02, 0.32, bl * 0.66)
      : null;
    const brakeGeo = new THREE.BoxGeometry(bw * 0.76, 0.05, 0.035);

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.25 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x22303e, roughness: 0.18, metalness: 0.6 });
    const cargoMat = cargoGeo ? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.12 }) : null;
    const brakeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const body = new THREE.InstancedMesh(bodyGeo, bodyMat, capacity);
    const cabin = new THREE.InstancedMesh(cabinGeo, glassMat, capacity);
    const cargo = cargoGeo && cargoMat ? new THREE.InstancedMesh(cargoGeo, cargoMat, capacity) : null;
    const brake = new THREE.InstancedMesh(brakeGeo, brakeMat, capacity);

    body.castShadow = true;
    body.receiveShadow = false;
    body.frustumCulled = false;
    cabin.frustumCulled = false;
    brake.frustumCulled = false;
    if (cargo) {
      cargo.castShadow = true;
      cargo.frustumCulled = false;
      this.disposables.push(cargoGeo!, cargoMat!, cargo);
    }

    // Initialize instance colors once so Three.js allocates instanceColor attribute cleanly upfront
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < capacity; i++) {
      body.setMatrixAt(i, zeroMat);
      body.setColorAt(i, white);
      brake.setMatrixAt(i, zeroMat);
      brake.setColorAt(i, white);
      if (cargo) {
        cargo.setMatrixAt(i, zeroMat);
        cargo.setColorAt(i, white);
      }
    }
    body.count = 0;
    cabin.count = 0;
    brake.count = 0;
    if (cargo) cargo.count = 0;

    this.disposables.push(bodyGeo, cabinGeo, brakeGeo, bodyMat, glassMat, brakeMat, body, cabin, brake);

    return { body, cabin, cargo, brake, capacity, bodyMat, glassMat, cargoMat, brakeMat };
  }

  private buildWindTurbineFarm(palette: ThemePalette): void {
    // 4 sleek wind turbines in the sunlit southwest meadow corner overlooking the river valley
    const coords: Array<[number, number, number]> = [
      [-15.2, 26.8, -0.35],
      [-11.8, 28.4, -0.32],
      [-8.6, 26.6, -0.38],
      [-13.4, 31.0, -0.3],
    ];
    for (let i = 0; i < coords.length; i++) {
      const [tx, tz, yaw] = coords[i];
      const ty = Math.max(-0.04, sampleOuterHeight(tx, tz));
      const { group, rotorGroup } = buildWindTurbineGroup(palette, this.paletteMats);
      group.position.set(tx, ty, tz);
      group.rotation.y = yaw;
      rotorGroup.rotation.z = i * 1.1;
      this.turbineGroup.add(group);
      this.turbineRotors.push(rotorGroup);
    }
  }

  private buildRiverBarges(): void {
    const hullGeo = new THREE.BoxGeometry(0.62, 0.16, 1.52);
    const bowGeo = new THREE.ConeGeometry(0.38, 0.45, 4);
    bowGeo.rotateX(Math.PI / 2);
    bowGeo.rotateZ(Math.PI / 4);
    const cabinGeo = new THREE.BoxGeometry(0.42, 0.2, 0.34);
    const cargoGeo = new THREE.BoxGeometry(0.44, 0.15, 0.72);
    const wakeGeo = new THREE.PlaneGeometry(0.14, 1.1);
    wakeGeo.rotateX(-Math.PI / 2);
    this.disposables.push(hullGeo, bowGeo, cabinGeo, cargoGeo, wakeGeo);

    const cabinMat = new THREE.MeshStandardMaterial({ color: 0xf0f2f4, roughness: 0.65 });
    this.disposables.push(cabinMat);

    // 3 canal barges: North valley basin, Central industrial quay basin, South canal basin
    const specs: Array<{ lane: number; zMin: number; zMax: number; zStart: number; dir: 1 | -1; speed: number; cargoHex: number }> = [
      { lane: -0.92, zMin: -44, zMax: -13.6, zStart: -26, dir: 1, speed: 1.15, cargoHex: 0xd97736 },
      { lane: 0.92, zMin: 1.4, zMax: 6.4, zStart: 3.4, dir: 1, speed: 0.72, cargoHex: 0x3b82a6 },
      { lane: -0.92, zMin: 11.8, zMax: 44, zStart: 20, dir: -1, speed: 1.25, cargoHex: 0xc98b2e },
    ];

    for (const s of specs) {
      const grp = new THREE.Group();
      const hullMat = new THREE.MeshStandardMaterial({ color: 0x343d47, roughness: 0.65, metalness: 0.2 });
      const cargoMat = new THREE.MeshStandardMaterial({ color: s.cargoHex, roughness: 0.55 });
      const wakeMat = new THREE.MeshBasicMaterial({
        color: 0xe6f4fa,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      this.disposables.push(hullMat, cargoMat, wakeMat);

      const hull = new THREE.Mesh(hullGeo, hullMat);
      hull.position.y = -0.17;
      hull.castShadow = true;
      hull.receiveShadow = true;

      const bow = new THREE.Mesh(bowGeo, hullMat);
      bow.scale.set(1.0, 0.36, 1.0);
      bow.position.set(0, -0.17, 0.92);
      bow.castShadow = true;

      const wheelhouse = new THREE.Mesh(cabinGeo, cabinMat);
      wheelhouse.position.set(0, -0.02, -0.46);
      wheelhouse.castShadow = true;

      const hold = new THREE.Mesh(cargoGeo, cargoMat);
      hold.position.set(0, -0.05, 0.14);
      hold.castShadow = true;

      const wakeLeft = new THREE.Mesh(wakeGeo, wakeMat);
      wakeLeft.position.set(-0.24, -0.215, -1.25);
      wakeLeft.rotation.y = 0.22;

      const wakeRight = new THREE.Mesh(wakeGeo, wakeMat);
      wakeRight.position.set(0.24, -0.215, -1.25);
      wakeRight.rotation.y = -0.22;

      grp.add(hull, bow, wheelhouse, hold, wakeLeft, wakeRight);
      this.bargeGroup.add(grp);

      this.barges.push({
        group: grp,
        wakeLeft,
        wakeRight,
        wakeMat,
        hullMat,
        cargoMat,
        baseCargoHex: s.cargoHex,
        laneSide: s.lane,
        zMin: s.zMin,
        zMax: s.zMax,
        zPos: s.zStart,
        dir: s.dir,
        speed: s.speed,
        phaseYaw: s.dir > 0 ? 0 : Math.PI,
      });
    }
  }

  /** Compute current world river X centerline inside or outside city */
  private getRiverXAtZ(wz: number): number {
    if (wz > -HALF_WORLD && wz < HALF_WORLD) {
      const tz = clamp(Math.floor((wz + HALF_WORLD) / CELL_SIZE), 0, GRID_SIZE - 1);
      const riverX =
        tz < 5 ? 16 :
        tz < 10 ? 17 :
        tz < 16 ? 16 :
        tz < 20 ? 17 : 18;
      return (riverX + 1) * CELL_SIZE - HALF_WORLD;
    }
    return riverChannelCenterX(wz);
  }

  /** Build always-on steel transmission pylons & overhead catenary sag wires connecting plants & substations */
  rebuildPowerCorridor(palette: ThemePalette): void {
    while (this.powerCorridorGroup.children.length > 0) {
      const child = this.powerCorridorGroup.children.pop()!;
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const m = obj.material;
          if (m !== this.wireMat) {
            if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
            else m.dispose();
          }
        }
      });
    }
    this.pylonPaletteMats = [];

    // Safe perimeter transmission pylon corridor along outer East industrial plants & North river bank
    const pylonCoords: Array<[number, number, number]> = [
      [25.2, 13.0, 0],
      [25.2, 2.0, 0],
      [25.2, -10.0, 0],
      [25.2, -25.2, -Math.PI / 4],
      [17.5, -25.4, Math.PI / 2],
      [3.5, -25.4, Math.PI / 2],
      [-15.5, -25.2, Math.PI / 4],
    ];

    const pylonAnchors: THREE.Vector3[] = [];
    for (const [px, pz, rot] of pylonCoords) {
      const py = Math.max(-0.04, sampleOuterHeight(px, pz));
      const pMesh = buildTransmissionPylonMesh(palette, this.pylonPaletteMats);
      pMesh.position.set(px, py, pz);
      pMesh.rotation.y = rot;
      this.powerCorridorGroup.add(pMesh);
      pylonAnchors.push(new THREE.Vector3(px, py + 2.28, pz));
    }

    // Helper for crisp catenary cable tube between two world anchors
    const addCatenary = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => {
      const mid = a.clone().lerp(b, 0.5);
      mid.y -= sag;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const geo = new THREE.TubeGeometry(curve, 14, 0.024, 4, false);
      const wire = new THREE.Mesh(geo, this.wireMat);
      this.powerCorridorGroup.add(wire);
    };

    // Connect outer perimeter transmission corridor tower-to-tower with twin conductors
    for (let i = 0; i < pylonAnchors.length - 1; i++) {
      const a = pylonAnchors[i];
      const b = pylonAnchors[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = (-dz / len) * 0.32;
      const nz = (dx / len) * 0.32;
      addCatenary(
        new THREE.Vector3(a.x + nx, a.y, a.z + nz),
        new THREE.Vector3(b.x + nx, b.y, b.z + nz),
        0.48,
      );
      addCatenary(
        new THREE.Vector3(a.x - nx, a.y - 0.18, a.z - nz),
        new THREE.Vector3(b.x - nx, b.y - 0.18, b.z - nz),
        0.46,
      );
    }

    // Cache bridge Z positions strictly on terrain rebuild so update() allocates zero arrays
    this.bridgeZonesZ.length = 0;
    for (const tile of this.sim.tiles) {
      if (tile.terrain === 'water' && isRoadKind(tile.kind)) {
        const bz = this.sim.tileToWorldZ(tile.z);
        if (!this.bridgeZonesZ.includes(bz)) this.bridgeZonesZ.push(bz);
      }
    }

    // Short overhead local feeder catenary wires linking each Power Source -> nearby Substation/corridor
    for (const link of this.sim.powerLinks) {
      if (link.kind !== 'trunk') continue;
      const d = Math.hypot(link.fromX - link.toX, link.fromZ - link.toZ);
      if (d > 22) {
        // Long cross-city trunk: connect plant up into outer perimeter corridor cleanly instead of bisecting houses
        const a = new THREE.Vector3(link.fromX, 1.85, link.fromZ);
        let nearest = pylonAnchors[0];
        let bestD = 1e9;
        for (const p of pylonAnchors) {
          const pd = p.distanceTo(a);
          if (pd < bestD) { bestD = pd; nearest = p; }
        }
        addCatenary(a, nearest, 0.35);
      } else {
        addCatenary(
          new THREE.Vector3(link.fromX, 1.68, link.fromZ),
          new THREE.Vector3(link.toX, 1.44, link.toZ),
          0.32,
        );
      }
    }
  }

  /** Sync smoke anchors whenever city tiles change (zero work during frames) */
  syncSmokeEmitters(emitters: SmokeEmitter[]): void {
    this.smokeEmitters = emitters;
  }

  /** Update colors cleanly on DataLens or Theme change */
  updateAtmosphere(pal: ThemePalette, theme: VisualTheme, lens: DataLens): void {
    const isLens = lens !== 'none';
    for (const entry of this.paletteMats) {
      entry.mat.color.setHex(pal[entry.role]);
    }
    for (const entry of this.pylonPaletteMats) {
      entry.mat.color.setHex(pal[entry.role]);
    }
    this.wireMat.color.setHex(isLens ? 0x6f757c : theme === 'blueprint' ? 0x5ea6d8 : 0x2a313a);
    this.smokeMat.color.setHex(isLens ? 0xa1a7ad : theme === 'blueprint' ? 0x527391 : 0xd5dce3);

    for (const barge of this.barges) {
      barge.hullMat.color.setHex(isLens ? 0x696f75 : theme === 'blueprint' ? 0x22384f : 0x343d47);
      barge.cargoMat.color.setHex(isLens ? 0x9aa0a6 : theme === 'blueprint' ? 0x3e6f96 : barge.baseCargoHex);
      barge.wakeMat.opacity = isLens ? 0.25 : 0.42;
    }
  }

  update(dt: number, alpha: number, simSpeed: SimSpeed, lens: DataLens, theme: VisualTheme): void {
    const speedFactor = simSpeed === 0 ? 0 : simSpeed;
    const simDt = dt * speedFactor;

    // 1. Update pooled InstancedMesh road vehicles (zero allocations)
    const isDark = theme === 'blueprint' && lens === 'none';
    const isFlow = lens === 'flow';

    let sIdx = 0;
    let vIdx = 0;
    let tIdx = 0;
    let bIdx = 0;

    for (const v of this.sim.vehicles) {
      const x = v.prevX + (v.x - v.prevX) * alpha;
      const z = v.prevZ + (v.z - v.prevZ) * alpha;
      let dYaw = ((v.yaw - v.prevYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (dYaw < -Math.PI) dYaw += Math.PI * 2;
      const yaw = v.prevYaw + dYaw * alpha;

      const colHex = isFlow
        ? (v.stoppedAtSignal || v.speed < 0.35 ? 0xef4444 : 0x22c55e)
        : isDark ? 0x9fc2e3 : v.colorHex;
      this.scratchColor.setHex(colHex);
      this.scratchBrakeColor.setHex(v.stoppedAtSignal || v.speed < 0.35 ? 0xff2d20 : 0x551818);

      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      if (v.type === 'sedan' && sIdx < this.sedanPool.capacity) {
        this.writeVehicleMatrices(this.sedanPool, sIdx, x, z, yaw, sinY, cosY, 0.095, 0.19, -0.02, -0.29, 0.11);
        this.sedanPool.body.setColorAt(sIdx, this.scratchColor);
        this.sedanPool.brake.setColorAt(sIdx, this.scratchBrakeColor);
        sIdx++;
      } else if (v.type === 'van' && vIdx < this.vanPool.capacity) {
        this.writeVehicleMatrices(this.vanPool, vIdx, x, z, yaw, sinY, cosY, 0.14, 0.21, 0.01, -0.35, 0.12);
        this.vanPool.body.setColorAt(vIdx, this.scratchColor);
        this.vanPool.brake.setColorAt(vIdx, this.scratchBrakeColor);
        vIdx++;
      } else if (v.type === 'truck' && tIdx < this.truckPool.capacity) {
        // Tractor cab ahead + cargo container aft
        this.writeTruckMatrices(this.truckPool, tIdx, x, z, yaw, sinY, cosY);
        this.truckPool.body.setColorAt(tIdx, this.scratchColor);
        if (this.truckPool.cargo) {
          this.scratchColor.setHex(isFlow ? colHex : isDark ? 0x5e7d9b : 0xe4e8ec);
          this.truckPool.cargo.setColorAt(tIdx, this.scratchColor);
        }
        this.truckPool.brake.setColorAt(tIdx, this.scratchBrakeColor);
        tIdx++;
      } else if (v.type === 'bus' && bIdx < this.busPool.capacity) {
        this.writeVehicleMatrices(this.busPool, bIdx, x, z, yaw, sinY, cosY, 0.16, 0.24, 0.02, -0.53, 0.12);
        this.busPool.body.setColorAt(bIdx, this.scratchColor);
        this.busPool.brake.setColorAt(bIdx, this.scratchBrakeColor);
        bIdx++;
      }
    }

    this.commitPoolCount(this.sedanPool, sIdx);
    this.commitPoolCount(this.vanPool, vIdx);
    this.commitPoolCount(this.truckPool, tIdx);
    this.commitPoolCount(this.busPool, bIdx);

    // 2. Spin wind turbine rotors proportionally to simulation speed
    if (simDt > 0) {
      const spinOmega = 1.65 * (0.65 + (this.sim.metrics.powerPct / 100) * 0.6);
      for (let i = 0; i < this.turbineRotors.length; i++) {
        this.turbineRotors[i].rotation.z -= simDt * (spinOmega + i * 0.06);
      }
    }

    // 3. Animate pooled industrial & power-plant smoke puffs
    const showSmoke = theme !== 'blueprint' && (lens === 'none' || lens === 'heat');
    let smokeCount = 0;
    if (showSmoke && this.smokeEmitters.length > 0) {
      const limit = Math.min(MAX_SMOKE, this.smokeEmitters.length);
      for (let i = 0; i < limit; i++) {
        const em = this.smokeEmitters[i];
        em.age += dt * (simSpeed === 0 ? 0 : Math.min(3.5, 0.85 * speedFactor));
        if (em.age >= em.life) em.age -= em.life;
        const u = em.age / em.life;
        this.scratchObj.position.set(
          em.anchor.x + em.driftX * u,
          em.anchor.y + u * 1.6,
          em.anchor.z + em.driftZ * u,
        );
        this.scratchObj.rotation.set(u * 1.2, u * 0.8, 0);
        const sc = 0.45 + Math.sin(u * Math.PI) * 1.35;
        this.scratchObj.scale.setScalar(sc);
        this.scratchObj.updateMatrix();
        this.smokeInst.setMatrixAt(smokeCount, this.scratchObj.matrix);
        smokeCount++;
      }
    }
    this.smokeInst.count = smokeCount;
    if (smokeCount > 0) this.smokeInst.instanceMatrix.needsUpdate = true;

    // 4. Glide canal cargo barges along open water reaches (avoiding bridge tiles!)
    for (const barge of this.barges) {
      if (simDt > 0) {
        let nextZ = barge.zPos + barge.dir * barge.speed * simDt;
        // Turn cleanly at reach ends or before any player-placed bridge
        let blocked = nextZ >= barge.zMax || nextZ <= barge.zMin;
        if (!blocked) {
          for (let i = 0; i < this.bridgeZonesZ.length; i++) {
            if (Math.abs(nextZ - this.bridgeZonesZ[i]) < 2.2) {
              blocked = true;
              break;
            }
          }
        }
        if (blocked) {
          barge.dir = barge.dir > 0 ? -1 : 1;
          nextZ = clamp(barge.zPos + barge.dir * barge.speed * simDt, barge.zMin, barge.zMax);
        }
        barge.zPos = nextZ;
      }

      const cx = this.getRiverXAtZ(barge.zPos) + barge.laneSide;
      barge.group.position.set(cx, 0, barge.zPos);
      const goalYaw = barge.dir > 0 ? 0 : Math.PI;
      let dy = ((goalYaw - barge.phaseYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (dy < -Math.PI) dy += Math.PI * 2;
      barge.phaseYaw += dy * Math.min(1, dt * 6);
      barge.group.rotation.y = barge.phaseYaw;

      const wakeScale = simSpeed === 0 ? 0.35 : 0.9 + Math.min(0.6, speedFactor * 0.12);
      barge.wakeLeft.scale.set(1, 1, wakeScale);
      barge.wakeRight.scale.set(1, 1, wakeScale);
    }
  }

  private writeVehicleMatrices(
    pool: InstancedArchetypePool,
    idx: number,
    x: number,
    z: number,
    yaw: number,
    sinY: number,
    cosY: number,
    bodyY: number,
    cabinY: number,
    cabinZOff: number,
    brakeZOff: number,
    brakeY: number,
  ): void {
    this.scratchObj.rotation.set(0, yaw, 0);
    this.scratchObj.scale.set(1, 1, 1);
    this.scratchObj.position.set(x, bodyY, z);
    this.scratchObj.updateMatrix();
    pool.body.setMatrixAt(idx, this.scratchObj.matrix);

    this.scratchObj.position.set(x + sinY * cabinZOff, cabinY, z + cosY * cabinZOff);
    this.scratchObj.updateMatrix();
    pool.cabin.setMatrixAt(idx, this.scratchObj.matrix);

    this.scratchObj.position.set(x + sinY * brakeZOff, brakeY, z + cosY * brakeZOff);
    this.scratchObj.updateMatrix();
    pool.brake.setMatrixAt(idx, this.scratchObj.matrix);
  }

  private writeTruckMatrices(
    pool: InstancedArchetypePool,
    idx: number,
    x: number,
    z: number,
    yaw: number,
    sinY: number,
    cosY: number,
  ): void {
    this.scratchObj.rotation.set(0, yaw, 0);
    this.scratchObj.scale.set(1, 1, 1);

    // Forward tractor cab (+0.29 local Z)
    this.scratchObj.position.set(x + sinY * 0.29, 0.13, z + cosY * 0.29);
    this.scratchObj.updateMatrix();
    pool.body.setMatrixAt(idx, this.scratchObj.matrix);

    // Cab windshield
    this.scratchObj.position.set(x + sinY * 0.34, 0.21, z + cosY * 0.34);
    this.scratchObj.updateMatrix();
    pool.cabin.setMatrixAt(idx, this.scratchObj.matrix);

    // Rear cargo trailer container (-0.15 local Z)
    if (pool.cargo) {
      this.scratchObj2.rotation.set(0, yaw, 0);
      this.scratchObj2.scale.set(1, 1, 1);
      this.scratchObj2.position.set(x - sinY * 0.15, 0.19, z - cosY * 0.15);
      this.scratchObj2.updateMatrix();
      pool.cargo.setMatrixAt(idx, this.scratchObj2.matrix);
    }

    // Rear brake light bar (-0.46 local Z)
    this.scratchObj.position.set(x - sinY * 0.46, 0.11, z - cosY * 0.46);
    this.scratchObj.updateMatrix();
    pool.brake.setMatrixAt(idx, this.scratchObj.matrix);
  }

  private commitPoolCount(pool: InstancedArchetypePool, count: number): void {
    pool.body.count = count;
    pool.cabin.count = count;
    pool.brake.count = count;
    if (pool.cargo) pool.cargo.count = count;

    if (count > 0) {
      pool.body.instanceMatrix.needsUpdate = true;
      pool.cabin.instanceMatrix.needsUpdate = true;
      pool.brake.instanceMatrix.needsUpdate = true;
      if (pool.body.instanceColor) pool.body.instanceColor.needsUpdate = true;
      if (pool.brake.instanceColor) pool.brake.instanceColor.needsUpdate = true;
      if (pool.cargo) {
        pool.cargo.instanceMatrix.needsUpdate = true;
        if (pool.cargo.instanceColor) pool.cargo.instanceColor.needsUpdate = true;
      }
    }
  }

  dispose(): void {
    while (this.powerCorridorGroup.children.length > 0) {
      const c = this.powerCorridorGroup.children.pop()!;
      c.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const m = obj.material;
          if (m !== this.wireMat) {
            if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
            else m.dispose();
          }
        }
      });
    }
    for (const d of this.disposables) d.dispose();
  }
}
