import { describe, expect, it } from 'vitest';
import { SimEngine } from '../../engine/SimEngine';
import {
  CONTRACT_TIERS,
  createInitialContractState,
  evaluateContracts,
  getActiveContractSpec,
  type ContractTelemetryInput,
} from '../contracts';

function makeInput(overrides: Partial<ContractTelemetryInput> = {}): ContractTelemetryInput {
  return {
    powerSupplyMW: 665,
    powerDemandMW: 460,
    population: 4100,
    flowPct: 80,
    stabilityPct: 72,
    substationCount: 3,
    solarCount: 2,
    hubCount: 1,
    ...overrides,
  };
}

describe('Progressive City Contracts', () => {
  it('computes partial Tier 1 progress accurately without early payout', () => {
    const initial = createInitialContractState();
    const spec = getActiveContractSpec(initial);
    expect(spec?.id).toBe('power-expansion');

    const res = evaluateContracts(initial, makeInput({ powerSupplyMW: 630 }));
    expect(res.completedContract).toBeNull();
    expect(res.rewardAwarded).toBe(0);
    expect(res.nextState.tierIndex).toBe(0);
    expect(res.nextState.currentProgress).toBeGreaterThan(0.4);
    expect(res.nextState.currentProgress).toBeLessThan(1);
  });

  it('awards exact reward and advances across all 5 contract tiers sequentially', () => {
    let state = createInitialContractState();

    // Tier 1: Power Expansion >= 740 MW
    let out = evaluateContracts(state, makeInput({ powerSupplyMW: 760 }));
    expect(out.completedContract?.id).toBe('power-expansion');
    expect(out.rewardAwarded).toBe(CONTRACT_TIERS[0].reward);
    expect(out.nextState.tierIndex).toBe(1);
    state = out.nextState;

    // Tier 2: Population >= 6000 & Flow >= 72%
    out = evaluateContracts(state, makeInput({ powerSupplyMW: 760, population: 6200, flowPct: 75 }));
    expect(out.completedContract?.id).toBe('civic-growth');
    expect(out.rewardAwarded).toBe(CONTRACT_TIERS[1].reward);
    expect(out.nextState.tierIndex).toBe(2);
    state = out.nextState;

    // Tier 3: Transit Hub >= 2 & Flow >= 78%
    out = evaluateContracts(state, makeInput({ powerSupplyMW: 760, population: 6200, flowPct: 81, hubCount: 2 }));
    expect(out.completedContract?.id).toBe('transit-corridor');
    expect(out.rewardAwarded).toBe(CONTRACT_TIERS[2].reward);
    expect(out.nextState.tierIndex).toBe(3);
    state = out.nextState;

    // Tier 4: Solar >= 4 & Supply >= 820 MW
    out = evaluateContracts(
      state,
      makeInput({ powerSupplyMW: 850, population: 6200, flowPct: 81, hubCount: 2, solarCount: 4 }),
    );
    expect(out.completedContract?.id).toBe('clean-energy');
    expect(out.rewardAwarded).toBe(CONTRACT_TIERS[3].reward);
    expect(out.nextState.tierIndex).toBe(4);
    state = out.nextState;

    // Tier 5: Population >= 8500 & Stability >= 76%
    out = evaluateContracts(
      state,
      makeInput({
        powerSupplyMW: 880,
        population: 8750,
        flowPct: 84,
        stabilityPct: 79,
        hubCount: 2,
        solarCount: 4,
      }),
    );
    expect(out.completedContract?.id).toBe('metropolis-milestone');
    expect(out.rewardAwarded).toBe(CONTRACT_TIERS[4].reward);
    expect(out.nextState.allCompleted).toBe(true);
    expect(getActiveContractSpec(out.nextState)).toBeNull();

    // Subsequent evaluations stay complete and award no duplicate payouts
    const totalExpected = CONTRACT_TIERS.reduce((acc, c) => acc + c.reward, 0);
    const repeat = evaluateContracts(out.nextState, makeInput({ population: 9999 }));
    expect(repeat.completedContract).toBeNull();
    expect(repeat.rewardAwarded).toBe(0);
    expect(repeat.nextState.totalRewardsEarned).toBe(totalExpected);
  });

  it('integrates live reward payouts in SimEngine and toggles building power cleanly', () => {
    const sim = new SimEngine();
    expect(sim.contractState.tierIndex).toBe(0);
    const emptyLand = sim.tiles.find((t) => t.terrain === 'land' && t.kind === 'empty');
    expect(emptyLand).toBeDefined();

    const fundsBeforePlace = sim.funds;
    expect(sim.applyTool('power_solar', emptyLand!.x, emptyLand!.z, 0)).toBe(true);
    const fundsAfterPlace = sim.funds;
    expect(fundsAfterPlace).toBeLessThan(fundsBeforePlace);

    sim.step();
    expect(sim.contractState.tierIndex).toBe(1);
    expect(sim.lastCompletedContract?.spec.id).toBe('power-expansion');
    expect(sim.funds).toBeGreaterThanOrEqual(fundsAfterPlace + CONTRACT_TIERS[0].reward - 50);

    // Toggling off the placed solar array cuts its power contribution to 0
    const supplyOn = sim.metrics.powerSupplyMW;
    expect(sim.toggleTilePower(emptyLand!.index)).toBe(true);
    expect(emptyLand!.enabled).toBe(false);
    expect(sim.metrics.powerSupplyMW).toBeLessThan(supplyOn);
    expect(sim.toggleTilePower(emptyLand!.index)).toBe(true);
    expect(sim.metrics.powerSupplyMW).toBeCloseTo(supplyOn, 2);
  });
});
