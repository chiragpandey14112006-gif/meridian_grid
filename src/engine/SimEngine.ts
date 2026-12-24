import {
  DX,
  DZ,
  TILE_ACCENT_HEX,
  TILE_BASE_MW_DEMAND,
  TILE_LABELS,
  TILE_TAX_PER_SEC,
  TILE_UPKEEP_PER_SEC,
  TOOL_SPECS,
  getUpgradeCost,
  isBuildingKind,
  isPowerSourceKind,
  isRoadKind,
  tileCoordLabel,
} from './catalog';
import { buildStarterCityBlueprint, isRiverTile } from './starterCity';
import {
  createInitialContractState,
  evaluateContracts,
  type ContractState,
  type ContractTierSpec,
} from '../sim/contracts';
import {
  CELL_SIZE,
  FIXED_DT,
  GRID_SIZE,
  HALF_WORLD,
  type AlertItem,
  type Direction,
  type InspectorSnapshot,
  type PathArc,
  type PlacementCheck,
  type PowerLink,
  type SelectionTarget,
  type SignalConfig,
  type SimMetrics,
  type Tile,
  type TileKind,
  type ToolId,
  type Vehicle,
  type VehicleType,
} from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

const VEHICLE_PALETTES: Record<VehicleType, number[]> = {
  sedan: [0xd9e1e8, 0x3b6e8c, 0xc95a38, 0x5c6f7e, 0xd8a136, 0x4f7f67],
  van: [0xe8ecf0, 0x697c8e, 0xb8c4ce],
  truck: [0xc88a2e, 0x8f99a3, 0x556270],
  bus: [0x2b7cb3, 0x3892c9],
};

function createEmptySignal(): SignalConfig {
  return {
    isIntersection: false,
    cycleDuration: 14,
    greenSplit: 0.5,
    adaptive: false,
    phaseTimer: 0,
    phase: 'ns_green',
    queueNS: 0,
    queueEW: 0,
    waitSecondsAvg: 0,
  };
}

export class SimEngine {
  readonly tiles: Tile[] = [];
  readonly vehicles: Vehicle[] = [];
  powerLinks: PowerLink[] = [];
  pathArcs: PathArc[] = [];

  tick = 0;
  funds = 48500;
  terrainVersion = 1; // increments whenever any tile kind/level/rotation mutates
  contractState: ContractState = createInitialContractState();
  lastCompletedContract: { spec: ContractTierSpec; reward: number; tick: number } | null = null;
  private isWarmingUp = false;
  private nextVehicleId = 1;
  private rng = mulberry32(20261223);
  private networkDirty = true;
  private networkTimer = 0;
  private spawnTimer = 0;
  private clockMinutes = 9 * 60 + 20; // 09:20 morning commute
  private day = 4;

  // Cached lists for fast spawning & BFS
  private roadIndices: number[] = [];
  private residentialRoadPairs: Array<{ tile: number; road: number }> = [];
  private commercialRoadPairs: Array<{ tile: number; road: number }> = [];
  private industrialRoadPairs: Array<{ tile: number; road: number }> = [];
  private hubRoadPairs: Array<{ tile: number; road: number }> = [];

  // Reused scratch buffer for congestion accumulation
  private congestionAccum = new Float32Array(GRID_SIZE * GRID_SIZE);
  private waitAccum = new Float32Array(GRID_SIZE * GRID_SIZE);
  private queueNSAccum = new Uint16Array(GRID_SIZE * GRID_SIZE);
  private queueEWAccum = new Uint16Array(GRID_SIZE * GRID_SIZE);

  // Latest computed metrics
  metrics: SimMetrics;

  constructor() {
    this.metrics = {
      tick: 0,
      day: this.day,
      clockMinutes: this.clockMinutes,
      funds: this.funds,
      incomePerSec: 0,
      upkeepPerSec: 0,
      netRatePerSec: 0,
      population: 0,
      jobs: 0,
      vehicleCount: 0,
      queuedCount: 0,
      powerSupplyMW: 0,
      powerDemandMW: 0,
      powerPct: 0,
      powerHeadroomPct: 100,
      flowPct: 100,
      avgCongestion: 0,
      avgHeat: 0,
      peakHeat: 0,
      stabilityPct: 90,
      demandR: 0.65,
      demandC: 0.55,
      demandI: 0.45,
      unpoweredBuildings: 0,
      congestedJunctions: 0,
      alertCount: 0,
      alerts: [],
    };
    this.resetWorld();
  }

  resetWorld(): void {
    this.tiles.length = 0;
    this.vehicles.length = 0;
    this.powerLinks = [];
    this.pathArcs = [];
    this.tick = 0;
    this.funds = 48500;
    this.nextVehicleId = 1;
    this.rng = mulberry32(20261223);
    this.clockMinutes = 9 * 60 + 20;
    this.day = 4;
    this.networkTimer = 0;
    this.spawnTimer = 0;
    this.contractState = createInitialContractState();
    this.lastCompletedContract = null;
    this.isWarmingUp = true;

    for (let z = 0; z < GRID_SIZE; z++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        const index = z * GRID_SIZE + x;
        const river = isRiverTile(x, z);
        const tile: Tile = {
          x,
          z,
          index,
          terrain: river ? 'water' : 'land',
          kind: river ? 'water' : 'empty',
          rotation: 0,
          level: 1,
          growthProgress: this.rng() * 0.65,
          variant: Math.floor(this.rng() * 3),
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
          landValue: 0.55,
          population: 0,
          jobs: 0,
          signal: createEmptySignal(),
          alert: null,
          alertSeverity: 0,
          builtAtTick: 0,
        };
        this.tiles.push(tile);
      }
    }

    const blueprint = buildStarterCityBlueprint();
    for (const item of blueprint) {
      const tile = this.getTile(item.x, item.z);
      if (!tile) continue;
      tile.kind = item.kind;
      tile.level = item.level ?? 1;
      tile.rotation = item.rotation ?? 0;
      tile.speedLimit = item.kind === 'avenue' ? 6.4 : 4.6;
      tile.signal.phaseTimer = ((item.x * 3 + item.z * 5) % 10) * 1.1;
      tile.signal.phase = ((item.x + item.z) % 2 === 0) ? 'ns_green' : 'ew_green';
    }

    this.networkDirty = true;
    this.rebuildNetworks();

    // Seed initial fleet along real routes so Frame 1 is immediately vibrant
    for (let i = 0; i < 68; i++) {
      const v = this.spawnVehicle();
      if (v && v.route.length > 2) {
        const jump = Math.min(v.route.length - 2, Math.floor(this.rng() * (v.route.length - 2)));
        v.routePos = jump;
        v.edgeT = this.rng() * 0.85;
        this.positionVehicleImmediate(v);
      }
    }

    // Warm up simulation 160 ticks (~5.3 sim seconds) to populate realistic traffic queues & flows
    for (let i = 0; i < 160; i++) {
      this.step();
    }
    this.isWarmingUp = false;
    this.contractState = createInitialContractState();
    this.rebuildNetworks();
    this.terrainVersion++;
  }

  getTile(x: number, z: number): Tile | null {
    if (x < 0 || x >= GRID_SIZE || z < 0 || z >= GRID_SIZE) return null;
    return this.tiles[z * GRID_SIZE + x];
  }

  tileToWorldX(x: number): number {
    return (x + 0.5) * CELL_SIZE - HALF_WORLD;
  }

  tileToWorldZ(z: number): number {
    return (z + 0.5) * CELL_SIZE - HALF_WORLD;
  }

  worldToTile(wx: number, wz: number): { x: number; z: number } | null {
    const x = Math.floor((wx + HALF_WORLD) / CELL_SIZE);
    const z = Math.floor((wz + HALF_WORLD) / CELL_SIZE);
    if (x < 0 || x >= GRID_SIZE || z < 0 || z >= GRID_SIZE) return null;
    return { x, z };
  }

  getNeighborMask(x: number, z: number): number {
    let mask = 0;
    for (let d = 0; d < 4; d++) {
      const n = this.getTile(x + DX[d], z + DZ[d]);
      if (n && isRoadKind(n.kind)) mask |= 1 << d;
    }
    return mask;
  }

  getNeighborCount(x: number, z: number): number {
    let count = 0;
    for (let d = 0; d < 4; d++) {
      const n = this.getTile(x + DX[d], z + DZ[d]);
      if (n && isRoadKind(n.kind)) count++;
    }
    return count;
  }

  checkPlacement(tool: ToolId, x: number, z: number): PlacementCheck {
    const tile = this.getTile(x, z);
    if (!tile) return { valid: false, reason: 'OUT OF CITY BOUNDS', cost: 0 };
    if (tool === 'select') return { valid: true, reason: '', cost: 0 };

    const spec = TOOL_SPECS[tool];

    if (tool === 'bulldoze') {
      if (tile.kind === 'empty' || tile.kind === 'water') {
        return { valid: false, reason: 'NOTHING TO CLEAR', cost: 0 };
      }
      if (this.funds < spec.cost) {
        return { valid: false, reason: `INSUFFICIENT FUNDS ($${spec.cost})`, cost: spec.cost };
      }
      return { valid: true, reason: '', cost: spec.cost };
    }

    if (tile.terrain === 'water' && !spec.allowWater) {
      return { valid: false, reason: 'CANNOT BUILD ON DEEP WATER', cost: spec.cost };
    }

    // Upgrading road -> avenue is valid and costs the difference
    if (tool === 'avenue' && tile.kind === 'road') {
      const upgradeCost = Math.max(120, TOOL_SPECS.avenue.cost - TOOL_SPECS.road.cost);
      if (this.funds < upgradeCost) {
        return { valid: false, reason: `INSUFFICIENT FUNDS ($${upgradeCost})`, cost: upgradeCost };
      }
      return { valid: true, reason: '', cost: upgradeCost };
    }

    if (tile.kind !== 'empty' && tile.kind !== 'water') {
      return { valid: false, reason: `TILE OCCUPIED (${TILE_LABELS[tile.kind].toUpperCase()})`, cost: spec.cost };
    }

    if (this.funds < spec.cost) {
      return { valid: false, reason: `INSUFFICIENT FUNDS ($${spec.cost})`, cost: spec.cost };
    }

    return { valid: true, reason: '', cost: spec.cost };
  }

  computeZoneRect(x0: number, z0: number, x1: number, z1: number): Array<{ x: number; z: number }> {
    const minX = Math.max(0, Math.min(x0, x1));
    const maxX = Math.min(GRID_SIZE - 1, Math.max(x0, x1));
    const minZ = Math.max(0, Math.min(z0, z1));
    const maxZ = Math.min(GRID_SIZE - 1, Math.max(z0, z1));
    const cells: Array<{ x: number; z: number }> = [];
    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        cells.push({ x, z });
        if (cells.length >= 64) return cells;
      }
    }
    return cells;
  }

  computeDragTiles(tool: ToolId, x0: number, z0: number, x1: number, z1: number): Array<{ x: number; z: number }> {
    if (tool === 'road' || tool === 'avenue') {
      return this.computeRoadPath(x0, z0, x1, z1);
    }
    if (TOOL_SPECS[tool].draggable) {
      return this.computeZoneRect(x0, z0, x1, z1);
    }
    return [{ x: x1, z: z1 }];
  }

  computeRoadPath(x0: number, z0: number, x1: number, z1: number): Array<{ x: number; z: number }> {
    const path: Array<{ x: number; z: number }> = [];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const sx = dx >= 0 ? 1 : -1;
    const sz = dz >= 0 ? 1 : -1;

    if (Math.abs(dx) >= Math.abs(dz)) {
      for (let x = x0; x !== x1 + sx; x += sx) path.push({ x, z: z0 });
      for (let z = z0 + sz; z !== z1 + sz; z += sz) path.push({ x: x1, z });
    } else {
      for (let z = z0; z !== z1 + sz; z += sz) path.push({ x: x0, z });
      for (let x = x0 + sx; x !== x1 + sx; x += sx) path.push({ x, z: z1 });
    }
    return path;
  }

  applyTool(tool: ToolId, x: number, z: number, rotation: Direction): boolean {
    const check = this.checkPlacement(tool, x, z);
    if (!check.valid) return false;
    const tile = this.getTile(x, z);
    if (!tile) return false;

    if (tool === 'select') return false;

    if (tool === 'bulldoze') {
      this.funds -= check.cost;
      tile.kind = tile.terrain === 'water' ? 'water' : 'empty';
      tile.level = 1;
      tile.growthProgress = 0;
      tile.congestion = 0;
      tile.enabled = true;
      tile.alert = null;
      tile.signal = createEmptySignal();
      this.networkDirty = true;
      this.terrainVersion++;
      this.pruneInvalidVehicles();
      return true;
    }

    this.funds -= check.cost;
    tile.kind = tool as TileKind;
    tile.rotation = rotation;
    tile.level = 1;
    tile.growthProgress = 0;
    tile.speedLimit = tool === 'avenue' ? 6.4 : 4.6;
    tile.dispatchPct = 100;
    tile.enabled = true;
    tile.builtAtTick = this.tick;
    tile.variant = (x * 7 + z * 13 + this.tick) % 3;
    if (isRoadKind(tile.kind)) {
      tile.signal = createEmptySignal();
      tile.signal.phaseTimer = ((x + z) % 4) * 2;
    }
    this.networkDirty = true;
    this.terrainVersion++;
    return true;
  }

  upgradeTile(tileIndex: number): boolean {
    const tile = this.tiles[tileIndex];
    if (!tile) return false;
    const cost = getUpgradeCost(tile.kind, tile.level);
    if (cost === null || this.funds < cost) return false;
    this.funds -= cost;
    tile.level = (tile.level + 1) as 1 | 2 | 3;
    tile.growthProgress = 0;
    tile.builtAtTick = this.tick;
    this.networkDirty = true;
    this.terrainVersion++;
    return true;
  }

  toggleRoadToAvenue(tileIndex: number): boolean {
    const tile = this.tiles[tileIndex];
    if (!tile || !isRoadKind(tile.kind)) return false;
    if (tile.kind === 'road') {
      const cost = 200;
      if (this.funds < cost) return false;
      this.funds -= cost;
      tile.kind = 'avenue';
      tile.speedLimit = Math.max(tile.speedLimit, 6.4);
    } else {
      tile.kind = 'road';
      tile.speedLimit = Math.min(tile.speedLimit, 4.8);
    }
    this.networkDirty = true;
    this.terrainVersion++;
    return true;
  }

  rotateTile(tileIndex: number): boolean {
    const tile = this.tiles[tileIndex];
    if (!tile || tile.kind === 'empty' || tile.kind === 'water' || isRoadKind(tile.kind)) {
      return false;
    }
    tile.rotation = ((tile.rotation + 1) % 4) as Direction;
    this.terrainVersion++;
    return true;
  }

  setSignalConfig(
    tileIndex: number,
    patch: Partial<Pick<SignalConfig, 'cycleDuration' | 'greenSplit' | 'adaptive'>>,
  ): void {
    const tile = this.tiles[tileIndex];
    if (!tile || !tile.signal.isIntersection) return;
    if (patch.cycleDuration !== undefined) {
      tile.signal.cycleDuration = clamp(patch.cycleDuration, 8, 28);
    }
    if (patch.greenSplit !== undefined) {
      tile.signal.greenSplit = clamp(patch.greenSplit, 0.25, 0.75);
    }
    if (patch.adaptive !== undefined) {
      tile.signal.adaptive = patch.adaptive;
    }
  }

  setTileDispatchPct(tileIndex: number, pct: number): void {
    const tile = this.tiles[tileIndex];
    if (!tile || !isPowerSourceKind(tile.kind)) return;
    tile.dispatchPct = clamp(pct, 20, 120);
    this.networkDirty = true;
  }

  toggleTilePower(tileIndex: number): boolean {
    const tile = this.tiles[tileIndex];
    if (!tile || tile.kind === 'empty' || tile.kind === 'water') return false;
    tile.enabled = !tile.enabled;
    this.networkDirty = true;
    this.rebuildNetworks();
    return true;
  }

  setTileSpeedLimit(tileIndex: number, speedLimit: number): void {
    const tile = this.tiles[tileIndex];
    if (!tile || !isRoadKind(tile.kind)) return;
    tile.speedLimit = clamp(speedLimit, 2.8, 8.5);
  }

  step(): void {
    this.tick++;
    // Clock advances gently (1 sim second = ~2 game minutes)
    this.clockMinutes += FIXED_DT * 2.0;
    if (this.clockMinutes >= 1440) {
      this.clockMinutes -= 1440;
      this.day++;
    }

    if (this.networkDirty || this.networkTimer <= 0) {
      this.rebuildNetworks();
      this.networkDirty = false;
      this.networkTimer = 0.75; // refresh power/heat/demand fields cleanly every 0.75 sim sec
    } else {
      this.networkTimer -= FIXED_DT;
    }

    this.updateSignals(FIXED_DT);
    this.updateVehicles(FIXED_DT);
    this.updateGrowthAndEconomy(FIXED_DT);
  }

  private pruneInvalidVehicles(): void {
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      const invalid = v.route.some((idx) => {
        const t = this.tiles[idx];
        return !t || !isRoadKind(t.kind);
      });
      if (invalid) {
        this.vehicles.splice(i, 1);
      }
    }
  }

  private findNearestRoad(x: number, z: number): number {
    for (let d = 0; d < 4; d++) {
      const n = this.getTile(x + DX[d], z + DZ[d]);
      if (n && isRoadKind(n.kind)) return n.index;
    }
    return -1;
  }

  private rebuildNetworks(): void {
    // 1. Update intersection status & cached road lists
    this.roadIndices = [];
    this.residentialRoadPairs = [];
    this.commercialRoadPairs = [];
    this.industrialRoadPairs = [];
    this.hubRoadPairs = [];

    const powerSources: Tile[] = [];
    const substations: Tile[] = [];
    const parks: Tile[] = [];
    const hubs: Tile[] = [];

    for (const tile of this.tiles) {
      tile.powered = false;
      tile.powerSupplyMW = 0;
      tile.powerDemandMW = tile.enabled
        ? TILE_BASE_MW_DEMAND[tile.kind] * (isBuildingKind(tile.kind) ? 1 + (tile.level - 1) * 0.72 : 1)
        : 0;
      tile.powerLoadRatio = 0;
      tile.hasSubstationCover = false;
      tile.hasHubCover = false;
      tile.hasParkCover = false;
      tile.population = 0;
      tile.jobs = 0;

      if (isRoadKind(tile.kind)) {
        this.roadIndices.push(tile.index);
        const mask = this.getNeighborMask(tile.x, tile.z);
        const degree = ((mask & 1) ? 1 : 0) + ((mask & 2) ? 1 : 0) + ((mask & 4) ? 1 : 0) + ((mask & 8) ? 1 : 0);
        const isCrossing = degree >= 3;
        tile.signal.isIntersection = isCrossing;
        if (!isCrossing) {
          tile.signal.queueNS = 0;
          tile.signal.queueEW = 0;
          tile.signal.waitSecondsAvg = 0;
        }
      } else {
        tile.signal.isIntersection = false;
      }

      if (tile.enabled) {
        if (isPowerSourceKind(tile.kind)) powerSources.push(tile);
        if (tile.kind === 'substation') substations.push(tile);
        if (tile.kind === 'park') parks.push(tile);
        if (tile.kind === 'transit_hub') hubs.push(tile);
      }

      if (tile.kind === 'residential') {
        const cap = tile.level === 1 ? 26 : tile.level === 2 ? 58 : 108;
        tile.population = tile.enabled ? cap : 0;
        const r = this.findNearestRoad(tile.x, tile.z);
        if (r >= 0) this.residentialRoadPairs.push({ tile: tile.index, road: r });
      } else if (tile.kind === 'commercial') {
        tile.jobs = tile.enabled ? (tile.level === 1 ? 22 : tile.level === 2 ? 50 : 94) : 0;
        const r = this.findNearestRoad(tile.x, tile.z);
        if (r >= 0) this.commercialRoadPairs.push({ tile: tile.index, road: r });
      } else if (tile.kind === 'industrial') {
        tile.jobs = tile.enabled ? (tile.level === 1 ? 28 : tile.level === 2 ? 62 : 112) : 0;
        const r = this.findNearestRoad(tile.x, tile.z);
        if (r >= 0) this.industrialRoadPairs.push({ tile: tile.index, road: r });
      } else if (tile.kind === 'transit_hub') {
        tile.jobs = tile.enabled ? 18 : 0;
        const r = this.findNearestRoad(tile.x, tile.z);
        if (r >= 0) this.hubRoadPairs.push({ tile: tile.index, road: r });
      }
    }

    // 2. Coverage radii for substations, parks, transit hubs
    for (const tile of this.tiles) {
      if (tile.kind === 'water' || tile.kind === 'empty') continue;
      for (const s of substations) {
        const dist = Math.hypot(tile.x - s.x, tile.z - s.z);
        if (dist <= 6.2) {
          tile.hasSubstationCover = true;
          break;
        }
      }
      for (const p of parks) {
        if (Math.hypot(tile.x - p.x, tile.z - p.z) <= 4.3) {
          tile.hasParkCover = true;
          break;
        }
      }
      for (const h of hubs) {
        if (Math.hypot(tile.x - h.x, tile.z - h.z) <= 6.5) {
          tile.hasHubCover = true;
          break;
        }
      }
    }

    // 3. Power Grid BFS propagation from power sources + substations
    let totalSupplyMW = 0;
    const queue: number[] = [];
    const visited = new Uint8Array(GRID_SIZE * GRID_SIZE);

    for (const src of powerSources) {
      const cap = src.kind === 'power_gas' ? 240 : 95;
      const daylightFactor = src.kind === 'power_solar'
        ? 0.78 + 0.22 * Math.sin(clamp((this.clockMinutes - 360) / 720, 0, 1) * Math.PI)
        : 1.0;
      const out = cap * (src.dispatchPct / 100) * daylightFactor;
      src.powerSupplyMW = out;
      src.powered = true;
      totalSupplyMW += out;
      visited[src.index] = 1;
      queue.push(src.index);
    }

    // Conductive jump links between sources and substations / roads within 2 tiles
    this.powerLinks = [];
    const allNodes: Tile[] = [...powerSources, ...substations];
    for (let i = 0; i < powerSources.length; i++) {
      for (let j = 0; j < substations.length; j++) {
        const a = powerSources[i];
        const b = substations[j];
        const dist = Math.hypot(a.x - b.x, a.z - b.z);
        if (dist <= 16) {
          this.powerLinks.push({
            fromX: this.tileToWorldX(a.x),
            fromZ: this.tileToWorldZ(a.z),
            toX: this.tileToWorldX(b.x),
            toZ: this.tileToWorldZ(b.z),
            kind: 'trunk',
            loadRatio: 0.5,
          });
          if (!visited[b.index]) {
            visited[b.index] = 1;
            queue.push(b.index);
          }
        }
      }
    }
    // Substation-to-substation backbone mesh
    for (let i = 0; i < substations.length; i++) {
      for (let j = i + 1; j < substations.length; j++) {
        const a = substations[i];
        const b = substations[j];
        if (Math.hypot(a.x - b.x, a.z - b.z) <= 13) {
          this.powerLinks.push({
            fromX: this.tileToWorldX(a.x),
            fromZ: this.tileToWorldZ(a.z),
            toX: this.tileToWorldX(b.x),
            toZ: this.tileToWorldZ(b.z),
            kind: 'trunk',
            loadRatio: 0.4,
          });
        }
      }
    }

    // BFS across contiguous built/road tiles (plus bridge-jumping across 2-tile river gaps along roads!)
    let head = 0;
    while (head < queue.length) {
      const curIdx = queue[head++];
      const cur = this.tiles[curIdx];
      if (cur.kind !== 'empty' && cur.kind !== 'water' && cur.enabled) {
        cur.powered = true;
      }
      for (let d = 0; d < 4; d++) {
        const n = this.getTile(cur.x + DX[d], cur.z + DZ[d]);
        if (!n || visited[n.index] || !n.enabled) continue;
        if (n.kind !== 'empty' && n.kind !== 'water') {
          visited[n.index] = 1;
          queue.push(n.index);
        }
      }
      // Substations also energize any building inside radius 6.2
      if (cur.kind === 'substation') {
        for (const t of this.tiles) {
          if (visited[t.index] || t.kind === 'empty' || t.kind === 'water' || !t.enabled) continue;
          if (Math.hypot(t.x - cur.x, t.z - cur.z) <= 6.2) {
            visited[t.index] = 1;
            queue.push(t.index);
            if (isBuildingKind(t.kind) && this.powerLinks.length < 48 && (t.index % 7 === 0)) {
              this.powerLinks.push({
                fromX: this.tileToWorldX(cur.x),
                fromZ: this.tileToWorldZ(cur.z),
                toX: this.tileToWorldX(t.x),
                toZ: this.tileToWorldZ(t.z),
                kind: 'feed',
                loadRatio: 0.4,
              });
            }
          }
        }
      }
    }

    let totalDemandMW = 0;
    let unpoweredBuildings = 0;
    for (const tile of this.tiles) {
      if (tile.kind !== 'empty' && tile.kind !== 'water') {
        totalDemandMW += tile.powerDemandMW;
        if (!tile.powered && (isBuildingKind(tile.kind) || tile.kind === 'transit_hub')) {
          unpoweredBuildings++;
        }
      }
    }

    const globalLoadRatio = totalSupplyMW > 0.1 ? totalDemandMW / totalSupplyMW : 1.6;
    for (const link of this.powerLinks) {
      link.loadRatio = clamp(globalLoadRatio, 0.1, 1.4);
    }
    for (const tile of this.tiles) {
      tile.powerLoadRatio = tile.powered ? clamp(globalLoadRatio * (tile.hasSubstationCover ? 0.9 : 1.08), 0.05, 1.5) : 1.5;
    }

    // 4. Thermal / Emissions Diffusion Field + Land Value / Stability
    let sumHeat = 0;
    let peakHeat = 0;
    let heatCount = 0;
    let totalPop = 0;
    let totalJobs = 0;
    let incomePerSec = 0;
    let upkeepPerSec = 0;
    let sumCongestion = 0;
    let roadCount = 0;
    let congestedJunctions = 0;

    for (const tile of this.tiles) {
      let targetHeat = 0.04;
      // Add contribution from nearby heat sources (gas turbines, industry, congested roads)
      const rMinX = Math.max(0, tile.x - 4);
      const rMaxX = Math.min(GRID_SIZE - 1, tile.x + 4);
      const rMinZ = Math.max(0, tile.z - 4);
      const rMaxZ = Math.min(GRID_SIZE - 1, tile.z + 4);
      for (let nz = rMinZ; nz <= rMaxZ; nz++) {
        for (let nx = rMinX; nx <= rMaxX; nx++) {
          const distSq = (nx - tile.x) * (nx - tile.x) + (nz - tile.z) * (nz - tile.z);
          if (distSq > 16) continue;
          const nb = this.tiles[nz * GRID_SIZE + nx];
          const falloff = 1 / (1 + distSq * 0.62);
          if (nb.kind === 'power_gas' && nb.enabled) targetHeat += 0.68 * (nb.dispatchPct / 100) * falloff;
          else if (nb.kind === 'industrial' && nb.enabled) targetHeat += (0.24 + 0.12 * nb.level) * falloff;
          else if (nb.kind === 'commercial') targetHeat += (0.05 + 0.03 * nb.level) * falloff;
          else if (isRoadKind(nb.kind)) targetHeat += (0.04 + 0.36 * nb.congestion) * falloff;
          else if (nb.kind === 'park') targetHeat -= 0.24 * falloff;
          else if (nb.kind === 'water') targetHeat -= 0.08 * falloff;
        }
      }
      tile.heat = clamp(tile.heat * 0.45 + clamp(targetHeat, 0, 1) * 0.55, 0, 1);

      // Land value / local stability
      const baseVal = 0.58 + (tile.hasParkCover ? 0.2 : 0) + (tile.hasHubCover ? 0.12 : 0) + (tile.hasSubstationCover ? 0.08 : 0);
      const penalties = (tile.powered ? 0 : 0.38) + tile.heat * 0.34 + tile.congestion * 0.26 + (globalLoadRatio > 1 ? 0.18 : 0);
      tile.landValue = clamp(baseVal - penalties, 0.05, 1.0);

      // Alerts per tile
      tile.alert = null;
      tile.alertSeverity = 0;
      if (isRoadKind(tile.kind) && tile.signal.isIntersection && tile.congestion > 0.68) {
        tile.alert = 'congestion';
        tile.alertSeverity = tile.congestion;
        congestedJunctions++;
      } else if (isBuildingKind(tile.kind) && tile.enabled && !tile.powered) {
        tile.alert = 'no_power';
        tile.alertSeverity = 0.92;
      } else if (isPowerSourceKind(tile.kind) && tile.enabled && globalLoadRatio > 0.96) {
        tile.alert = 'overload';
        tile.alertSeverity = clamp(globalLoadRatio - 0.5, 0.5, 1);
      } else if (tile.kind === 'residential' && tile.enabled && tile.heat > 0.62) {
        tile.alert = 'overheat';
        tile.alertSeverity = tile.heat;
      }

      if (tile.kind !== 'empty' && tile.kind !== 'water') {
        sumHeat += tile.heat;
        if (tile.heat > peakHeat) peakHeat = tile.heat;
        heatCount++;
        const levelMult = 1 + (tile.level - 1) * 0.78;
        const poweredFactor = tile.powered && globalLoadRatio <= 1.05 ? 1 : tile.powered ? 0.72 : 0.2;
        incomePerSec += tile.enabled ? TILE_TAX_PER_SEC[tile.kind] * levelMult * poweredFactor * (0.7 + tile.landValue * 0.5) : 0;
        upkeepPerSec += TILE_UPKEEP_PER_SEC[tile.kind] * (tile.enabled ? (tile.kind === 'power_gas' ? 0.6 + 0.4 * (tile.dispatchPct / 100) : 1) : 0.15);
      }
      totalPop += tile.population;
      totalJobs += tile.jobs;
      if (isRoadKind(tile.kind)) {
        sumCongestion += tile.congestion;
        roadCount++;
      }
    }

    // 5. Build representative animated PathArcs (OD corridors for Path lens)
    this.rebuildPathArcs();

    // 6. Compute aggregate alerts & metrics
    const alerts: AlertItem[] = [];
    for (const tile of this.tiles) {
      if (!tile.alert) continue;
      const coord = tileCoordLabel(tile.x, tile.z);
      const label =
        tile.alert === 'congestion'
          ? `Junction ${coord} congested`
          : tile.alert === 'no_power'
            ? `${TILE_LABELS[tile.kind]} ${coord} unpowered`
            : tile.alert === 'overload'
              ? `Grid overload at ${coord}`
              : `High heat at ${coord}`;
      alerts.push({
        tileIndex: tile.index,
        x: tile.x,
        z: tile.z,
        kind: tile.alert,
        severity: tile.alertSeverity,
        label,
      });
    }
    alerts.sort((a, b) => b.severity - a.severity);

    const avgCongestion = roadCount > 0 ? sumCongestion / roadCount : 0;
    const avgHeat = heatCount > 0 ? sumHeat / heatCount : 0;
    const queuedCount = this.vehicles.reduce((acc, v) => acc + (v.stoppedAtSignal || v.speed < 0.4 ? 1 : 0), 0);
    const powerPct = totalSupplyMW > 0.1 ? Math.round((totalDemandMW / totalSupplyMW) * 100) : 999;
    const powerHeadroomPct = Math.max(0, Math.round((1 - globalLoadRatio) * 100));
    const flowPct = Math.round(clamp((1 - avgCongestion * 0.92 - (queuedCount / Math.max(1, this.vehicles.length)) * 0.25) * 100, 12, 100));

    let valSum = 0;
    let valCount = 0;
    for (const t of this.tiles) {
      if (isBuildingKind(t.kind)) {
        valSum += t.landValue;
        valCount++;
      }
    }
    const avgValue = valCount > 0 ? valSum / valCount : 0.7;
    const stabilityPct = Math.round(clamp(avgValue * 100 + (flowPct - 70) * 0.2 - unpoweredBuildings * 3, 18, 99));

    const ratio = totalJobs > 0 ? totalPop / totalJobs : 1.0;
    const demandR = clamp(0.65 + (totalJobs - totalPop) / 2200, 0.15, 1);
    const demandC = clamp(0.58 + (ratio - 0.85) * 0.6, 0.15, 1);
    const demandI = clamp(0.46 + (ratio - 0.95) * 0.45, 0.15, 1);

    this.metrics = {
      tick: this.tick,
      day: this.day,
      clockMinutes: this.clockMinutes,
      funds: this.funds,
      incomePerSec,
      upkeepPerSec,
      netRatePerSec: incomePerSec - upkeepPerSec,
      population: totalPop,
      jobs: totalJobs,
      vehicleCount: this.vehicles.length,
      queuedCount,
      powerSupplyMW: totalSupplyMW,
      powerDemandMW: totalDemandMW,
      powerPct,
      powerHeadroomPct,
      flowPct,
      avgCongestion,
      avgHeat,
      peakHeat,
      stabilityPct,
      demandR,
      demandC,
      demandI,
      unpoweredBuildings,
      congestedJunctions,
      alertCount: alerts.length,
      alerts: alerts.slice(0, 8),
    };

    if (!this.isWarmingUp) {
      let solarCount = 0;
      for (const s of powerSources) if (s.kind === 'power_solar') solarCount++;
      const evalRes = evaluateContracts(this.contractState, {
        powerSupplyMW: totalSupplyMW,
        powerDemandMW: totalDemandMW,
        population: totalPop,
        flowPct,
        stabilityPct,
        substationCount: substations.length,
        solarCount,
        hubCount: hubs.length,
      });
      this.contractState = evalRes.nextState;
      if (evalRes.completedContract && evalRes.rewardAwarded > 0) {
        this.funds += evalRes.rewardAwarded;
        this.metrics.funds = this.funds;
        this.lastCompletedContract = {
          spec: evalRes.completedContract,
          reward: evalRes.rewardAwarded,
          tick: this.tick,
        };
      }
    }

    // Keep unused node list warning-free for future graph expansion
    void allNodes;
  }

  private rebuildPathArcs(): void {
    const arcs: PathArc[] = [];
    const seen = new Set<string>();
    let id = 1;
    // Pick up to 14 active representative OD pairs directly from live vehicles
    const step = Math.max(1, Math.floor(this.vehicles.length / 16));
    for (let i = 0; i < this.vehicles.length && arcs.length < 16; i += step) {
      const v = this.vehicles[i];
      const o = this.tiles[v.originIndex];
      const d = this.tiles[v.destIndex];
      if (!o || !d) continue;
      const key = `${Math.floor(o.x / 2)},${Math.floor(o.z / 2)}-${Math.floor(d.x / 2)},${Math.floor(d.z / 2)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      arcs.push({
        id: id++,
        fromX: this.tileToWorldX(o.x),
        fromZ: this.tileToWorldZ(o.z),
        toX: this.tileToWorldX(d.x),
        toZ: this.tileToWorldZ(d.z),
        volume: v.type === 'bus' ? 0.95 : v.type === 'truck' ? 0.72 : 0.55,
        kind: v.type === 'bus' ? 'transit' : v.type === 'truck' ? 'freight' : 'commute',
      });
    }
    this.pathArcs = arcs;
  }

  private updateSignals(dt: number): void {
    for (const idx of this.roadIndices) {
      const tile = this.tiles[idx];
      if (!tile.signal.isIntersection) continue;
      const sig = tile.signal;
      let split = sig.greenSplit;

      if (sig.adaptive) {
        const totalQ = sig.queueNS + sig.queueEW;
        if (totalQ > 0) {
          split = clamp(0.3 + (sig.queueNS / totalQ) * 0.4, 0.28, 0.72);
        }
      }

      const amber = 1.8;
      const nsGreen = Math.max(2.5, (sig.cycleDuration - amber * 2) * split);
      const ewGreen = Math.max(2.5, (sig.cycleDuration - amber * 2) * (1 - split));
      const t1 = nsGreen;
      const t2 = t1 + amber;
      const t3 = t2 + ewGreen;
      const total = t3 + amber;

      sig.phaseTimer = (sig.phaseTimer + dt) % total;
      if (sig.phaseTimer < t1) sig.phase = 'ns_green';
      else if (sig.phaseTimer < t2) sig.phase = 'ns_amber';
      else if (sig.phaseTimer < t3) sig.phase = 'ew_green';
      else sig.phase = 'ew_amber';
    }
  }

  private findPath(startIdx: number, goalIdx: number): number[] | null {
    if (startIdx === goalIdx) return [startIdx];
    const size = GRID_SIZE * GRID_SIZE;
    const gScore = new Float32Array(size);
    const fScore = new Float32Array(size);
    const cameFrom = new Int32Array(size);
    const inOpen = new Uint8Array(size);
    const closed = new Uint8Array(size);

    gScore.fill(1e9);
    fScore.fill(1e9);
    cameFrom.fill(-1);

    const goal = this.tiles[goalIdx];
    const start = this.tiles[startIdx];
    const open: number[] = [startIdx];
    inOpen[startIdx] = 1;
    gScore[startIdx] = 0;
    fScore[startIdx] = Math.abs(goal.x - start.x) + Math.abs(goal.z - start.z);

    let iter = 0;
    while (open.length > 0 && iter++ < 420) {
      let bestI = 0;
      let bestF = fScore[open[0]];
      for (let i = 1; i < open.length; i++) {
        const f = fScore[open[i]];
        if (f < bestF) {
          bestF = f;
          bestI = i;
        }
      }
      const current = open[bestI];
      open.splice(bestI, 1);
      inOpen[current] = 0;

      if (current === goalIdx) {
        const path: number[] = [];
        let c = current;
        while (c !== -1) {
          path.push(c);
          c = cameFrom[c];
        }
        path.reverse();
        return path;
      }

      closed[current] = 1;
      const curTile = this.tiles[current];
      for (let d = 0; d < 4; d++) {
        const nb = this.getTile(curTile.x + DX[d], curTile.z + DZ[d]);
        if (!nb || !isRoadKind(nb.kind) || closed[nb.index]) continue;
        // Favor Arterial Avenues and less congested corridors
        const baseCost = nb.kind === 'avenue' ? 0.72 : 1.05;
        const congestionCost = nb.congestion * (nb.kind === 'avenue' ? 0.85 : 1.75);
        const stepCost = baseCost + congestionCost;
        const tentative = gScore[current] + stepCost;
        if (tentative < gScore[nb.index]) {
          cameFrom[nb.index] = current;
          gScore[nb.index] = tentative;
          fScore[nb.index] = tentative + (Math.abs(goal.x - nb.x) + Math.abs(goal.z - nb.z)) * 0.72;
          if (!inOpen[nb.index]) {
            open.push(nb.index);
            inOpen[nb.index] = 1;
          }
        }
      }
    }
    return null;
  }

  private spawnVehicle(): Vehicle | null {
    if (this.residentialRoadPairs.length === 0 || (this.commercialRoadPairs.length === 0 && this.industrialRoadPairs.length === 0)) {
      return null;
    }

    const rRoll = this.rng();
    let type: VehicleType = 'sedan';
    let originList = this.residentialRoadPairs;
    let destList = this.commercialRoadPairs;

    if (rRoll < 0.08 && this.hubRoadPairs.length > 0 && this.residentialRoadPairs.length > 0) {
      type = 'bus';
      originList = this.hubRoadPairs;
      destList = this.commercialRoadPairs.length > 0 ? this.commercialRoadPairs : this.residentialRoadPairs;
    } else if (rRoll < 0.28 && this.industrialRoadPairs.length > 0 && this.commercialRoadPairs.length > 0) {
      type = 'truck';
      originList = this.industrialRoadPairs;
      destList = this.commercialRoadPairs;
    } else if (rRoll < 0.44 && this.industrialRoadPairs.length > 0) {
      type = 'van';
      originList = this.residentialRoadPairs;
      destList = this.industrialRoadPairs;
    } else if (rRoll < 0.62 && this.commercialRoadPairs.length > 0) {
      type = 'sedan';
      originList = this.commercialRoadPairs;
      destList = this.residentialRoadPairs;
    }

    if (destList.length === 0) return null;

    const origin = originList[Math.floor(this.rng() * originList.length)];
    const dest = destList[Math.floor(this.rng() * destList.length)];
    if (origin.road === dest.road) return null;

    const route = this.findPath(origin.road, dest.road);
    if (!route || route.length < 3) return null;

    const palette = VEHICLE_PALETTES[type];
    const colorHex = palette[Math.floor(this.rng() * palette.length)];
    const maxSpeed =
      type === 'sedan' ? 4.4 + this.rng() * 1.1 :
      type === 'van' ? 3.8 + this.rng() * 0.7 :
      type === 'bus' ? 3.3 + this.rng() * 0.4 :
      2.9 + this.rng() * 0.5;

    const lane: 0 | 1 = this.tiles[route[0]].kind === 'avenue' && this.rng() > 0.55 ? 1 : 0;

    const v: Vehicle = {
      id: this.nextVehicleId++,
      type,
      originIndex: origin.tile,
      destIndex: dest.tile,
      route,
      routePos: 0,
      edgeT: 0,
      lane,
      laneVisual: lane,
      prevX: 0,
      prevZ: 0,
      prevYaw: 0,
      x: 0,
      z: 0,
      yaw: 0,
      speed: maxSpeed * 0.65,
      maxSpeed,
      length: type === 'bus' ? 1.12 : type === 'truck' ? 1.02 : type === 'van' ? 0.78 : 0.66,
      waitTime: 0,
      totalTripTime: 0,
      colorHex,
      stoppedAtSignal: false,
      active: true,
    };

    this.positionVehicleImmediate(v);
    v.prevX = v.x;
    v.prevZ = v.z;
    v.prevYaw = v.yaw;
    this.vehicles.push(v);
    return v;
  }

  private getEdgePose(v: Vehicle, t: number): { x: number; z: number; yaw: number; dirX: number; dirZ: number } {
    const aIdx = v.route[v.routePos];
    const bIdx = v.route[Math.min(v.route.length - 1, v.routePos + 1)];
    const a = this.tiles[aIdx];
    const b = this.tiles[bIdx];
    const ax = this.tileToWorldX(a.x);
    const az = this.tileToWorldZ(a.z);
    const bx = this.tileToWorldX(b.x);
    const bz = this.tileToWorldZ(b.z);

    let dx = bx - ax;
    let dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;

    // Right-hand side normal vector: if heading +X (1,0), right is +Z (0,1); if heading -Z (0,-1), right is +X (1,0)
    const rx = -dz;
    const rz = dx;

    const isAvenue = a.kind === 'avenue' && b.kind === 'avenue';
    const laneOffset = isAvenue
      ? 0.24 + v.laneVisual * 0.28
      : 0.26;

    // Smooth curved transition toward next segment heading when approaching destination tile
    let x = ax + (bx - ax) * t + rx * laneOffset;
    let z = az + (bz - az) * t + rz * laneOffset;
    let yaw = Math.atan2(dx, dz);

    // Subtle quadratic curve rounding on turns
    if (v.routePos + 2 < v.route.length) {
      const c = this.tiles[v.route[v.routePos + 2]];
      const cx = this.tileToWorldX(c.x);
      const cz = this.tileToWorldZ(c.z);
      const ndx = (cx - bx) / (Math.hypot(cx - bx, cz - bz) || 1);
      const ndz = (cz - bz) / (Math.hypot(cx - bx, cz - bz) || 1);
      const isTurn = Math.abs(ndx - dx) > 0.1 || Math.abs(ndz - dz) > 0.1;
      if (isTurn && t > 0.55) {
        const u = (t - 0.55) / 0.45;
        const nrx = -ndz;
        const nrz = ndx;
        const targetX = bx + nrx * laneOffset;
        const targetZ = bz + nrz * laneOffset;
        x = x * (1 - u * 0.45) + targetX * (u * 0.45);
        z = z * (1 - u * 0.45) + targetZ * (u * 0.45);
        const turnYaw = Math.atan2(ndx, ndz);
        yaw = lerpAngle(yaw, turnYaw, u * 0.5);
      }
    }

    return { x, z, yaw, dirX: dx, dirZ: dz };
  }

  private positionVehicleImmediate(v: Vehicle): void {
    const pose = this.getEdgePose(v, v.edgeT);
    v.x = pose.x;
    v.z = pose.z;
    v.yaw = pose.yaw;
    v.prevX = pose.x;
    v.prevZ = pose.z;
    v.prevYaw = pose.yaw;
  }

  private updateVehicles(dt: number): void {
    // Target population-scaled vehicle count so starter city looks genuinely alive
    const targetCount = clamp(Math.round(this.metrics.population / 36) + 28, 34, 118);
    this.spawnTimer -= dt;
    if (this.vehicles.length < targetCount && this.spawnTimer <= 0) {
      this.spawnVehicle();
      this.spawnTimer = 0.22;
    }

    this.congestionAccum.fill(0);
    this.waitAccum.fill(0);
    this.queueNSAccum.fill(0);
    this.queueEWAccum.fill(0);

    // Spatial bucketing by current tile for O(N) IDM car-following & lane changing
    const byTile = new Map<number, Vehicle[]>();
    for (const v of this.vehicles) {
      const idx = v.route[v.routePos];
      let arr = byTile.get(idx);
      if (!arr) {
        arr = [];
        byTile.set(idx, arr);
      }
      arr.push(v);
    }

    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      v.prevX = v.x;
      v.prevZ = v.z;
      v.prevYaw = v.yaw;
      v.totalTripTime += dt;

      const curTileIdx = v.route[v.routePos];
      const nextTileIdx = v.route[Math.min(v.route.length - 1, v.routePos + 1)];
      const curTile = this.tiles[curTileIdx];
      const nextTile = this.tiles[nextTileIdx];

      const isNS = curTile.x === nextTile.x;
      let desiredSpeed = Math.min(v.maxSpeed, curTile.speedLimit * (v.type === 'truck' ? 0.72 : 0.92));
      let mustStop = false;

      // 1. Signalized intersection control (brake gracefully on red/amber approach)
      if (nextTile.signal.isIntersection && v.edgeT > 0.28 && v.edgeT < 0.72) {
        const phase = nextTile.signal.phase;
        const canGo = isNS ? phase === 'ns_green' : phase === 'ew_green';
        if (!canGo) {
          mustStop = true;
          if (v.edgeT >= 0.48) {
            desiredSpeed = 0;
          } else {
            desiredSpeed = Math.min(desiredSpeed, (0.52 - v.edgeT) * 5.2);
          }
          if (isNS) this.queueNSAccum[nextTileIdx]++;
          else this.queueEWAccum[nextTileIdx]++;
        }
      }

      // 2. Car-following + Lane-changing + Perpendicular Intersection Yield Check
      let blockedDist = 99;
      let blockerSpeed = desiredSpeed;
      let lane1Occupied = false;
      let lane0Occupied = false;
      let crossBlocked = false;

      const checkIndices = [curTileIdx, nextTileIdx];
      for (const tIdx of checkIndices) {
        const list = byTile.get(tIdx);
        if (!list) continue;
        for (const other of list) {
          if (other.id === v.id) continue;
          const oCur = this.tiles[other.route[other.routePos]];
          const oNext = this.tiles[other.route[Math.min(other.route.length - 1, other.routePos + 1)]];
          if (!oCur || !oNext) continue;

          const sameDir =
            Math.sign(oNext.x - oCur.x) === Math.sign(nextTile.x - curTile.x) &&
            Math.sign(oNext.z - oCur.z) === Math.sign(nextTile.z - curTile.z);

          if (!sameDir) {
            // If another vehicle is already crossing the intersection box perpendicular to us, yield cleanly!
            const dist2d = Math.hypot(other.x - v.x, other.z - v.z);
            const otherIsPerp = (Math.abs(oNext.x - oCur.x) > 0) !== (Math.abs(nextTile.x - curTile.x) > 0);
            if (otherIsPerp && dist2d < 1.55) {
              // Deterministic priority: vehicle further along edge or lower id keeps moving so zero deadlocks
              const otherAhead = other.edgeT > v.edgeT + 0.04 || (Math.abs(other.edgeT - v.edgeT) <= 0.04 && other.id < v.id);
              if (otherAhead && v.edgeT > 0.25 && v.edgeT < 0.85) {
                crossBlocked = true;
              }
            }
            continue;
          }

          const relDist = tIdx === curTileIdx
            ? (other.edgeT - v.edgeT) * CELL_SIZE
            : (1 - v.edgeT + other.edgeT) * CELL_SIZE;

          if (Math.abs(relDist) < 1.2) {
            if (other.lane === 0) lane0Occupied = true;
            if (other.lane === 1) lane1Occupied = true;
          }

          if (other.lane === v.lane && relDist > 0.05 && relDist < blockedDist) {
            blockedDist = relDist;
            blockerSpeed = other.speed;
          }
        }
      }

      if (crossBlocked) {
        desiredSpeed = 0;
        mustStop = true;
      }

      const safeGap = v.length + 0.6;
      if (blockedDist < safeGap * 2.2) {
        // Attempt lane change on avenues if blocked by slower vehicle ahead
        if (curTile.kind === 'avenue' && nextTile.kind === 'avenue' && blockerSpeed < desiredSpeed * 0.72) {
          if (v.lane === 0 && !lane1Occupied) v.lane = 1;
          else if (v.lane === 1 && !lane0Occupied) v.lane = 0;
        }
        if (blockedDist < safeGap) {
          desiredSpeed = 0;
          mustStop = true;
        } else {
          const factor = clamp((blockedDist - safeGap) / (safeGap * 1.2), 0, 1);
          desiredSpeed = Math.min(desiredSpeed, Math.max(blockerSpeed * 0.9, desiredSpeed * factor));
        }
      }

      // Smooth acceleration & braking
      const accel = desiredSpeed > v.speed ? 4.2 : 9.0;
      if (v.speed < desiredSpeed) v.speed = Math.min(desiredSpeed, v.speed + accel * dt);
      else v.speed = Math.max(desiredSpeed, v.speed - accel * dt);

      v.stoppedAtSignal = mustStop && v.speed < 0.35;
      if (v.speed < 0.45) {
        v.waitTime += dt;
        this.waitAccum[curTileIdx] += dt;
        this.congestionAccum[curTileIdx] += 0.36;
        if (nextTile.signal.isIntersection) {
          this.congestionAccum[nextTileIdx] += 0.42;
        }
      } else {
        this.congestionAccum[curTileIdx] += 0.08 * (1 - clamp(v.speed / Math.max(1, v.maxSpeed), 0, 1));
      }

      // Advance along route edge
      v.edgeT += (v.speed * dt) / CELL_SIZE;
      if (v.edgeT >= 1) {
        v.edgeT -= 1;
        v.routePos++;
        if (v.routePos >= v.route.length - 1) {
          // Completed trip — despawn cleanly
          this.vehicles.splice(i, 1);
          continue;
        }
        const nextRoad = this.tiles[v.route[v.routePos]];
        if (nextRoad.kind !== 'avenue') {
          v.lane = 0;
        }
      }

      v.laneVisual += (v.lane - v.laneVisual) * Math.min(1, dt * 6.5);
      const pose = this.getEdgePose(v, clamp(v.edgeT, 0, 1));
      v.x = pose.x;
      v.z = pose.z;
      v.yaw = lerpAngle(v.yaw, pose.yaw, Math.min(1, dt * 12));
    }

    // Smooth tile congestion & intersection queue metrics
    for (const idx of this.roadIndices) {
      const tile = this.tiles[idx];
      const raw = clamp(this.congestionAccum[idx] * (tile.kind === 'avenue' ? 0.65 : 1.05) * (tile.hasHubCover ? 0.78 : 1.0), 0, 1);
      tile.congestion += (raw - tile.congestion) * Math.min(1, dt * 1.45);
      if (tile.signal.isIntersection) {
        tile.signal.queueNS = this.queueNSAccum[idx];
        tile.signal.queueEW = this.queueEWAccum[idx];
        const avgWait = tile.signal.waitSecondsAvg * 0.96 + (tile.congestion * 11.5) * 0.04;
        tile.signal.waitSecondsAvg = avgWait;
      }
    }
  }

  private updateGrowthAndEconomy(dt: number): void {
    this.funds += this.metrics.netRatePerSec * dt;
    if (this.funds < 0) this.funds = 0;

    // Gentle emergent building growth (L1->L2->L3) when conditions are thriving
    if (this.tick % 90 === 0) {
      let grew = false;
      for (const tile of this.tiles) {
        if (!isBuildingKind(tile.kind) || tile.level >= 3) continue;
        const happy = tile.powered && tile.landValue > 0.56 && tile.congestion < 0.65;
        if (happy) {
          tile.growthProgress += 0.025 + tile.landValue * 0.02;
          if (tile.growthProgress >= 1) {
            tile.level = (tile.level + 1) as 1 | 2 | 3;
            tile.growthProgress = 0;
            tile.builtAtTick = this.tick;
            grew = true;
          }
        }
      }
      if (grew) {
        this.networkDirty = true;
        this.terrainVersion++;
      }
    }
  }

  getInspectorSnapshot(selection: SelectionTarget): InspectorSnapshot {
    if (!selection) return null;

    if (selection.type === 'tile') {
      const t = this.tiles[selection.tileIndex];
      if (!t) return null;
      const levelMult = 1 + (t.level - 1) * 0.78;
      const incomePerSec = t.kind !== 'empty' && t.kind !== 'water'
        ? TILE_TAX_PER_SEC[t.kind] * levelMult * (t.powered ? 1 : 0.2) * (0.7 + t.landValue * 0.5)
        : 0;
      const upkeepPerSec = TILE_UPKEEP_PER_SEC[t.kind];
      const upgradeCost = getUpgradeCost(t.kind, t.level);
      const subtitle = t.signal.isIntersection
        ? `Signalized Junction · ${tileCoordLabel(t.x, t.z)}`
        : `${tileCoordLabel(t.x, t.z)}${isBuildingKind(t.kind) ? ` · Level ${t.level}` : ''}`;

      const maxOccupancy = t.kind === 'residential'
        ? (t.level === 1 ? 26 : t.level === 2 ? 58 : 108)
        : t.jobs;

      return {
        kind: 'tile',
        tileIndex: t.index,
        x: t.x,
        z: t.z,
        tileKind: t.kind,
        terrain: t.terrain,
        title: TILE_LABELS[t.kind],
        subtitle,
        level: t.level,
        rotation: t.rotation,
        enabled: t.enabled,
        powered: t.powered,
        powerDemandMW: t.powerDemandMW,
        powerSupplyMW: t.powerSupplyMW,
        powerLoadRatio: t.powerLoadRatio,
        dispatchPct: t.dispatchPct,
        congestion: t.congestion,
        heat: t.heat,
        landValue: t.landValue,
        population: t.population,
        maxOccupancy,
        jobs: t.jobs,
        growthProgress: t.growthProgress,
        speedLimit: t.speedLimit,
        isIntersection: t.signal.isIntersection,
        signalPhase: t.signal.phase,
        cycleDuration: t.signal.cycleDuration,
        greenSplit: t.signal.greenSplit,
        adaptive: t.signal.adaptive,
        queueNS: t.signal.queueNS,
        queueEW: t.signal.queueEW,
        waitSecondsAvg: t.signal.waitSecondsAvg,
        hasParkCover: t.hasParkCover,
        hasHubCover: t.hasHubCover,
        hasSubstationCover: t.hasSubstationCover,
        alert: t.alert,
        upgradeCost,
        canUpgrade: upgradeCost !== null && this.funds >= upgradeCost,
        incomePerSec,
        upkeepPerSec,
        colorTag: TILE_ACCENT_HEX[t.kind],
      };
    }

    const v = this.vehicles.find((car) => car.id === selection.vehicleId);
    if (!v) return null;
    const o = this.tiles[v.originIndex];
    const d = this.tiles[v.destIndex];
    return {
      kind: 'vehicle',
      vehicleId: v.id,
      vehicleType: v.type,
      originCoord: o ? tileCoordLabel(o.x, o.z) : '—',
      destCoord: d ? tileCoordLabel(d.x, d.z) : '—',
      originLabel: o ? TILE_LABELS[o.kind] : 'Origin',
      destLabel: d ? TILE_LABELS[d.kind] : 'Destination',
      speedKmh: Math.round(v.speed * 11.5),
      maxSpeedKmh: Math.round(v.maxSpeed * 11.5),
      waitTime: v.waitTime,
      progressPct: Math.round(((v.routePos + v.edgeT) / Math.max(1, v.route.length - 1)) * 100),
      lane: v.lane + 1,
      stoppedAtSignal: v.stoppedAtSignal,
      routeTiles: v.route,
    };
  }
}
