import * as THREE from 'three';
import { TOOL_SPECS, isBuildingKind, isRoadKind } from '../engine/catalog';
import { SimEngine } from '../engine/SimEngine';
import {
  CELL_SIZE,
  FIXED_DT,
  GRID_SIZE,
  HALF_WORLD,
  type DataLens,
  type Direction,
  type SelectionTarget,
  type SimSpeed,
  type TileKind,
  type ToolId,
  type VisualTheme,
} from '../engine/types';
import { soundEngine } from '../audio/SoundEngine';
import { AmbientLifeController } from './AmbientLifeController';
import { DataLensController } from './DataLensController';
import { DaylightController } from './DaylightController';
import { buildDioramaEnvironment, type DioramaEnvironment } from './environmentBuilder';
import { PlacementController, type HoverPreviewSummary } from './PlacementController';
import {
  BLUEPRINT_PALETTE,
  DAYLIGHT_PALETTE,
  GREYSCALE_PALETTE,
  buildRoadTileMesh,
  buildStructureTileMesh,
  lerpColorHex,
  type ThemePalette,
  type TileMeshBundle,
} from './StructureFactory';

export interface SelectionProjection {
  screenX: number;
  screenY: number;
  visible: boolean;
}

export interface HoverUIInfo extends HoverPreviewSummary {
  screenX: number;
  screenY: number;
}

export interface RendererCallbacks {
  onSelect: (target: SelectionTarget) => void;
  onHoverInfo: (info: HoverUIInfo | null) => void;
  onTelemetryTick: () => void;
  onProjectSelection?: (projection: SelectionProjection | null) => void;
}

interface ScalePopAnim {
  group: THREE.Group;
  age: number;
  duration: number;
}

interface DemolishCollapseAnim {
  group: THREE.Group;
  age: number;
  duration: number;
}

interface DustRingFX {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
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
  private fxGroup = new THREE.Group();
  private selectionGroup = new THREE.Group();

  // Modular scene controllers
  private dioramaEnv!: DioramaEnvironment;
  private ambient!: AmbientLifeController;
  private placement!: PlacementController;
  private dataLensCtrl!: DataLensController;
  private daylight = new DaylightController();
  private gridHelper!: THREE.GridHelper;

  // Tile bundles & tactile FX tracking
  private tileBundles: Array<TileMeshBundle | null> = new Array(GRID_SIZE * GRID_SIZE).fill(null);
  private prevTileKinds: TileKind[] = new Array(GRID_SIZE * GRID_SIZE).fill('empty');
  private prevTileLevels: number[] = new Array(GRID_SIZE * GRID_SIZE).fill(1);
  private hasBooted = false;
  private placeAnims: ScalePopAnim[] = [];
  private demolishAnims: DemolishCollapseAnim[] = [];
  private dustRings: DustRingFX[] = [];
  private dustRingGeo = new THREE.RingGeometry(0.32, 0.54, 22);

  // Smooth terrain desaturation interpolation state
  private desatMix = 0;
  private targetDesat = 0;
  private blendedPalette: ThemePalette = { ...DAYLIGHT_PALETTE };

  // Selection gizmo & zero-alloc 3D screen-space projection cache
  private selectionBracket!: THREE.Group;
  private selectionRing!: THREE.Mesh;
  private selectedRouteLine: THREE.Line | null = null;
  private readonly projVec = new THREE.Vector3();
  private viewportW = 1440;
  private viewportH = 900;
  private lastProjSent = false;

  // State synced from UI
  private tool: ToolId = 'select';
  private rotation: Direction = 0;
  private speed: SimSpeed = 1;
  private dataLens: DataLens = 'none';
  private theme: VisualTheme = 'daylight';
  private lockMidday = false;
  private selection: SelectionTarget = null;
  private lastTerrainVersion = -1;
  private prevDragTileKey = '';

  // Camera inertia state (balanced isometric tilt showing hills/mountains framing the city)
  private camTarget = new THREE.Vector3(0, 0.3, 0.5);
  private camGoalTarget = new THREE.Vector3(0, 0.3, 0.5);
  private camTheta = Math.PI * 0.23;
  private camGoalTheta = Math.PI * 0.23;
  private camPhi = 0.97; // lower elevation angle shows distant mountain horizon
  private camGoalPhi = 0.97;
  private camDist = 47;
  private camGoalDist = 47;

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
    this.scene.fog = new THREE.Fog(DAYLIGHT_PALETTE.fog, 62, 158);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.viewportW = w;
    this.viewportH = h;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 260);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.domElement.setAttribute('role', 'application');
    this.renderer.domElement.setAttribute('aria-label', 'Simulation Viewport');
    container.appendChild(this.renderer.domElement);

    // Sunlit golden-daylight diorama lighting rig (sky/meadow bounce + tight city shadow frustum)
    this.hemiLight = new THREE.HemisphereLight(0xdceeff, 0x5e6b4f, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff2d6, 2.02);
    this.sunLight.position.set(34, 42, 28);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 12;
    this.sunLight.shadow.camera.far = 115;
    const s = 30;
    this.sunLight.shadow.camera.left = -s;
    this.sunLight.shadow.camera.right = s;
    this.sunLight.shadow.camera.top = s;
    this.sunLight.shadow.camera.bottom = -s;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0xc6def4, 0.28);
    this.rimLight.position.set(-28, 16, -24);
    this.scene.add(this.rimLight);

    this.dustRingGeo.rotateX(-Math.PI / 2);

    this.scene.add(this.envGroup);
    this.scene.add(this.tilesGroup);
    this.scene.add(this.fxGroup);
    this.scene.add(this.selectionGroup);

    this.buildEnvironment();
    this.ambient = new AmbientLifeController(this.sim, this.getActivePalette());
    this.placement = new PlacementController(this.sim);
    this.dataLensCtrl = new DataLensController(this.sim);
    this.scene.add(this.ambient.group);
    this.scene.add(this.placement.group);
    this.scene.add(this.dataLensCtrl.group);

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

  private getBasePalette(): ThemePalette {
    return this.theme === 'blueprint' ? BLUEPRINT_PALETTE : DAYLIGHT_PALETTE;
  }

  private computeBlendedPalette(mix: number): ThemePalette {
    if (mix <= 0.001) return this.getBasePalette();
    if (mix >= 0.999) return GREYSCALE_PALETTE;
    const base = this.getBasePalette();
    for (const k of Object.keys(base) as Array<keyof ThemePalette>) {
      this.blendedPalette[k] = lerpColorHex(base[k], GREYSCALE_PALETTE[k], mix);
    }
    return this.blendedPalette;
  }

  private getActivePalette(): ThemePalette {
    return this.computeBlendedPalette(this.desatMix);
  }

  setTool(tool: ToolId): void {
    if (this.tool === tool) return;
    this.tool = tool;
    this.isDraggingBuild = false;
    this.dragStartTile = null;
    this.gridHelper.visible = tool !== 'select' || this.theme === 'blueprint';
    this.placement.updatePreview(tool, this.rotation, this.hoverTile, null, false, this.getActivePalette());
  }

  setRotation(rot: Direction): void {
    this.rotation = rot;
    this.placement.updatePreview(this.tool, rot, this.hoverTile, this.dragStartTile, this.isDraggingBuild, this.getActivePalette());
  }

  setSpeed(speed: SimSpeed): void {
    this.speed = speed;
  }

  setDataLens(lens: DataLens): void {
    if (this.dataLens === lens) return;
    this.dataLens = lens;
    this.targetDesat = lens === 'none' ? 0 : 1;
    this.dataLensCtrl.rebuildOverlays(lens, true);
    this.dataLensCtrl.applyTileColors(lens, this.getActivePalette(), this.tileBundles, this.clockSec);
  }

  setTheme(theme: VisualTheme): void {
    if (this.theme === theme) return;
    this.theme = theme;
    this.applyAtmosphere();
    this.dataLensCtrl.applyTileColors(this.dataLens, this.getActivePalette(), this.tileBundles, this.clockSec);
    this.gridHelper.visible = this.tool !== 'select' || this.theme === 'blueprint';
  }

  setLockMidday(locked: boolean): void {
    if (this.lockMidday === locked) return;
    this.lockMidday = locked;
    this.applyAtmosphere();
  }

  setSelection(selection: SelectionTarget): void {
    this.selection = selection;
    this.updateSelectionGizmo();
  }

  resetCamera(): void {
    this.camGoalTarget.set(0, 0.3, 0.5);
    this.camGoalTheta = Math.PI * 0.23;
    this.camGoalPhi = 0.97;
    this.camGoalDist = 47;
  }

  focusTile(x: number, z: number): void {
    const wx = this.sim.tileToWorldX(x);
    const wz = this.sim.tileToWorldZ(z);
    this.camGoalTarget.set(wx, 0, wz);
    this.camGoalDist = Math.min(this.camGoalDist, 24);
  }

  panToWorld(wx: number, wz: number): void {
    this.camGoalTarget.set(wx, 0, wz);
    this.clampCamTarget();
  }

  getCameraInfo(): { targetX: number; targetZ: number; dist: number } {
    return { targetX: this.camTarget.x, targetZ: this.camTarget.z, dist: this.camDist };
  }

  private applyAtmosphere(): void {
    const pal = this.getActivePalette();
    this.scene.background = new THREE.Color(pal.bg);
    this.scene.fog = new THREE.Fog(pal.fog, 62, 158);
    this.dioramaEnv.setDesaturateMix(pal, this.theme, this.desatMix);
    this.ambient.updateAtmosphere(pal, this.theme, this.dataLens);
    this.daylight.apply(
      this.sim.metrics.clockMinutes,
      this.lockMidday,
      this.desatMix,
      this.theme,
      this.dataLens,
      this.sunLight,
      this.hemiLight,
      this.scene,
      this.tileBundles,
      (idx) => this.sim.tiles[idx]?.enabled ?? true,
    );
    this.rebuildGridHelper(pal.gridLine);
  }

  private rebuildGridHelper(colorHex: number): void {
    const visible = this.tool !== 'select' || this.theme === 'blueprint';
    if (this.gridHelper) {
      this.envGroup.remove(this.gridHelper);
      this.gridHelper.geometry.dispose();
      const gm = this.gridHelper.material;
      if (Array.isArray(gm)) gm.forEach((m) => m.dispose());
      else gm.dispose();
    }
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
    this.dioramaEnv = buildDioramaEnvironment(this.sim, pal);
    this.envGroup.add(this.dioramaEnv.group);
    this.rebuildGridHelper(pal.gridLine);
  }

  private buildSelectionGizmo(): void {
    this.selectionBracket = new THREE.Group();
    const amberMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, depthTest: false });
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, depthTest: false });
    const h = 0.16;
    const arm = 0.5;
    const thick = 0.065;
    const half = CELL_SIZE * 0.5;

    const corners: Array<[number, number, number, number]> = [
      [-half, -half, 1, 1],
      [half, -half, -1, 1],
      [-half, half, 1, -1],
      [half, half, -1, -1],
    ];
    for (const [cx, cz, sx, sz] of corners) {
      // Crisp outer amber corner L-brackets
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(arm, 0.055, thick), amberMat);
      b1.position.set(cx + sx * (arm / 2), h, cz);
      b1.renderOrder = 10;
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(thick, 0.055, arm), amberMat);
      b2.position.set(cx, h, cz + sz * (arm / 2));
      b2.renderOrder = 10;

      // Crisp inner white corner accent strips
      const w1 = new THREE.Mesh(new THREE.BoxGeometry(arm * 0.62, 0.06, thick * 0.48), whiteMat);
      w1.position.set(cx + sx * (arm * 0.34), h + 0.015, cz + sz * 0.075);
      w1.renderOrder = 11;
      const w2 = new THREE.Mesh(new THREE.BoxGeometry(thick * 0.48, 0.06, arm * 0.62), whiteMat);
      w2.position.set(cx + sx * 0.075, h + 0.015, cz + sz * (arm * 0.34));
      w2.renderOrder = 11;

      this.selectionBracket.add(b1, b2, w1, w2);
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

  private spawnDustRing(wx: number, wz: number, colorHex: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.dustRingGeo, mat);
    mesh.position.set(wx, 0.09, wz);
    mesh.scale.setScalar(0.65);
    this.fxGroup.add(mesh);
    this.dustRings.push({ mesh, mat, age: 0, duration: 0.24 });
  }

  private rebuildAllTiles(): void {
    // Count mutated tiles so bulk resets skip mass pop animations
    let changedCount = 0;
    if (this.hasBooted) {
      for (const tile of this.sim.tiles) {
        if (
          this.prevTileKinds[tile.index] !== tile.kind ||
          this.prevTileLevels[tile.index] !== tile.level
        ) {
          changedCount++;
        }
      }
    }
    const animateChanges = this.hasBooted && changedCount > 0 && changedCount <= 36;

    for (let i = 0; i < this.tileBundles.length; i++) {
      const b = this.tileBundles[i];
      if (!b) continue;
      const tile = this.sim.tiles[i];
      const wasOccupied = this.prevTileKinds[i] !== 'empty' && this.prevTileKinds[i] !== 'water';
      const nowCleared = tile.kind === 'empty' || tile.kind === 'water';

      this.tilesGroup.remove(b.group);
      this.tileBundles[i] = null;

      if (animateChanges && wasOccupied && nowCleared) {
        // 140ms tactile demolish collapse animation
        this.fxGroup.add(b.group);
        this.demolishAnims.push({ group: b.group, age: 0, duration: 0.14 });
        this.spawnDustRing(this.sim.tileToWorldX(tile.x), this.sim.tileToWorldZ(tile.z), 0xc4b9a5);
      } else {
        this.disposeGroupResources(b.group);
      }
    }

    const palette = this.getActivePalette();
    const isLensMode = this.dataLens !== 'none';
    const emitters: Array<{ anchor: THREE.Vector3; age: number; life: number; driftX: number; driftZ: number }> = [];

    for (const tile of this.sim.tiles) {
      const oldKind = this.prevTileKinds[tile.index];
      const oldLevel = this.prevTileLevels[tile.index];
      this.prevTileKinds[tile.index] = tile.kind;
      this.prevTileLevels[tile.index] = tile.level;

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

      // 180ms spring scale-in pop + expanding dust ring on new build or upgrade
      if (animateChanges && (oldKind === 'empty' || oldKind === 'water' || oldKind !== tile.kind || tile.level > oldLevel)) {
        bundle.group.scale.set(1, 0.2, 1);
        this.placeAnims.push({ group: bundle.group, age: 0, duration: 0.18 });
        this.spawnDustRing(wx, wz, 0xeae4d7);
      }

      if (bundle.smokeAnchors.length > 0) {
        for (const localAnchor of bundle.smokeAnchors) {
          const worldAnchor = localAnchor.clone();
          worldAnchor.applyAxisAngle(new THREE.Vector3(0, 1, 0), bundle.group.rotation.y);
          worldAnchor.add(bundle.group.position);
          for (let p = 0; p < 3; p++) {
            emitters.push({
              anchor: worldAnchor,
              age: (p / 3) * 2.8,
              life: 2.8,
              driftX: 0.42 + ((tile.x * 7 + p * 3) % 5) * 0.05,
              driftZ: -0.22 + (((tile.z * 5 + p) % 5) - 2) * 0.04,
            });
          }
        }
      }
    }

    this.hasBooted = true;
    this.ambient.syncSmokeEmitters(emitters);
    this.ambient.rebuildPowerCorridor(palette);
    this.ambient.updateAtmosphere(palette, this.theme, this.dataLens);
    this.lastTerrainVersion = this.sim.terrainVersion;
    this.dataLensCtrl.applyTileColors(this.dataLens, palette, this.tileBundles, this.clockSec);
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
    // 1. Update live traffic signal bulbs, emissive turbine vents & alert beacons
    const pulse = 0.65 + 0.35 * Math.sin(this.clockSec * 5.2);
    const ventGlow = this.dataLens === 'none' ? 0.58 + 0.22 * Math.sin(this.clockSec * 3.1) : 0;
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
      if (b.emissiveVentMats.length > 0) {
        const intensity = tile.powered ? ventGlow * (tile.dispatchPct / 100) : 0;
        for (const vm of b.emissiveVentMats) vm.emissiveIntensity = intensity;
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

    // 2. Update InstancedMesh road vehicles, spinning turbines, pooled smoke & river barges
    this.ambient.update(dt, alpha, this.speed, this.dataLens, this.theme);

    // 3. Animate corner selection brackets & emit 3D-to-screen anchor projection
    let projX = 0;
    let projY = 0;
    let projActive = false;
    let projVisible = false;

    if (this.selection) {
      const bracketScale = 1.0 + 0.032 * Math.sin(this.clockSec * 5.2);
      this.selectionBracket.scale.setScalar(bracketScale);

      if (this.selection.type === 'vehicle') {
        const selId = this.selection.vehicleId;
        const v = this.sim.vehicles.find((item) => item.id === selId);
        if (v) {
          const vx = v.prevX + (v.x - v.prevX) * alpha;
          const vz = v.prevZ + (v.z - v.prevZ) * alpha;
          this.selectionBracket.visible = true;
          this.selectionBracket.position.set(vx, 0.05, vz);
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
          this.projVec.set(vx, 0.48, vz).project(this.camera);
          projActive = true;
        } else {
          this.selectionBracket.visible = false;
        }
      } else {
        const t = this.sim.tiles[this.selection.tileIndex];
        if (t && t.kind !== 'empty' && t.kind !== 'water') {
          const wx = this.sim.tileToWorldX(t.x);
          const wz = this.sim.tileToWorldZ(t.z);
          const wy =
            t.kind === 'commercial' && t.level === 3 ? 3.55 :
            t.kind === 'power_gas' ? 2.4 :
            t.kind === 'industrial' && t.level === 3 ? 2.35 :
            t.kind === 'commercial' && t.level === 2 ? 2.35 :
            t.kind === 'residential' && t.level === 3 ? 2.05 :
            t.kind === 'substation' ? 1.55 :
            t.kind === 'transit_hub' ? 1.6 :
            isBuildingKind(t.kind) ? 1.05 : 0.45;
          this.projVec.set(wx, wy, wz).project(this.camera);
          projActive = true;
        }
      }
    }

    if (projActive) {
      projVisible = this.projVec.z > -1 && this.projVec.z < 1 &&
        this.projVec.x >= -1.05 && this.projVec.x <= 1.05 &&
        this.projVec.y >= -1.05 && this.projVec.y <= 1.05;
      projX = (this.projVec.x * 0.5 + 0.5) * this.viewportW;
      projY = (-this.projVec.y * 0.5 + 0.5) * this.viewportH;
      this.callbacks.onProjectSelection?.({ screenX: projX, screenY: projY, visible: projVisible });
      this.lastProjSent = true;
    } else if (this.lastProjSent) {
      this.callbacks.onProjectSelection?.(null);
      this.lastProjSent = false;
    }

    // 4. Smooth terrain desaturation transition (160ms lens sweep)
    if (Math.abs(this.desatMix - this.targetDesat) > 0.001) {
      const step = dt * 6.5;
      if (this.desatMix < this.targetDesat) this.desatMix = Math.min(this.targetDesat, this.desatMix + step);
      else this.desatMix = Math.max(this.targetDesat, this.desatMix - step);
      this.applyAtmosphere();
      this.dataLensCtrl.applyTileColors(this.dataLens, this.getActivePalette(), this.tileBundles, this.clockSec);
    }

    // 5. Tactile build spring scale-in pop (180ms)
    for (let i = this.placeAnims.length - 1; i >= 0; i--) {
      const a = this.placeAnims[i];
      a.age += dt;
      const t = Math.min(1, a.age / a.duration);
      const sy = t < 0.7
        ? 0.2 + 0.84 * (1 - (1 - t / 0.7) * (1 - t / 0.7))
        : 1.04 - 0.04 * ((t - 0.7) / 0.3);
      a.group.scale.set(1, sy, 1);
      if (t >= 1) {
        a.group.scale.set(1, 1, 1);
        this.placeAnims.splice(i, 1);
      }
    }

    // 6. Tactile demolish collapse (140ms) + clean disposal
    for (let i = this.demolishAnims.length - 1; i >= 0; i--) {
      const a = this.demolishAnims[i];
      a.age += dt;
      const t = Math.min(1, a.age / a.duration);
      a.group.scale.set(1 + 0.08 * t, Math.max(0.08, 1 - 0.9 * t), 1 + 0.08 * t);
      a.group.position.y = -0.14 * t;
      if (t >= 1) {
        this.fxGroup.remove(a.group);
        this.disposeGroupResources(a.group);
        this.demolishAnims.splice(i, 1);
      }
    }

    // 7. Expanding dust rings
    for (let i = this.dustRings.length - 1; i >= 0; i--) {
      const r = this.dustRings[i];
      r.age += dt;
      const t = Math.min(1, r.age / r.duration);
      r.mesh.scale.setScalar(0.65 + 1.05 * t);
      r.mat.opacity = 0.56 * (1 - t);
      if (t >= 1) {
        this.fxGroup.remove(r.mesh);
        r.mat.dispose();
        this.dustRings.splice(i, 1);
      }
    }

    // 8. Animate river normal waves, daylight cycle & Data-Lens pulses/tracers
    this.dioramaEnv.animateWater(dt, this.clockSec);
    this.dataLensCtrl.animate(dt, this.clockSec, this.dataLens, this.getActivePalette(), this.tileBundles);
    this.daylight.apply(
      this.sim.metrics.clockMinutes,
      this.lockMidday,
      this.desatMix,
      this.theme,
      this.dataLens,
      this.sunLight,
      this.hemiLight,
      this.scene,
      this.tileBundles,
      (idx) => this.sim.tiles[idx]?.enabled ?? true,
    );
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
      if (!coord) this.placement.clear();
      return;
    }

    const summary = this.placement.updatePreview(
      this.tool,
      this.rotation,
      coord,
      this.dragStartTile,
      this.isDraggingBuild,
      this.getActivePalette(),
    );
    if (!summary) {
      this.prevDragTileKey = '';
      this.callbacks.onHoverInfo(null);
      return;
    }
    if (this.isDraggingBuild) {
      const k = `${coord.x},${coord.z}`;
      if (k !== this.prevDragTileKey) {
        this.prevDragTileKey = k;
        soundEngine.playDragTick();
      }
    } else {
      this.prevDragTileKey = '';
    }
    this.callbacks.onHoverInfo({
      ...summary,
      screenX: clientX,
      screenY: clientY,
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
    soundEngine.unlock();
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
      const tiles = this.sim.computeDragTiles(this.tool, this.dragStartTile.x, this.dragStartTile.z, endCoord.x, endCoord.z);
      let applied = false;
      for (const pt of tiles) {
        if (this.sim.applyTool(this.tool, pt.x, pt.z, this.rotation)) applied = true;
      }
      this.isDraggingBuild = false;
      this.dragStartTile = null;
      if (applied) {
        if (this.tool === 'bulldoze') soundEngine.playDemolish();
        else soundEngine.playPlaceThud();
        this.rebuildAllTiles();
        this.dataLensCtrl.rebuildOverlays(this.dataLens, true);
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
          soundEngine.playSelectClick();
          this.selection = { type: 'vehicle', vehicleId };
          this.updateSelectionGizmo();
          this.callbacks.onSelect(this.selection);
          return;
        }
        const coord = this.getTileAtPointer(e.clientX, e.clientY);
        if (coord) {
          const tile = this.sim.getTile(coord.x, coord.z);
          if (tile && tile.kind !== 'empty' && tile.kind !== 'water') {
            soundEngine.playSelectClick();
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
          if (this.tool === 'bulldoze') soundEngine.playDemolish();
          else soundEngine.playPlaceThud();
          this.rebuildAllTiles();
          this.dataLensCtrl.rebuildOverlays(this.dataLens, true);
          this.callbacks.onTelemetryTick();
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
    this.viewportW = w;
    this.viewportH = h;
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
      this.dataLensCtrl.rebuildOverlays(this.dataLens, true);
    }

    const alpha = clamp(this.accumulator / FIXED_DT, 0, 1);
    this.updateCameraInertia(frameDt);
    this.updateDynamicSignalsAndVehicles(alpha, frameDt);

    // Periodic lens color refresh (cheap, ~8 Hz)
    this.hudTimer += frameDt;
    if (this.hudTimer >= 0.12) {
      this.hudTimer = 0;
      if (this.dataLens !== 'none') {
        this.dataLensCtrl.applyTileColors(this.dataLens, this.getActivePalette(), this.tileBundles, this.clockSec);
        this.dataLensCtrl.rebuildOverlays(this.dataLens, false);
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
    this.dioramaEnv.dispose();
    this.ambient.dispose();
    this.placement.dispose();
    this.dataLensCtrl.dispose();
    this.dustRingGeo.dispose();
    this.disposeGroupResources(this.tilesGroup);
    this.disposeGroupResources(this.fxGroup);
    this.disposeGroupResources(this.selectionGroup);
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
