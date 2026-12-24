import { describe, expect, it } from 'vitest';
import { SimEngine } from '../SimEngine';
import { CELL_SIZE, GRID_SIZE, HALF_WORLD } from '../types';

describe('Meridian Grid SimEngine', () => {
  it('initializes starter city with live traffic, power, and zero NaN telemetry', () => {
    const sim = new SimEngine();

    expect(sim.tiles).toHaveLength(GRID_SIZE * GRID_SIZE);
    expect(sim.metrics.population).toBeGreaterThan(0);
    expect(sim.metrics.powerSupplyMW).toBeGreaterThan(sim.metrics.powerDemandMW);
    expect(sim.vehicles.length).toBeGreaterThan(0);

    for (const val of [
      sim.metrics.funds,
      sim.metrics.netRatePerSec,
      sim.metrics.powerPct,
      sim.metrics.flowPct,
      sim.metrics.stabilityPct,
      sim.metrics.avgHeat,
    ]) {
      expect(Number.isFinite(val)).toBe(true);
    }
  });

  it('steps 300 ticks deterministically with bounded vehicle positions and valid telemetry', () => {
    const simA = new SimEngine();
    const simB = new SimEngine();

    for (let i = 0; i < 300; i++) {
      simA.step();
      simB.step();
    }

    expect(simA.tick).toBe(simB.tick);
    expect(simA.metrics.population).toBe(simB.metrics.population);
    expect(simA.metrics.powerSupplyMW).toBeCloseTo(simB.metrics.powerSupplyMW, 6);
    expect(simA.metrics.flowPct).toBeGreaterThanOrEqual(0);
    expect(simA.metrics.flowPct).toBeLessThanOrEqual(100);
    expect(simA.metrics.stabilityPct).toBeGreaterThanOrEqual(0);
    expect(simA.metrics.stabilityPct).toBeLessThanOrEqual(100);

    for (const v of simA.vehicles) {
      expect(Number.isFinite(v.x)).toBe(true);
      expect(Number.isFinite(v.z)).toBe(true);
      expect(Math.abs(v.x)).toBeLessThanOrEqual(HALF_WORLD + CELL_SIZE);
      expect(Math.abs(v.z)).toBeLessThanOrEqual(HALF_WORLD + CELL_SIZE);
    }
  });

  it('enforces river bridge placement rules and road/building bulldoze accounting', () => {
    const sim = new SimEngine();
    const waterTile = sim.tiles.find((t) => t.terrain === 'water' && t.kind === 'water');
    expect(waterTile).toBeDefined();

    const blockedZone = sim.checkPlacement('residential', waterTile!.x, waterTile!.z);
    expect(blockedZone.valid).toBe(false);

    const bridgeCheck = sim.checkPlacement('road', waterTile!.x, waterTile!.z);
    expect(bridgeCheck.valid).toBe(true);

    const startFunds = sim.funds;
    const prevVersion = sim.terrainVersion;
    expect(sim.applyTool('road', waterTile!.x, waterTile!.z, 0)).toBe(true);
    expect(waterTile!.kind).toBe('road');
    expect(sim.funds).toBe(startFunds - bridgeCheck.cost);
    expect(sim.terrainVersion).toBe(prevVersion + 1);

    expect(sim.applyTool('bulldoze', waterTile!.x, waterTile!.z, 0)).toBe(true);
    expect(waterTile!.kind).toBe('water');
  });

  it('clamps traffic signal tuning and updates generator dispatch cleanly', () => {
    const sim = new SimEngine();
    const junction = sim.tiles.find((t) => t.signal.isIntersection);
    expect(junction).toBeDefined();

    sim.setSignalConfig(junction!.index, { cycleDuration: 99, greenSplit: 0.1, adaptive: true });
    expect(junction!.signal.cycleDuration).toBe(28);
    expect(junction!.signal.greenSplit).toBe(0.25);
    expect(junction!.signal.adaptive).toBe(true);

    const gasPlant = sim.tiles.find((t) => t.kind === 'power_gas');
    expect(gasPlant).toBeDefined();
    const baseSupply = sim.metrics.powerSupplyMW;
    sim.setTileDispatchPct(gasPlant!.index, 50);
    sim.step();
    expect(sim.metrics.powerSupplyMW).toBeLessThan(baseSupply);
  });

  it('computes L-shaped road paths and rectangular zone drags with crisp block reasons', () => {
    const sim = new SimEngine();

    const roadDrag = sim.computeDragTiles('road', 2, 2, 4, 3);
    expect(roadDrag).toHaveLength(4);

    const rectDrag = sim.computeDragTiles('residential', 1, 1, 2, 2);
    expect(rectDrag).toHaveLength(4);

    const waterTile = sim.tiles.find((t) => t.terrain === 'water' && t.kind === 'water');
    expect(sim.checkPlacement('residential', waterTile!.x, waterTile!.z).reason).toBe('CANNOT BUILD ON DEEP WATER');

    const resTile = sim.tiles.find((t) => t.kind === 'residential');
    expect(sim.checkPlacement('commercial', resTile!.x, resTile!.z).reason).toContain('TILE OCCUPIED');
  });
});
