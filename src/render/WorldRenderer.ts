import * as THREE from 'three';
import { TOOL_SPECS, isBuildingKind, isPowerSourceKind, isRoadKind } from '../engine/catalog';
import { SimEngine } from '../engine/SimEngine';
import {
  CELL_SIZE,
  FIXED_DT,
  GRID_SIZE,
  HALF_WORLD,
  type DataLens,
  type Direction,
  type PlacementCheck,
  type SelectionTarget,
  type SimSpeed,
  type TileKind,
  type ToolId,
  type Vehicle,
  type VisualTheme,
} from '../engine/types';
import {
  BLUEPRINT_PALETTE,
  DAYLIGHT_PALETTE,
  GREYSCALE_PALETTE,
  buildGhostMesh,
  buildRoadTileMesh,
  buildStructureTileMesh,
  congestionColor,
  heatColor,
  powerColor,
  valueColor,
  type ThemePalette,
  type TileMeshBundle,
} from './buildingFactory';

export interface RendererCallbacks {
  onSelect: (target: SelectionTarget) => void;
  onHoverInfo: (info: {
    x: number;
    z: number;
    screenX: number;
    screenY: number;
    check: PlacementCheck;
    pathCount: number;
    totalCost: number;
  } | null) => void;
  onTelemetryTick: () => void;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  anchor: THREE.Vector3;
  age: number;
  life: number;
  driftX: number;
  driftZ: number;
}

interface VehicleVisual {
  group: THREE.Group;
  brakeMat: THREE.MeshBasicMaterial;
  bodyMat: THREE.MeshStandardMaterial;
  vehicleId: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class WorldRenderer {
  private container: HTMLElement;
  private sim: SimEngine;
  private callbacks: RendererCallbacks;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  // World groups
  private envGroup = new THREE.Group();
  private tilesGroup = new THREE.Group();
  private vehiclesGroup = new THREE.Group();
  private smokeGroup = new THREE.Group();
  private lensGroup = new THREE.Group();
  private selectionGroup = new THREE.Group();
  private ghostGroup = new THREE.Group();

  // Cached environment meshes for instant theme/lens recoloring
  private groundMat!: THREE.MeshStandardMaterial;
  private edgeMat!: THREE.MeshStandardMaterial;
  private bankMat!: THREE.MeshStandardMaterial;
  private waterMat!: THREE.MeshStandardMaterial;
  private mountainMat!: THREE.MeshStandardMaterial;
  private outerGroundMat!: THREE.MeshStandardMaterial;
  private outerPineMat!: THREE.MeshStandardMaterial;
  private outerTrunkMat!: THREE.MeshStandardMaterial;
  private gridHelper!: THREE.GridHelper;
  private riverGroup = new THREE.Group();
  private heatMesh!: THREE.Mesh;
  private heatColors!: Float32Array;
  private powerLinesGroup = new THREE.Group();
  private pathArcsGroup = new THREE.Group();
  private coverageRingsGroup = new THREE.Group();
  private tracerDots: Array<{ mesh: THREE.Mesh; curve: THREE.QuadraticBezierCurve3; phase: number; speed: number }> = [];

  // Tile & vehicle pools
  private tileBundles: Array<TileMeshBundle | null> = new Array(GRID_SIZE * GRID_SIZE).fill(null);
  private vehicleVisuals = new Map<number, VehicleVisual>();
  private smokePuffs: SmokePuff[] = [];
  private smokeGeom = new THREE.DodecahedronGeometry(0.18, 0);
  private smokeMat = new THREE.MeshBasicMaterial({ color: 0xbac1c9, transparent: true, opacity: 0.34, depthWrite: false });

  // Selection gizmo
  private selectionBracket!: THREE.Group;
  private selectionRing!: THREE.Mesh;
  private selectedRouteLine: THREE.Line | null = null;

  // State synced from UI
  private tool: ToolId = 'select';
  private rotation: Direction = 0;
  private speed: SimSpeed = 1;
  private dataLens: DataLens = 'none';
  private theme: VisualTheme = 'daylight';
  private selection: SelectionTarget = null;
  private lastTerrainVersion = -1;
  private lastLensRebuildKey = '';

  // Camera inertia state (slightly lower architectural tilt so distant mountains frame horizon!)
  private camTarget = new THREE.Vector3(0, 0.2, 1.0);
  private camGoalTarget = new THREE.Vector3(0, 0.2, 1.0);
  private camTheta = Math.PI * 0.23;
  private camGoalTheta = Math.PI * 0.23;
  private camPhi = 0.92; // lower elevation angle shows distant mountain horizon
  private camGoalPhi = 0.92;
  private camDist = 42;
  private camGoalDist = 42;

  // Input state
  private keys = new Set<string>();
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private pointer = new THREE.Vector2();
  private isOrbiting = false;
  private isPanning = false;
  private isDraggingBuild = false;
  private dragStartTile: { x: number; z: number } | null = null;
  private hoverTile: { x: number; z: number } | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private downX = 0;
  private downY = 0;
  private lastGhostKey = '';

  // Loop timing
  private rafId = 0;
  private lastFrameTime = 0;
  private accumulator = 0;
  private hudTimer = 0;
  private clockSec = 0;
  private disposed = false;

  // Bound event listeners
  private onResizeBound: () => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;

  constructor(container: HTMLElement, sim: SimEngine, callbacks: RendererCallbacks) {
    this.container = container;
    this.sim = sim;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(DAYLIGHT_PALETTE.bg);
    this.scene.fog = new THREE.Fog(DAYLIGHT_PALETTE.fog, 58, 142);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 260);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);

    // Grounded daylight architectural lighting rig (strong crisp key sun for readable cast shadows)
    this.hemiLight = new THREE.HemisphereLight(0xf3f8ff, 0x8b867b, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4e2, 1.72);
    this.sunLight.position.set(32, 36, 26);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 120;
    const s = 29;
    this.sunLight.shadow.camera.left = -s;
    this.sunLight.shadow.camera.right = s;
    this.sunLight.shadow.camera.top = s;
    this.sunLight.shadow.camera.bottom = -s;
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0xbed8f2, 0.3);
    this.rimLight.position.set(-28, 16, -24);
    this.scene.add(this.rimLight);

    this.scene.add(this.envGroup);
    this.scene.add(this.tilesGroup);
    this.scene.add(this.vehiclesGroup);
    this.scene.add(this.smokeGroup);
    this.scene.add(this.lensGroup);
    this.scene.add(this.selectionGroup);
    this.scene.add(this.ghostGroup);

    this.lensGroup.add(this.powerLinesGroup);
    this.lensGroup.add(this.pathArcsGroup);
    this.lensGroup.add(this.coverageRingsGroup);

    this.buildEnvironment();
    this.buildHeatPlane();
    this.buildSelectionGizmo();
    this.rebuildAllTiles();
    this.updateCameraTransform();

    // Bind events
    this.onResizeBound = this.handleResize.bind(this);
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onPointerDownBound = this.handlePointerDown.bind(this);
    this.onPointerUpBound = this.handlePointerUp.bind(this);
    this.onWheelBound = this.handleWheel.bind(this);
    this.onContextMenuBound = (e) => e.preventDefault();
    this.onKeyDownBound = (e) => this.keys.add(e.code);
    this.onKeyUpBound = (e) => this.keys.delete(e.code);

    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.onResizeBound);
    dom.addEventListener('pointermove', this.onPointerMoveBound);
    dom.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    dom.addEventListener('wheel', this.onWheelBound, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenuBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);

    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  private getActivePalette(): ThemePalette {
    if (this.dataLens !== 'none') return GREYSCALE_PALETTE;
    return this.theme === 'blueprint' ? BLUEPRINT_PALETTE : DAYLIGHT_PALETTE;
  }

  setTool(tool: ToolId): void {
    if (this.tool === tool) return;
    this.tool = tool;
    this.isDraggingBuild = false;
    this.dragStartTile = null;
    this.lastGhostKey = '';
    this.gridHelper.visible = tool !== 'select' || this.theme === 'blueprint';
    this.rebuildGhost();
  }

  setRotation(rot: Direction): void {
    this.rotation = rot;
    this.lastGhostKey = '';
    this.rebuildGhost();
  }

  setSpeed(speed: SimSpeed): void {
    this.speed = speed;
  }

  setDataLens(lens: DataLens): void {
    if (this.dataLens === lens) return;
    this.dataLens = lens;
    this.applyAtmosphere();
    this.updateLensColorsImmediate();
    this.rebuildLensOverlays(true);
    this.refreshVehicleColors();
  }

  setTheme(theme: VisualTheme): void {
    if (this.theme === theme) return;
    this.theme = theme;
    this.applyAtmosphere();
    this.updateLensColorsImmediate();
    this.gridHelper.visible = this.tool !== 'select' || this.theme === 'blueprint';
    this.refreshVehicleColors();
  }

  private refreshVehicleColors(): void {
    const isDark = this.theme === 'blueprint' && this.dataLens === 'none';
    for (const v of this.sim.vehicles) {
      const vis = this.vehicleVisuals.get(v.id);
      if (!vis) continue;
      const col = this.dataLens === 'flow'
        ? (v.stoppedAtSignal || v.speed < 0.35 ? 0xef4444 : 0x22c55e)
        : isDark ? 0x9fc2e3 : v.colorHex;
      vis.bodyMat.color.setHex(col);
    }
  }

  setSelection(selection: SelectionTarget): void {
    this.selection = selection;
    this.updateSelectionGizmo();
  }

  resetCamera(): void {
    this.camGoalTarget.set(0, 0.2, 1.0);
    this.camGoalTheta = Math.PI * 0.23;
    this.camGoalPhi = 0.92;
    this.camGoalDist = 42;
  }

  focusTile(x: number, z: number): void {
    const wx = this.sim.tileToWorldX(x);
    const wz = this.sim.tileToWorldZ(z);
    this.camGoalTarget.set(wx, 0, wz);
    this.camGoalDist = Math.min(this.camGoalDist, 24);
  }

  getCameraInfo(): { targetX: number; targetZ: number; dist: number } {
    return { targetX: this.camTarget.x, targetZ: this.camTarget.z, dist: this.camDist };
  }

  private applyAtmosphere(): void {
    const pal = this.getActivePalette();
    this.scene.background = new THREE.Color(pal.bg);
    this.scene.fog = new THREE.Fog(pal.fog, 54, 134);

    this.groundMat.color.setHex(pal.ground);
    this.edgeMat.color.setHex(pal.groundEdge);
    this.outerGroundMat.color.setHex(pal.groundEdge);
    this.bankMat.color.setHex(pal.bank);
    this.waterMat.color.setHex(pal.water);
    this.mountainMat.color.setHex(pal.mountain);
    this.outerPineMat.color.setHex(this.dataLens !== 'none' ? 0x8f949a : this.theme === 'blueprint' ? 0x224a42 : 0x5c7c5e);
    this.outerTrunkMat.color.setHex(this.dataLens !== 'none' ? 0x767b81 : 0x6b5b4a);

    if (this.theme === 'blueprint' && this.dataLens === 'none') {
      this.sunLight.intensity = 1.05;
      this.sunLight.color.setHex(0xcbe2f7);
      this.hemiLight.intensity = 0.7;
      this.hemiLight.color.setHex(0x88b4e0);
      this.hemiLight.groundColor.setHex(0x162435);
      this.smokeMat.color.setHex(0x527391);
    } else if (this.dataLens !== 'none') {
      this.sunLight.intensity = 1.15;
      this.sunLight.color.setHex(0xffffff);
      this.hemiLight.intensity = 0.96;
      this.hemiLight.color.setHex(0xf4f5f7);
      this.hemiLight.groundColor.setHex(0xa8aeb5);
      this.smokeMat.color.setHex(0x9ca2a8);
    } else {
      this.sunLight.intensity = 1.72;
      this.sunLight.color.setHex(0xfff4e2);
      this.hemiLight.intensity = 0.72;
      this.hemiLight.color.setHex(0xf3f8ff);
      this.hemiLight.groundColor.setHex(0x8b867b);
      this.smokeMat.color.setHex(0xc8cfd6);
    }
    this.rebuildGridHelper(pal.gridLine);
  }

  private rebuildGridHelper(colorHex: number): void {
    const visible = this.tool !== 'select' || this.theme === 'blueprint';
    if (this.gridHelper) this.envGroup.remove(this.gridHelper);
    this.gridHelper = new THREE.GridHelper(GRID_SIZE * CELL_SIZE, GRID_SIZE, colorHex, colorHex);
    this.gridHelper.position.y = 0.015;
    const mats = Array.isArray(this.gridHelper.material) ? this.gridHelper.material : [this.gridHelper.material];
    for (const m of mats) {
      m.transparent = true;
      m.opacity = this.theme === 'blueprint' ? 0.55 : 0.28;
    }
    this.gridHelper.visible = visible;
    this.envGroup.add(this.gridHelper);
  }

  private buildEnvironment(): void {
    const pal = this.getActivePalette();

    // Expansive calm outer horizon plane sitting strictly BELOW river water (-0.34)
    this.outerGroundMat = new THREE.MeshStandardMaterial({ color: pal.groundEdge, roughness: 0.96, metalness: 0.0 });
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(310, 310), this.outerGroundMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.34;
    outer.receiveShadow = true;
    this.envGroup.add(outer);

    // Individual land slab tiles (top at y = 0.0, leaving a carved recessed river channel!)
    this.groundMat = new THREE.MeshStandardMaterial({ color: pal.ground, roughness: 0.9, metalness: 0.0 });
    this.edgeMat = new THREE.MeshStandardMaterial({ color: pal.groundEdge, roughness: 0.94, metalness: 0.0 });
    this.bankMat = new THREE.MeshStandardMaterial({ color: pal.bank, roughness: 0.86, metalness: 0.04 });
    const landGeom = new THREE.BoxGeometry(CELL_SIZE + 0.01, 0.34, CELL_SIZE + 0.01);

    const landTiles = this.sim.tiles.filter((t) => t.terrain === 'land');
    const inst = new THREE.InstancedMesh(landGeom, this.groundMat, landTiles.length);
    inst.receiveShadow = true;
    inst.castShadow = false;
    const dummy = new THREE.Object3D();
    landTiles.forEach((t, i) => {
      dummy.position.set(this.sim.tileToWorldX(t.x), -0.17, this.sim.tileToWorldZ(t.z));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    this.envGroup.add(inst);

    // Crisp recessed blue river water strictly inside water tiles + narrow north/south channel extensions!
    this.waterMat = new THREE.MeshStandardMaterial({
      color: pal.water,
      roughness: 0.22,
      metalness: 0.16,
    });
    this.envGroup.add(this.riverGroup);
    const waterTileGeom = new THREE.PlaneGeometry(CELL_SIZE + 0.06, CELL_SIZE + 0.06);
    waterTileGeom.rotateX(-Math.PI / 2);
    const bankGeo = new THREE.BoxGeometry(0.18, 0.28, CELL_SIZE + 0.04);

    for (const t of this.sim.tiles) {
      if (t.terrain !== 'water') continue;
      const wx = this.sim.tileToWorldX(t.x);
      const wz = this.sim.tileToWorldZ(t.z);

      const wm = new THREE.Mesh(waterTileGeom, this.waterMat);
      wm.position.set(wx, -0.2, wz);
      wm.receiveShadow = true;
      this.riverGroup.add(wm);

      const left = this.sim.getTile(t.x - 1, t.z);
      const right = this.sim.getTile(t.x + 1, t.z);
      if (left && left.terrain === 'land') {
        const b = new THREE.Mesh(bankGeo, this.bankMat);
        b.position.set(wx - CELL_SIZE / 2, -0.13, wz);
        b.receiveShadow = true;
        this.envGroup.add(b);
      }
      if (right && right.terrain === 'land') {
        const b = new THREE.Mesh(bankGeo, this.bankMat);
        b.position.set(wx + CELL_SIZE / 2, -0.13, wz);
        b.receiveShadow = true;
        this.envGroup.add(b);
      }
    }

    // Narrow north & south river channel extensions continuing cleanly toward the horizon mountains
    const extGeom = new THREE.PlaneGeometry(CELL_SIZE * 2.02, 120);
    extGeom.rotateX(-Math.PI / 2);
    const northRiver = new THREE.Mesh(extGeom, this.waterMat);
    northRiver.position.set(this.sim.tileToWorldX(16.5), -0.2, -HALF_WORLD - 60);
    this.riverGroup.add(northRiver);
    const southRiver = new THREE.Mesh(extGeom, this.waterMat);
    southRiver.position.set(this.sim.tileToWorldX(18.5), -0.2, HALF_WORLD + 60);
    this.riverGroup.add(southRiver);

    // Subtle river mouth coping along north/south bank margins
    const outerBankGeom = new THREE.BoxGeometry(0.18, 0.22, 120);
    for (const [bx, bz] of [
      [this.sim.tileToWorldX(16) - CELL_SIZE / 2, -HALF_WORLD - 60],
      [this.sim.tileToWorldX(17) + CELL_SIZE / 2, -HALF_WORLD - 60],
      [this.sim.tileToWorldX(18) - CELL_SIZE / 2, HALF_WORLD + 60],
      [this.sim.tileToWorldX(19) + CELL_SIZE / 2, HALF_WORLD + 60],
    ]) {
      const ob = new THREE.Mesh(outerBankGeom, this.bankMat);
      ob.position.set(bx, -0.26, bz);
      this.envGroup.add(ob);
    }

    // Distant stepped architectural mountain silhouettes framing the horizon
    this.mountainMat = new THREE.MeshStandardMaterial({ color: pal.mountain, roughness: 0.96, flatShading: true });
    const ringCount = 30;
    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2;
      const rad = 46 + ((i * 17) % 18);
      const h = 9 + ((i * 11) % 11);
      const r = 9 + ((i * 7) % 10);
      const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5 + (i % 3)), this.mountainMat);
      peak.position.set(Math.cos(ang) * rad, h / 2 - 1.0, Math.sin(ang) * rad);
      peak.rotation.y = i * 0.7;
      peak.scale.set(1.55, 1, 1.0);
      this.envGroup.add(peak);
    }

    // Matte conifer clusters strictly on dry outer land banks (never inside water channels!)
    this.outerTrunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5b4a, roughness: 0.95 });
    this.outerPineMat = new THREE.MeshStandardMaterial({ color: 0x5c7c5e, roughness: 0.9 });
    for (let i = 0; i < 48; i++) {
      const side = i % 4;
      const pos = ((i * 17) % 44) - 22;
      const off = 26.2 + ((i * 5) % 9);
      const tx = side === 0 ? pos : side === 1 ? pos : side === 2 ? -off : off;
      const tz = side === 0 ? -off : side === 1 ? off : pos;
      // Keep north & south river channels clear of trees!
      if (tx >= 5.5 && tx <= 18.5 && Math.abs(tz) >= 22) continue;
      const sc = 0.85 + ((i * 3) % 5) * 0.14;
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * sc, 0.1 * sc, 0.4 * sc, 5), this.outerTrunkMat);
      tr.position.set(tx, -0.34 + 0.2 * sc, tz);
      this.envGroup.add(tr);
      const cn = new THREE.Mesh(new THREE.ConeGeometry(0.42 * sc, 1.05 * sc, 6), this.outerPineMat);
      cn.position.set(tx, -0.34 + 0.85 * sc, tz);
      cn.castShadow = true;
      this.envGroup.add(cn);
    }

    this.rebuildGridHelper(pal.gridLine);
  }

  private buildHeatPlane(): void {
    const size = GRID_SIZE * CELL_SIZE;
    const geom = new THREE.PlaneGeometry(size, size, GRID_SIZE - 1, GRID_SIZE - 1);
    geom.rotateX(-Math.PI / 2);
    const count = geom.attributes.position.count;
    this.heatColors = new Float32Array(count * 3);
    geom.setAttribute('color', new THREE.BufferAttribute(this.heatColors, 3));
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    this.heatMesh = new THREE.Mesh(geom, mat);
    this.heatMesh.position.y = 0.045; // sits neatly under road lane markings & crosswalks!
    this.heatMesh.visible = false;
    this.lensGroup.add(this.heatMesh);
  }

  private buildSelectionGizmo(): void {
    this.selectionBracket = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, depthTest: false });
    const h = 0.16;
    const arm = 0.48;
    const thick = 0.06;
    const half = CELL_SIZE * 0.49;

    const corners: Array<[number, number, number, number]> = [
      [-half, -half, 1, 1],
      [half, -half, -1, 1],
      [-half, half, 1, -1],
      [half, half, -1, -1],
    ];
    for (const [cx, cz, sx, sz] of corners) {
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(arm, 0.05, thick), mat);
      b1.position.set(cx + sx * (arm / 2), h, cz);
      b1.renderOrder = 10;
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(thick, 0.05, arm), mat);
      b2.position.set(cx, h, cz + sz * (arm / 2));
      b2.renderOrder = 10;
      this.selectionBracket.add(b1, b2);
    }
    this.selectionBracket.visible = false;
    this.selectionGroup.add(this.selectionBracket);

    const ringGeom = new THREE.RingGeometry(0.95, 1.0, 48);
    ringGeom.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.selectionRing = new THREE.Mesh(ringGeom, ringMat);
    this.selectionRing.position.y = 0.15;
    this.selectionRing.visible = false;
    this.selectionGroup.add(this.selectionRing);
  }

  private clearSmoke(): void {
    for (const s of this.smokePuffs) this.smokeGroup.remove(s.mesh);
    this.smokePuffs = [];
  }

  private disposeGroupResources(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.Line || child instanceof THREE.LineSegments) {
        child.geometry.dispose();
        const m = child.material;
        if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
        else m.dispose();
      }
    });
  }

  private rebuildAllTiles(): void {
    // Clear and dispose existing bundles cleanly
    for (let i = 0; i < this.tileBundles.length; i++) {
      const b = this.tileBundles[i];
      if (b) {
        this.tilesGroup.remove(b.group);
        this.disposeGroupResources(b.group);
        this.tileBundles[i] = null;
      }
    }
    this.clearSmoke();

    const palette = this.getActivePalette();
    const isLensMode = this.dataLens !== 'none';

    for (const tile of this.sim.tiles) {
      if (tile.kind === 'empty' || tile.kind === 'water') continue;
      let bundle: TileMeshBundle;
      if (isRoadKind(tile.kind)) {
        const mask = this.sim.getNeighborMask(tile.x, tile.z);
        bundle = buildRoadTileMesh(tile, mask, palette, isLensMode);
      } else {
        bundle = buildStructureTileMesh(tile, palette);
      }
      const wx = this.sim.tileToWorldX(tile.x);
      const wz = this.sim.tileToWorldZ(tile.z);
      bundle.group.position.set(wx, 0, wz);
      this.tilesGroup.add(bundle.group);
      this.tileBundles[tile.index] = bundle;

      // Seed subtle rising smoke puffs on gas turbine & industrial chimneys
      if (bundle.smokeAnchors.length > 0 && this.theme !== 'blueprint') {
        for (const localAnchor of bundle.smokeAnchors) {
          const worldAnchor = localAnchor.clone();
          worldAnchor.applyAxisAngle(new THREE.Vector3(0, 1, 0), bundle.group.rotation.y);
          worldAnchor.add(bundle.group.position);
          for (let p = 0; p < 3; p++) {
            const m = new THREE.Mesh(this.smokeGeom, this.smokeMat);
            m.position.copy(worldAnchor);
            this.smokeGroup.add(m);
            this.smokePuffs.push({
              mesh: m,
              anchor: worldAnchor,
              age: (p / 3) * 2.8,
              life: 2.8,
              driftX: 0.45 + Math.random() * 0.25,
              driftZ: -0.25 + (Math.random() - 0.5) * 0.2,
            });
          }
        }
      }
    }

    this.lastTerrainVersion = this.sim.terrainVersion;
    this.updateLensColorsImmediate();
  }

  private updateLensColorsImmediate(): void {
    const lens = this.dataLens;
    const pal = this.getActivePalette();

    for (const tile of this.sim.tiles) {
      const b = this.tileBundles[tile.index];
      if (!b) continue;

      // Always restore base palette roles first so switching ANY lens or theme is instantaneous & leak-free!
      for (const entry of b.paletteMats) {
        entry.mat.color.setHex(pal[entry.role]);
      }

      if (lens === 'none') {
        continue;
      }

      if (lens === 'flow') {
        if (isRoadKind(tile.kind) && b.roadMat) {
          b.roadMat.color.setHex(congestionColor(tile.congestion));
        }
        // Every non-road building (including transit_hub & trees) stays crisp neutral greyscale!
      } else if (lens === 'heat') {
        const col = heatColor(tile.heat);
        if (b.roadMat) b.roadMat.color.setHex(heatColor(tile.heat * 0.85));
        if (b.primaryMat) b.primaryMat.color.setHex(col);
        if (b.accentMat) b.accentMat.color.setHex(col);
      } else if (lens === 'power') {
        if (isPowerSourceKind(tile.kind)) {
          if (b.primaryMat) b.primaryMat.color.setHex(0xf59e0b);
          if (b.accentMat) b.accentMat.color.setHex(0xfbbf24);
        } else if (tile.kind === 'substation') {
          if (b.primaryMat) b.primaryMat.color.setHex(0x0ea5e9);
          if (b.accentMat) b.accentMat.color.setHex(0x38bdf8);
        } else if (isRoadKind(tile.kind) && b.roadMat) {
          b.roadMat.color.setHex(tile.powered ? 0x4b5563 : 0xdc3b32);
        } else if (isBuildingKind(tile.kind) || tile.kind === 'transit_hub') {
          const col = powerColor(tile.powered, tile.powerLoadRatio);
          if (b.primaryMat) b.primaryMat.color.setHex(col);
          if (b.accentMat) b.accentMat.color.setHex(col);
        }
      } else if (lens === 'path') {
        if (isRoadKind(tile.kind) && b.roadMat) {
          b.roadMat.color.setHex(0x4b535d);
        } else if (isBuildingKind(tile.kind)) {
          const col = valueColor(tile.landValue);
          if (b.primaryMat) b.primaryMat.color.setHex(col);
        } else if (tile.kind === 'transit_hub' && b.accentMat) {
          b.accentMat.color.setHex(0x38bdf8);
        }
      }
    }

    // Update heat vertex color plane
    this.heatMesh.visible = lens === 'heat';
    if (lens === 'heat') {
      const c = new THREE.Color();
      for (let z = 0; z < GRID_SIZE; z++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          const t = this.sim.getTile(x, z)!;
          c.setHex(heatColor(t.heat));
          const i3 = (z * GRID_SIZE + x) * 3;
          this.heatColors[i3] = c.r;
          this.heatColors[i3 + 1] = c.g;
          this.heatColors[i3 + 2] = c.b;
        }
      }
      this.heatMesh.geometry.attributes.color.needsUpdate = true;
    }
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const child = g.children.pop()!;
      if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
        child.geometry.dispose();
        const m = child.material;
        if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
        else m.dispose();
      }
    }
  }

  private rebuildLensOverlays(force = false): void {
    const key = `${this.dataLens}:${this.sim.terrainVersion}:${this.sim.powerLinks.length}:${this.sim.pathArcs.length}`;
    if (!force && key === this.lastLensRebuildKey) return;
    this.lastLensRebuildKey = key;

    this.clearGroup(this.powerLinesGroup);
    this.clearGroup(this.pathArcsGroup);
    this.clearGroup(this.coverageRingsGroup);
    this.tracerDots = [];

    if (this.dataLens === 'power') {
      // Substation coverage rings on ground plane
      for (const tile of this.sim.tiles) {
        if (tile.kind !== 'substation') continue;
        const wx = this.sim.tileToWorldX(tile.x);
        const wz = this.sim.tileToWorldZ(tile.z);
        const fill = new THREE.Mesh(
          new THREE.CircleGeometry(6.2 * CELL_SIZE, 40),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.1, depthWrite: false }),
        );
        fill.rotation.x = -Math.PI / 2;
        fill.position.set(wx, 0.13, wz);
        this.coverageRingsGroup.add(fill);
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(6.14 * CELL_SIZE, 6.26 * CELL_SIZE, 48),
          new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthWrite: false }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(wx, 0.14, wz);
        this.coverageRingsGroup.add(ring);
      }

      // High-voltage distribution arcs rendered as crisp visible 3D tubes!
      for (const link of this.sim.powerLinks) {
        const yBase = link.kind === 'trunk' ? 1.65 : 0.95;
        const start = new THREE.Vector3(link.fromX, yBase, link.fromZ);
        const end = new THREE.Vector3(link.toX, yBase, link.toZ);
        const mid = start.clone().lerp(end, 0.5);
        mid.y += link.kind === 'trunk' ? 2.4 : 0.75;
        const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        const col = link.loadRatio > 0.96 ? 0xef4444 : link.kind === 'trunk' ? 0xf59e0b : 0x0ea5e9;
        const radius = link.kind === 'trunk' ? 0.08 : 0.038;
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 20, radius, 6, false),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: link.kind === 'trunk' ? 0.92 : 0.55 }),
        );
        this.powerLinesGroup.add(tube);

        if (link.kind === 'trunk') {
          const dot = new THREE.Mesh(
            new THREE.SphereGeometry(0.18, 8, 8),
            new THREE.MeshBasicMaterial({ color: 0xffffff }),
          );
          this.powerLinesGroup.add(dot);
          this.tracerDots.push({ mesh: dot, curve, phase: Math.random(), speed: 0.42 });
        }
      }
    } else if (this.dataLens === 'path') {
      // Animated curved OD trajectory tubes + traveling tracer beads
      for (const arc of this.sim.pathArcs) {
        const start = new THREE.Vector3(arc.fromX, 0.35, arc.fromZ);
        const end = new THREE.Vector3(arc.toX, 0.35, arc.toZ);
        const dist = start.distanceTo(end);
        const mid = start.clone().lerp(end, 0.5);
        mid.y = 1.9 + Math.min(5.2, dist * 0.24);
        const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        const col = arc.kind === 'transit' ? 0x0ea5e9 : arc.kind === 'freight' ? 0xe69a2e : 0x2fb36d;
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 24, 0.06, 6, false),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.78 }),
        );
        this.pathArcsGroup.add(tube);

        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xffffff }),
        );
        this.pathArcsGroup.add(dot);
        this.tracerDots.push({ mesh: dot, curve, phase: Math.random(), speed: 0.32 + arc.volume * 0.25 });
      }
    } else if (this.dataLens === 'flow') {
      // Subtle animated trunk flow dashes on avenue spines
      for (const tile of this.sim.tiles) {
        if (!tile.signal.isIntersection || tile.congestion < 0.35) continue;
        const wx = this.sim.tileToWorldX(tile.x);
        const wz = this.sim.tileToWorldZ(tile.z);
        const pad = new THREE.Mesh(
          new THREE.RingGeometry(0.88, 1.08, 24),
          new THREE.MeshBasicMaterial({
            color: congestionColor(tile.congestion),
            transparent: true,
            opacity: 0.75,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(wx, 0.14, wz);
        this.coverageRingsGroup.add(pad);
      }
    }
  }

  private updateSelectionGizmo(): void {
    if (this.selectedRouteLine) {
      this.selectionGroup.remove(this.selectedRouteLine);
      this.selectedRouteLine.geometry.dispose();
      (this.selectedRouteLine.material as THREE.Material).dispose();
      this.selectedRouteLine = null;
    }

    if (!this.selection) {
      this.selectionBracket.visible = false;
      this.selectionRing.visible = false;
      return;
    }

    if (this.selection.type === 'tile') {
      const t = this.sim.tiles[this.selection.tileIndex];
      if (!t) {
        this.selectionBracket.visible = false;
        this.selectionRing.visible = false;
        return;
      }
      const wx = this.sim.tileToWorldX(t.x);
      const wz = this.sim.tileToWorldZ(t.z);
      this.selectionBracket.position.set(wx, 0, wz);
      this.selectionBracket.visible = true;

      // Show coverage radius ring for substation / park / transit hub
      const radiusTiles =
        t.kind === 'substation' ? 6.2 :
        t.kind === 'park' ? 4.3 :
        t.kind === 'transit_hub' ? 6.5 : 0;
      if (radiusTiles > 0) {
        this.selectionRing.position.set(wx, 0.15, wz);
        this.selectionRing.scale.setScalar(radiusTiles * CELL_SIZE);
        (this.selectionRing.material as THREE.MeshBasicMaterial).color.setHex(
          t.kind === 'park' ? 0x34d399 : t.kind === 'transit_hub' ? 0x38bdf8 : 0xfbbf24,
        );
        this.selectionRing.visible = true;
      } else {
        this.selectionRing.visible = false;
      }
    } else {
      this.selectionRing.visible = false;
    }
  }

  private updateDynamicSignalsAndVehicles(alpha: number, dt: number): void {
    // 1. Update live traffic signal bulbs & alert beacons
    const pulse = 0.65 + 0.35 * Math.sin(this.clockSec * 5.2);
    for (const tile of this.sim.tiles) {
      const b = this.tileBundles[tile.index];
      if (!b) continue;
      if (tile.signal.isIntersection && b.nsBulbMats.length > 0) {
        const p = tile.signal.phase;
        const nsCol = p === 'ns_green' ? 0x22c55e : p === 'ns_amber' ? 0xf59e0b : 0xef4444;
        const ewCol = p === 'ew_green' ? 0x22c55e : p === 'ew_amber' ? 0xf59e0b : 0xef4444;
        for (const m of b.nsBulbMats) m.color.setHex(nsCol);
        for (const m of b.ewBulbMats) m.color.setHex(ewCol);
      }
      if (b.beaconMesh && b.beaconMat) {
        if (tile.alert) {
          b.beaconMesh.visible = true;
          b.beaconMesh.rotation.y += dt * 2.2;
          const col =
            tile.alert === 'congestion' ? 0xef4444 :
            tile.alert === 'no_power' ? 0xf59e0b :
            tile.alert === 'overload' ? 0xdc2626 : 0xf97316;
          b.beaconMat.color.setHex(col);
          b.beaconMat.opacity = pulse;
          const s = 0.85 + 0.25 * pulse;
          b.beaconMesh.scale.setScalar(s);
        } else {
          b.beaconMesh.visible = false;
        }
      }
    }

    // 2. Sync and smoothly interpolate vehicle meshes at full 60-144 FPS
    const liveIds = new Set<number>();
    for (const v of this.sim.vehicles) {
      liveIds.add(v.id);
      let vis = this.vehicleVisuals.get(v.id);
      if (!vis) {
        vis = this.createVehicleVisual(v);
        this.vehicleVisuals.set(v.id, vis);
        this.vehiclesGroup.add(vis.group);
      }
      const x = v.prevX + (v.x - v.prevX) * alpha;
      const z = v.prevZ + (v.z - v.prevZ) * alpha;
      let dYaw = ((v.yaw - v.prevYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (dYaw < -Math.PI) dYaw += Math.PI * 2;
      const yaw = v.prevYaw + dYaw * alpha;

      vis.group.position.set(x, 0.08, z);
      vis.group.rotation.y = yaw;
      vis.brakeMat.color.setHex(v.stoppedAtSignal || v.speed < 0.35 ? 0xff2d20 : 0x551818);

      // Update selected vehicle bracket & animated ground route line
      if (this.selection?.type === 'vehicle' && this.selection.vehicleId === v.id) {
        this.selectionBracket.visible = true;
        this.selectionBracket.position.set(x, 0.05, z);
        if (!this.selectedRouteLine) {
          const pts = v.route.map((idx) => {
            const t = this.sim.tiles[idx];
            return new THREE.Vector3(this.sim.tileToWorldX(t.x), 0.19, this.sim.tileToWorldZ(t.z));
          });
          this.selectedRouteLine = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(pts),
            new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.95 }),
          );
          this.selectionGroup.add(this.selectedRouteLine);
        }
      }
    }

    // Remove finished vehicles
    for (const [id, vis] of this.vehicleVisuals) {
      if (!liveIds.has(id)) {
        this.vehiclesGroup.remove(vis.group);
        this.vehicleVisuals.delete(id);
      }
    }

    // 3. Animate smoke plumes
    for (const p of this.smokePuffs) {
      p.age += dt * (this.speed === 0 ? 0.15 : Math.min(2.5, 0.6 + this.speed * 0.4));
      if (p.age >= p.life) p.age -= p.life;
      const u = p.age / p.life;
      p.mesh.position.set(
        p.anchor.x + p.driftX * u,
        p.anchor.y + u * 1.45,
        p.anchor.z + p.driftZ * u,
      );
      const sc = 0.5 + u * 1.65;
      p.mesh.scale.setScalar(sc);
      p.mesh.visible = this.dataLens === 'none' || this.dataLens === 'heat';
    }

    // 4. Animate water shimmer softly
    this.riverGroup.position.y = Math.sin(this.clockSec * 1.1) * 0.015;

    // 5. Animate tracer dots along power & OD path arcs
    for (const dot of this.tracerDots) {
      dot.phase = (dot.phase + dt * dot.speed) % 1;
      const pos = dot.curve.getPoint(dot.phase);
      dot.mesh.position.copy(pos);
    }
  }

  private createVehicleVisual(v: Vehicle): VehicleVisual {
    const group = new THREE.Group();
    const isDark = this.theme === 'blueprint' && this.dataLens === 'none';
    const bodyCol = this.dataLens === 'flow'
      ? (v.stoppedAtSignal ? 0xef4444 : 0x22c55e)
      : isDark ? 0x9fc2e3 : v.colorHex;
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.4, metalness: 0.25 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x22303e, roughness: 0.18, metalness: 0.6 });
    const brakeMat = new THREE.MeshBasicMaterial({ color: 0x551818 });

    let w = 0.28;
    let h = 0.16;
    let len = 0.56;
    if (v.type === 'van') { w = 0.3; h = 0.24; len = 0.68; }
    else if (v.type === 'truck') { w = 0.34; h = 0.32; len = 0.92; }
    else if (v.type === 'bus') { w = 0.34; h = 0.28; len = 1.04; }

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), bodyMat);
    chassis.position.y = h / 2 + 0.02;
    chassis.castShadow = true;
    group.add(chassis);

    if (v.type === 'sedan') {
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.12, len * 0.52), glassMat);
      cabin.position.set(0, h + 0.06, -0.03);
      group.add(cabin);
    } else if (v.type === 'truck') {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.22, 0.24), glassMat);
      cab.position.set(0, 0.18, len * 0.36);
      group.add(cab);
    } else {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.08, len * 0.78), glassMat);
      strip.position.set(0, h * 0.78, 0.02);
      group.add(strip);
    }

    // Rear brake light bar (facing -Z local)
    const brake = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, 0.05, 0.03), brakeMat);
    brake.position.set(0, 0.11, -len / 2 - 0.01);
    group.add(brake);

    return { group, brakeMat, bodyMat, vehicleId: v.id };
  }

  private rebuildGhost(): void {
    this.clearGroup(this.ghostGroup);
    if (this.tool === 'select' || !this.hoverTile) return;

    const pal = this.getActivePalette();
    let tilesToPreview: Array<{ x: number; z: number }>;
    if (this.isDraggingBuild && this.dragStartTile && TOOL_SPECS[this.tool].draggable) {
      tilesToPreview = this.sim.computeRoadPath(
        this.dragStartTile.x,
        this.dragStartTile.z,
        this.hoverTile.x,
        this.hoverTile.z,
      );
    } else {
      tilesToPreview = [this.hoverTile];
    }

    for (const pt of tilesToPreview) {
      const check = this.sim.checkPlacement(this.tool, pt.x, pt.z);
      const wx = this.sim.tileToWorldX(pt.x);
      const wz = this.sim.tileToWorldZ(pt.z);
      const tintColor = check.valid ? 0x22c55e : 0xef4444;

      if (this.tool === 'bulldoze') {
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(CELL_SIZE * 0.96, 0.45, CELL_SIZE * 0.96),
          new THREE.MeshBasicMaterial({ color: tintColor, transparent: true, opacity: 0.36, depthWrite: false }),
        );
        box.position.set(wx, 0.25, wz);
        this.ghostGroup.add(box);
      } else {
        const preview = buildGhostMesh(this.tool as TileKind, pal);
        preview.position.set(wx, 0.04, wz);
        if (!isRoadKind(this.tool as TileKind)) {
          preview.rotation.y = -this.rotation * (Math.PI / 2);
        }
        preview.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = false;
            obj.receiveShadow = false;
            obj.material = new THREE.MeshBasicMaterial({
              color: tintColor,
              transparent: true,
              opacity: check.valid ? 0.44 : 0.56,
              depthWrite: false,
            });
          }
        });
        this.ghostGroup.add(preview);
      }

      // Crisp ground outline border
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(CELL_SIZE * 0.98, 0.08, CELL_SIZE * 0.98)),
        new THREE.LineBasicMaterial({ color: tintColor }),
      );
      edges.position.set(wx, 0.06, wz);
      this.ghostGroup.add(edges);
    }
  }

  private getTileAtPointer(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return null;
    return this.sim.worldToTile(hit.x, hit.z);
  }

  private pickVehicleAtPointer(clientX: number, clientY: number): number | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    let bestId: number | null = null;
    let bestDist = 1e9;
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return null;

    for (const v of this.sim.vehicles) {
      const d = Math.hypot(v.x - hit.x, v.z - hit.z);
      if (d < 0.72 && d < bestDist) {
        bestDist = d;
        bestId = v.id;
      }
    }
    return bestId;
  }

  private updateHoverFeedback(clientX: number, clientY: number): void {
    const coord = this.getTileAtPointer(clientX, clientY);
    this.hoverTile = coord;

    if (this.tool === 'select' || !coord) {
      this.callbacks.onHoverInfo(null);
      if (!coord) {
        this.clearGroup(this.ghostGroup);
        this.lastGhostKey = '';
      }
      return;
    }

    const dragKey = this.isDraggingBuild && this.dragStartTile
      ? `${this.dragStartTile.x},${this.dragStartTile.z}`
      : 'single';
    const key = `${this.tool}:${this.rotation}:${coord.x},${coord.z}:${dragKey}:${this.sim.terrainVersion}`;
    if (key !== this.lastGhostKey) {
      this.lastGhostKey = key;
      this.rebuildGhost();
    }

    const path = this.isDraggingBuild && this.dragStartTile && TOOL_SPECS[this.tool].draggable
      ? this.sim.computeRoadPath(this.dragStartTile.x, this.dragStartTile.z, coord.x, coord.z)
      : [coord];

    let totalCost = 0;
    let firstInvalid: PlacementCheck | null = null;
    for (const pt of path) {
      const c = this.sim.checkPlacement(this.tool, pt.x, pt.z);
      if (c.valid) totalCost += c.cost;
      else if (!firstInvalid) firstInvalid = c;
    }
    const primaryCheck = path.length === 1
      ? this.sim.checkPlacement(this.tool, coord.x, coord.z)
      : { valid: totalCost > 0 || !firstInvalid, reason: firstInvalid ? firstInvalid.reason : '', cost: totalCost };

    this.callbacks.onHoverInfo({
      x: coord.x,
      z: coord.z,
      screenX: clientX,
      screenY: clientY,
      check: primaryCheck,
      pathCount: path.length,
      totalCost,
    });
  }

  private handlePointerMove(e: PointerEvent): void {
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (this.isOrbiting) {
      this.camGoalTheta -= dx * 0.0068;
      this.camGoalPhi = clamp(this.camGoalPhi - dy * 0.0058, 0.28, 1.24);
      return;
    }

    if (this.isPanning) {
      const panSpeed = this.camDist * 0.0018;
      const forward = new THREE.Vector3(-Math.sin(this.camTheta), 0, -Math.cos(this.camTheta));
      const right = new THREE.Vector3(Math.cos(this.camTheta), 0, -Math.sin(this.camTheta));
      this.camGoalTarget.addScaledVector(right, -dx * panSpeed);
      this.camGoalTarget.addScaledVector(forward, dy * panSpeed);
      this.clampCamTarget();
      return;
    }

    this.updateHoverFeedback(e.clientX, e.clientY);
  }

  private handlePointerDown(e: PointerEvent): void {
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.downX = e.clientX;
    this.downY = e.clientY;

    if (e.button === 2 || e.button === 1) {
      if (e.shiftKey) this.isPanning = true;
      else this.isOrbiting = true;
      return;
    }

    if (e.button === 0 && e.shiftKey) {
      this.isPanning = true;
      return;
    }

    if (e.button === 0 && this.tool !== 'select') {
      const coord = this.getTileAtPointer(e.clientX, e.clientY);
      if (coord && TOOL_SPECS[this.tool].draggable) {
        this.isDraggingBuild = true;
        this.dragStartTile = coord;
        this.lastGhostKey = '';
        this.updateHoverFeedback(e.clientX, e.clientY);
      }
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    if (this.isOrbiting || this.isPanning) {
      this.isOrbiting = false;
      this.isPanning = false;
      return;
    }

    const moved = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);

    if (e.button === 0 && this.isDraggingBuild && this.dragStartTile && this.tool !== 'select') {
      const endCoord = this.getTileAtPointer(e.clientX, e.clientY) ?? this.dragStartTile;
      const path = this.sim.computeRoadPath(this.dragStartTile.x, this.dragStartTile.z, endCoord.x, endCoord.z);
      let applied = false;
      for (const pt of path) {
        if (this.sim.applyTool(this.tool, pt.x, pt.z, this.rotation)) applied = true;
      }
      this.isDraggingBuild = false;
      this.dragStartTile = null;
      this.lastGhostKey = '';
      if (applied) {
        this.rebuildAllTiles();
        this.rebuildLensOverlays(true);
        this.callbacks.onTelemetryTick();
      }
      this.updateHoverFeedback(e.clientX, e.clientY);
      return;
    }

    if (e.button === 0 && moved < 6) {
      if (this.tool === 'select') {
        // Prioritize vehicle pick slightly for effortless clicking on cars
        const vehicleId = this.pickVehicleAtPointer(e.clientX, e.clientY);
        if (vehicleId !== null) {
          this.selection = { type: 'vehicle', vehicleId };
          this.updateSelectionGizmo();
          this.callbacks.onSelect(this.selection);
          return;
        }
        const coord = this.getTileAtPointer(e.clientX, e.clientY);
        if (coord) {
          const tile = this.sim.getTile(coord.x, coord.z);
          if (tile && tile.kind !== 'empty' && tile.kind !== 'water') {
            this.selection = { type: 'tile', tileIndex: tile.index };
            this.updateSelectionGizmo();
            this.callbacks.onSelect(this.selection);
            return;
          }
        }
        this.selection = null;
        this.updateSelectionGizmo();
        this.callbacks.onSelect(null);
      } else {
        const coord = this.getTileAtPointer(e.clientX, e.clientY);
        if (coord && this.sim.applyTool(this.tool, coord.x, coord.z, this.rotation)) {
          this.rebuildAllTiles();
          this.rebuildLensOverlays(true);
          this.callbacks.onTelemetryTick();
          this.lastGhostKey = '';
          this.updateHoverFeedback(e.clientX, e.clientY);
        }
      }
    }
  }

  private handleWheel(e: WheelEvent): void {
    e.preventDefault();
    const before = new THREE.Vector3();
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hasHit = this.raycaster.ray.intersectPlane(this.groundPlane, before);

    const factor = e.deltaY > 0 ? 1.12 : 0.89;
    const nextDist = clamp(this.camGoalDist * factor, 11, 78);
    // Zoom-to-cursor subtle bias so zooming focuses where you point
    if (hasHit && e.deltaY < 0) {
      before.x = clamp(before.x, -HALF_WORLD, HALF_WORLD);
      before.z = clamp(before.z, -HALF_WORLD, HALF_WORLD);
      this.camGoalTarget.lerp(before, 0.14);
    }
    this.camGoalDist = nextDist;
    this.clampCamTarget();
  }

  private clampCamTarget(): void {
    this.camGoalTarget.x = clamp(this.camGoalTarget.x, -HALF_WORLD * 0.9, HALF_WORLD * 0.9);
    this.camGoalTarget.z = clamp(this.camGoalTarget.z, -HALF_WORLD * 0.9, HALF_WORLD * 0.9);
  }

  private updateCameraInertia(dt: number): void {
    // WASD / Arrow smooth pan
    const panRate = (this.camDist * 0.58) * dt;
    const forward = new THREE.Vector3(-Math.sin(this.camTheta), 0, -Math.cos(this.camTheta));
    const right = new THREE.Vector3(Math.cos(this.camTheta), 0, -Math.sin(this.camTheta));
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) this.camGoalTarget.addScaledVector(forward, panRate);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) this.camGoalTarget.addScaledVector(forward, -panRate);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.camGoalTarget.addScaledVector(right, -panRate);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.camGoalTarget.addScaledVector(right, panRate);
    if (this.keys.has('KeyQ')) this.camGoalTheta += 1.2 * dt;
    if (this.keys.has('KeyE')) this.camGoalTheta -= 1.2 * dt;
    this.clampCamTarget();

    const damp = 1 - Math.exp(-8.5 * dt);
    this.camTarget.lerp(this.camGoalTarget, damp);
    this.camTheta += (this.camGoalTheta - this.camTheta) * damp;
    this.camPhi += (this.camGoalPhi - this.camPhi) * damp;
    this.camDist += (this.camGoalDist - this.camDist) * damp;
    this.updateCameraTransform();
  }

  private updateCameraTransform(): void {
    const sinPhi = Math.sin(this.camPhi);
    const x = this.camTarget.x + this.camDist * sinPhi * Math.sin(this.camTheta);
    const y = this.camTarget.y + this.camDist * Math.cos(this.camPhi);
    const z = this.camTarget.z + this.camDist * sinPhi * Math.cos(this.camTheta);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.camTarget);
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private loop(now: number): void {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame((t) => this.loop(t));

    const frameDt = Math.min(0.08, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    this.clockSec += frameDt;

    // Decoupled fixed-timestep simulation accumulator (smooth even at 5x speed!)
    if (this.speed > 0) {
      this.accumulator += frameDt * this.speed;
      const maxSteps = 12;
      let steps = 0;
      while (this.accumulator >= FIXED_DT && steps < maxSteps) {
        this.sim.step();
        this.accumulator -= FIXED_DT;
        steps++;
      }
      if (steps >= maxSteps) this.accumulator = 0;
    }

    if (this.sim.terrainVersion !== this.lastTerrainVersion) {
      this.rebuildAllTiles();
      this.rebuildLensOverlays(true);
    }

    const alpha = clamp(this.accumulator / FIXED_DT, 0, 1);
    this.updateCameraInertia(frameDt);
    this.updateDynamicSignalsAndVehicles(alpha, frameDt);

    // Periodic lens color refresh (cheap, ~8 Hz)
    this.hudTimer += frameDt;
    if (this.hudTimer >= 0.12) {
      this.hudTimer = 0;
      if (this.dataLens !== 'none') {
        this.updateLensColorsImmediate();
        this.rebuildLensOverlays(false);
      }
      // Refresh vehicle color if Flow lens toggled
      if (this.dataLens === 'flow') {
        for (const v of this.sim.vehicles) {
          const vis = this.vehicleVisuals.get(v.id);
          if (vis) vis.bodyMat.color.setHex(v.stoppedAtSignal || v.speed < 0.35 ? 0xef4444 : 0x22c55e);
        }
      }
      this.callbacks.onTelemetryTick();
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    const dom = this.renderer.domElement;
    window.removeEventListener('resize', this.onResizeBound);
    dom.removeEventListener('pointermove', this.onPointerMoveBound);
    dom.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    dom.removeEventListener('wheel', this.onWheelBound);
    dom.removeEventListener('contextmenu', this.onContextMenuBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
