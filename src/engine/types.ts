export const GRID_SIZE = 24;
export const CELL_SIZE = 2.0; // world units per grid tile
export const HALF_WORLD = (GRID_SIZE * CELL_SIZE) / 2;
export const FIXED_DT = 1 / 30; // 30 Hz deterministic simulation timestep

export type TileKind =
  | 'empty'
  | 'water'
  | 'road'
  | 'avenue'
  | 'residential'
  | 'commercial'
  | 'industrial'
  | 'park'
  | 'power_gas'
  | 'power_solar'
  | 'substation'
  | 'transit_hub';

export type TerrainKind = 'land' | 'water';

export type DataLens = 'none' | 'flow' | 'heat' | 'power' | 'path';
export type VisualTheme = 'daylight' | 'blueprint';
export type SimSpeed = 0 | 1 | 2 | 5;
export type DockTab = 'build' | 'infra';

export type ToolId =
  | 'select'
  | 'road'
  | 'avenue'
  | 'residential'
  | 'commercial'
  | 'industrial'
  | 'park'
  | 'power_gas'
  | 'power_solar'
  | 'substation'
  | 'transit_hub'
  | 'bulldoze';

export type Direction = 0 | 1 | 2 | 3; // 0:N (-z), 1:E (+x), 2:S (+z), 3:W (-x)

export interface SignalConfig {
  isIntersection: boolean;
  cycleDuration: number; // seconds, 8 - 28
  greenSplit: number; // 0.25 - 0.75 fraction for NS green
  adaptive: boolean;
  phaseTimer: number;
  phase: 'ns_green' | 'ns_amber' | 'ew_green' | 'ew_amber';
  queueNS: number;
  queueEW: number;
  waitSecondsAvg: number;
}

export interface Tile {
  x: number;
  z: number;
  index: number;
  terrain: TerrainKind;
  kind: TileKind;
  rotation: Direction;
  level: 1 | 2 | 3;
  growthProgress: number; // 0..1 toward next level
  variant: number; // deterministic silhouette variant 0..2
  speedLimit: number; // units/s for road/avenue
  dispatchPct: number; // 20..120 for power plants
  enabled: boolean; // player power switch toggle
  // Computed network & telemetry fields (updated each tick / network solve)
  powered: boolean;
  powerSupplyMW: number;
  powerDemandMW: number;
  powerLoadRatio: number; // 0..1.5
  hasSubstationCover: boolean;
  hasHubCover: boolean;
  hasParkCover: boolean;
  congestion: number; // 0..1 smoothed road congestion / local traffic stress
  heat: number; // 0..1 thermal / emissions load
  landValue: number; // 0..1 composite desirability / stability
  population: number;
  jobs: number;
  signal: SignalConfig;
  alert: TileAlertKind | null;
  alertSeverity: number; // 0..1
  builtAtTick: number;
}

export type TileAlertKind = 'congestion' | 'no_power' | 'overload' | 'overheat';

export type VehicleType = 'sedan' | 'van' | 'truck' | 'bus';

export interface RouteStep {
  tileIndex: number;
  x: number;
  z: number;
}

export interface Vehicle {
  id: number;
  type: VehicleType;
  originIndex: number;
  destIndex: number;
  route: number[]; // list of tile indices from origin road to dest road
  routePos: number; // current index in route (edge from route[routePos] -> route[routePos+1])
  edgeT: number; // 0..1 progress along current tile center transition
  lane: 0 | 1; // 0 = inner right-hand lane, 1 = outer lane (on avenues)
  laneVisual: number; // smoothly damped lane offset for lane changes
  prevX: number;
  prevZ: number;
  prevYaw: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  maxSpeed: number;
  length: number;
  waitTime: number;
  totalTripTime: number;
  colorHex: number;
  stoppedAtSignal: boolean;
  active: boolean;
}

export interface PathArc {
  id: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  volume: number; // 0..1
  kind: 'commute' | 'freight' | 'transit';
}

export interface PowerLink {
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  kind: 'trunk' | 'feed';
  loadRatio: number;
}

export interface AlertItem {
  tileIndex: number;
  x: number;
  z: number;
  kind: TileAlertKind;
  severity: number;
  label: string;
}

export type SelectionTarget =
  | { type: 'tile'; tileIndex: number }
  | { type: 'vehicle'; vehicleId: number }
  | null;

export interface InspectorTileSnapshot {
  kind: 'tile';
  tileIndex: number;
  x: number;
  z: number;
  tileKind: TileKind;
  terrain: TerrainKind;
  title: string;
  subtitle: string;
  level: 1 | 2 | 3;
  rotation: Direction;
  enabled: boolean;
  powered: boolean;
  powerDemandMW: number;
  powerSupplyMW: number;
  powerLoadRatio: number;
  dispatchPct: number;
  congestion: number;
  heat: number;
  landValue: number;
  population: number;
  maxOccupancy: number;
  jobs: number;
  growthProgress: number;
  speedLimit: number;
  isIntersection: boolean;
  signalPhase: SignalConfig['phase'];
  cycleDuration: number;
  greenSplit: number;
  adaptive: boolean;
  queueNS: number;
  queueEW: number;
  waitSecondsAvg: number;
  hasParkCover: boolean;
  hasHubCover: boolean;
  hasSubstationCover: boolean;
  alert: TileAlertKind | null;
  upgradeCost: number | null;
  canUpgrade: boolean;
  incomePerSec: number;
  upkeepPerSec: number;
  colorTag: string;
}

export interface InspectorVehicleSnapshot {
  kind: 'vehicle';
  vehicleId: number;
  vehicleType: VehicleType;
  originCoord: string;
  destCoord: string;
  originLabel: string;
  destLabel: string;
  speedKmh: number;
  maxSpeedKmh: number;
  waitTime: number;
  progressPct: number;
  lane: number;
  stoppedAtSignal: boolean;
  routeTiles: number[];
}

export type InspectorSnapshot = InspectorTileSnapshot | InspectorVehicleSnapshot | null;

export interface SimMetrics {
  tick: number;
  day: number;
  clockMinutes: number; // 0..1439
  funds: number;
  incomePerSec: number;
  upkeepPerSec: number;
  netRatePerSec: number;
  population: number;
  jobs: number;
  vehicleCount: number;
  queuedCount: number;
  powerSupplyMW: number;
  powerDemandMW: number;
  powerPct: number; // 0..100+ capacity utilization
  powerHeadroomPct: number;
  flowPct: number; // 0..100 traffic fluidity
  avgCongestion: number; // 0..1
  avgHeat: number; // 0..1
  peakHeat: number; // 0..1
  stabilityPct: number; // 0..100
  demandR: number; // 0..1
  demandC: number; // 0..1
  demandI: number; // 0..1
  unpoweredBuildings: number;
  congestedJunctions: number;
  alertCount: number;
  alerts: AlertItem[];
}

export interface PlacementCheck {
  valid: boolean;
  reason: string;
  cost: number;
}
