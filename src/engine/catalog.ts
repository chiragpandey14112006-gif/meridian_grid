import type { DockTab, TileKind, ToolId } from './types';

export interface ToolSpec {
  id: ToolId;
  tab: DockTab;
  label: string;
  shortLabel: string;
  hotkey: string;
  cost: number;
  upkeep: number;
  description: string;
  accentHex: string;
  rotatable: boolean;
  draggable: boolean;
  allowWater: boolean;
}

export const TOOL_SPECS: Record<ToolId, ToolSpec> = {
  select: {
    id: 'select',
    tab: 'build',
    label: 'Inspect',
    shortLabel: 'Inspect',
    hotkey: '0',
    cost: 0,
    upkeep: 0,
    description: 'Select structures, signals, or vehicles',
    accentHex: '#64748b',
    rotatable: false,
    draggable: false,
    allowWater: true,
  },
  road: {
    id: 'road',
    tab: 'build',
    label: 'Street Road',
    shortLabel: 'Road',
    hotkey: '4',
    cost: 120,
    upkeep: 1.2,
    description: '1-lane city street; auto-bridges rivers',
    accentHex: '#94a3b8',
    rotatable: false,
    draggable: true,
    allowWater: true,
  },
  residential: {
    id: 'residential',
    tab: 'build',
    label: 'Residential',
    shortLabel: 'Res',
    hotkey: '5',
    cost: 420,
    upkeep: 0.6,
    description: 'Housing blocks; grows to L3 with power & calm',
    accentHex: '#d97736',
    rotatable: true,
    draggable: true,
    allowWater: false,
  },
  commercial: {
    id: 'commercial',
    tab: 'build',
    label: 'Commercial',
    shortLabel: 'Com',
    hotkey: '6',
    cost: 560,
    upkeep: 1.0,
    description: 'Offices & retail; draws commuters and freight',
    accentHex: '#2f8fb0',
    rotatable: true,
    draggable: true,
    allowWater: false,
  },
  industrial: {
    id: 'industrial',
    tab: 'build',
    label: 'Industrial',
    shortLabel: 'Ind',
    hotkey: '7',
    cost: 640,
    upkeep: 1.5,
    description: 'Manufacturing & freight; raises thermal load',
    accentHex: '#c88a2e',
    rotatable: true,
    draggable: true,
    allowWater: false,
  },
  park: {
    id: 'park',
    tab: 'build',
    label: 'Civic Park',
    shortLabel: 'Park',
    hotkey: '8',
    cost: 340,
    upkeep: 2.2,
    description: 'Cools heat, boosts stability & land value',
    accentHex: '#4f9a65',
    rotatable: true,
    draggable: false,
    allowWater: false,
  },
  avenue: {
    id: 'avenue',
    tab: 'infra',
    label: 'Arterial Avenue',
    shortLabel: 'Avenue',
    hotkey: '4',
    cost: 320,
    upkeep: 3.0,
    description: '2-lane high-capacity road with lane changing',
    accentHex: '#60a5fa',
    rotatable: false,
    draggable: true,
    allowWater: true,
  },
  power_gas: {
    id: 'power_gas',
    tab: 'infra',
    label: 'Gas Turbine',
    shortLabel: 'Turbine',
    hotkey: '5',
    cost: 2400,
    upkeep: 22.0,
    description: '+240 MW dispatchable power; high thermal load',
    accentHex: '#e08b26',
    rotatable: true,
    draggable: false,
    allowWater: false,
  },
  power_solar: {
    id: 'power_solar',
    tab: 'infra',
    label: 'Solar Array',
    shortLabel: 'Solar',
    hotkey: '6',
    cost: 1650,
    upkeep: 6.5,
    description: '+95 MW clean zero-heat daylight generation',
    accentHex: '#38a3b8',
    rotatable: true,
    draggable: false,
    allowWater: false,
  },
  substation: {
    id: 'substation',
    tab: 'infra',
    label: 'Substation',
    shortLabel: 'Sub',
    hotkey: '7',
    cost: 1150,
    upkeep: 8.0,
    description: 'Extends grid stability in 6-tile radius',
    accentHex: '#eab308',
    rotatable: true,
    draggable: false,
    allowWater: false,
  },
  transit_hub: {
    id: 'transit_hub',
    tab: 'infra',
    label: 'Transit Hub',
    shortLabel: 'Hub',
    hotkey: '8',
    cost: 1950,
    upkeep: 14.0,
    description: 'Cuts local car congestion & boosts stability',
    accentHex: '#4f8fd4',
    rotatable: true,
    draggable: false,
    allowWater: false,
  },
  bulldoze: {
    id: 'bulldoze',
    tab: 'build',
    label: 'Bulldoze',
    shortLabel: 'Demo',
    hotkey: 'X',
    cost: 25,
    upkeep: 0,
    description: 'Remove structure or revert avenue to empty',
    accentHex: '#d9534f',
    rotatable: false,
    draggable: true,
    allowWater: true,
  },
};

export const BUILD_TAB_TOOLS: ToolId[] = [
  'road',
  'residential',
  'commercial',
  'industrial',
  'park',
];

export const INFRA_TAB_TOOLS: ToolId[] = [
  'avenue',
  'power_gas',
  'power_solar',
  'substation',
  'transit_hub',
];

export const TILE_LABELS: Record<TileKind, string> = {
  empty: 'Open Lot',
  water: 'River Channel',
  road: 'Street Road',
  avenue: 'Arterial Avenue',
  residential: 'Residential Block',
  commercial: 'Commercial Tower',
  industrial: 'Industrial Facility',
  park: 'Civic Park',
  power_gas: 'Gas Turbine Plant',
  power_solar: 'Solar Array',
  substation: 'Grid Substation',
  transit_hub: 'Transit Hub',
};

export const TILE_BASE_MW_DEMAND: Record<TileKind, number> = {
  empty: 0,
  water: 0,
  road: 0.35,
  avenue: 0.65,
  residential: 1.6,
  commercial: 3.1,
  industrial: 4.8,
  park: 0.3,
  power_gas: 0,
  power_solar: 0,
  substation: 0.8,
  transit_hub: 2.6,
};

export const TILE_UPKEEP_PER_SEC: Record<TileKind, number> = {
  empty: 0,
  water: 0,
  road: 0.45,
  avenue: 1.05,
  residential: 0.25,
  commercial: 0.45,
  industrial: 0.65,
  park: 0.85,
  power_gas: 8.5,
  power_solar: 2.6,
  substation: 2.8,
  transit_hub: 5.0,
};

export const TILE_TAX_PER_SEC: Record<TileKind, number> = {
  empty: 0,
  water: 0,
  road: 0,
  avenue: 0,
  residential: 3.8,
  commercial: 7.4,
  industrial: 9.0,
  park: 0,
  power_gas: 0,
  power_solar: 0,
  substation: 0,
  transit_hub: 2.5,
};

export const TILE_ACCENT_HEX: Record<TileKind, string> = {
  empty: '#8f989e',
  water: '#4f7c93',
  road: '#6e7681',
  avenue: '#4b80b6',
  residential: '#d97736',
  commercial: '#2f8fb0',
  industrial: '#c88a2e',
  park: '#4f9a65',
  power_gas: '#e08b26',
  power_solar: '#38a3b8',
  substation: '#eab308',
  transit_hub: '#4f8fd4',
};

export function isRoadKind(kind: TileKind): boolean {
  return kind === 'road' || kind === 'avenue';
}

export function isBuildingKind(kind: TileKind): boolean {
  return kind === 'residential' || kind === 'commercial' || kind === 'industrial';
}

export function isPowerSourceKind(kind: TileKind): boolean {
  return kind === 'power_gas' || kind === 'power_solar';
}

export function getUpgradeCost(kind: TileKind, level: 1 | 2 | 3): number | null {
  if (level >= 3) return null;
  if (kind === 'residential') return level === 1 ? 520 : 980;
  if (kind === 'commercial') return level === 1 ? 680 : 1280;
  if (kind === 'industrial') return level === 1 ? 760 : 1420;
  return null;
}

export const DX = [0, 1, 0, -1] as const;
export const DZ = [-1, 0, 1, 0] as const;

export function tileCoordLabel(x: number, z: number): string {
  return `${String.fromCharCode(65 + x)}${z + 1}`;
}

export function fmtCompact(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  return Math.round(n).toLocaleString('en-US');
}
