export interface ContractTelemetryInput {
  powerSupplyMW: number;
  powerDemandMW: number;
  population: number;
  flowPct: number;
  stabilityPct: number;
  substationCount: number;
  solarCount: number;
  hubCount: number;
}

export interface ContractTierSpec {
  id: string;
  tier: number;
  header: string;
  title: string;
  objective: string;
  reward: number;
  evaluate: (input: ContractTelemetryInput) => {
    progress: number;
    currentLabel: string;
    targetLabel: string;
    met: boolean;
  };
}

export interface ContractState {
  tierIndex: number;
  completedIds: string[];
  totalRewardsEarned: number;
  currentProgress: number;
  currentValueLabel: string;
  targetValueLabel: string;
  allCompleted: boolean;
}

export interface ContractEvaluationResult {
  nextState: ContractState;
  completedContract: ContractTierSpec | null;
  rewardAwarded: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export const CONTRACT_TIERS: ContractTierSpec[] = [
  {
    id: 'power-expansion',
    tier: 1,
    header: 'ACTIVE CONTRACT // POWER EXPANSION',
    title: 'Expand Grid Reserve',
    objective: 'Grow grid capacity to 740 MW (+75 MW reserve)',
    reward: 5000,
    evaluate: (input) => {
      const progress = clamp01((input.powerSupplyMW - 520) / (740 - 520));
      return {
        progress,
        currentLabel: `${Math.round(input.powerSupplyMW)} MW`,
        targetLabel: '740 MW',
        met: input.powerSupplyMW >= 740,
      };
    },
  },
  {
    id: 'civic-growth',
    tier: 2,
    header: 'ACTIVE CONTRACT // CIVIC GROWTH',
    title: 'District Population Boom',
    objective: 'Reach 6,000 Population with >= 72% Flow',
    reward: 7500,
    evaluate: (input) => {
      const popP = clamp01(input.population / 6000);
      const flowP = clamp01(input.flowPct / 72);
      const progress = clamp01(popP * 0.7 + flowP * 0.3);
      return {
        progress,
        currentLabel: `${Math.round(input.population).toLocaleString('en-US')} / ${input.flowPct}%`,
        targetLabel: '6,000 / 72%',
        met: input.population >= 6000 && input.flowPct >= 72,
      };
    },
  },
  {
    id: 'transit-corridor',
    tier: 3,
    header: 'ACTIVE CONTRACT // TRANSIT NETWORK',
    title: 'Commuter Fluidity Mandate',
    objective: 'Operate 2+ Transit Hubs with >= 78% Flow',
    reward: 10000,
    evaluate: (input) => {
      const hubP = clamp01(input.hubCount / 2);
      const flowP = clamp01(input.flowPct / 78);
      const progress = clamp01(hubP * 0.5 + flowP * 0.5);
      return {
        progress,
        currentLabel: `${input.hubCount} Hub · ${input.flowPct}%`,
        targetLabel: '2 Hubs · 78%',
        met: input.hubCount >= 2 && input.flowPct >= 78,
      };
    },
  },
  {
    id: 'clean-energy',
    tier: 4,
    header: 'ACTIVE CONTRACT // CLEAN ENERGY',
    title: 'Solar Microgrid Expansion',
    objective: 'Operate 4+ Solar Arrays & >= 820 MW Supply',
    reward: 14000,
    evaluate: (input) => {
      const solP = clamp01(input.solarCount / 4);
      const mwP = clamp01(input.powerSupplyMW / 820);
      const progress = clamp01(solP * 0.5 + mwP * 0.5);
      return {
        progress,
        currentLabel: `${input.solarCount} Solar · ${Math.round(input.powerSupplyMW)} MW`,
        targetLabel: '4 Solar · 820 MW',
        met: input.solarCount >= 4 && input.powerSupplyMW >= 820,
      };
    },
  },
  {
    id: 'metropolis-milestone',
    tier: 5,
    header: 'ACTIVE CONTRACT // METROPOLIS',
    title: 'Meridian City Charter',
    objective: 'Reach 8,500 Population with >= 76% Stability',
    reward: 25000,
    evaluate: (input) => {
      const popP = clamp01(input.population / 8500);
      const stbP = clamp01(input.stabilityPct / 76);
      const progress = clamp01(popP * 0.65 + stbP * 0.35);
      return {
        progress,
        currentLabel: `${Math.round(input.population).toLocaleString('en-US')} / ${input.stabilityPct}%`,
        targetLabel: '8,500 / 76%',
        met: input.population >= 8500 && input.stabilityPct >= 76,
      };
    },
  },
];

export function createInitialContractState(): ContractState {
  return {
    tierIndex: 0,
    completedIds: [],
    totalRewardsEarned: 0,
    currentProgress: 0,
    currentValueLabel: '0',
    targetValueLabel: CONTRACT_TIERS[0].objective,
    allCompleted: false,
  };
}

export function getActiveContractSpec(state: ContractState): ContractTierSpec | null {
  if (state.allCompleted || state.tierIndex >= CONTRACT_TIERS.length) {
    return null;
  }
  return CONTRACT_TIERS[state.tierIndex] ?? null;
}

export function evaluateContracts(
  state: ContractState,
  input: ContractTelemetryInput,
): ContractEvaluationResult {
  if (state.allCompleted || state.tierIndex >= CONTRACT_TIERS.length) {
    return {
      nextState: {
        ...state,
        currentProgress: 1,
        allCompleted: true,
      },
      completedContract: null,
      rewardAwarded: 0,
    };
  }

  const active = CONTRACT_TIERS[state.tierIndex];
  const res = active.evaluate(input);

  if (!res.met) {
    return {
      nextState: {
        ...state,
        currentProgress: res.progress,
        currentValueLabel: res.currentLabel,
        targetValueLabel: res.targetLabel,
        allCompleted: false,
      },
      completedContract: null,
      rewardAwarded: 0,
    };
  }

  const nextTier = state.tierIndex + 1;
  const completedIds = state.completedIds.includes(active.id)
    ? state.completedIds
    : [...state.completedIds, active.id];
  const allDone = nextTier >= CONTRACT_TIERS.length;

  let nextProgress = 1;
  let nextCurrLabel = res.currentLabel;
  let nextTargetLabel = res.targetLabel;
  if (!allDone) {
    const upcoming = CONTRACT_TIERS[nextTier];
    const nextEval = upcoming.evaluate(input);
    nextProgress = nextEval.progress;
    nextCurrLabel = nextEval.currentLabel;
    nextTargetLabel = nextEval.targetLabel;
  }

  return {
    nextState: {
      tierIndex: nextTier,
      completedIds,
      totalRewardsEarned: state.totalRewardsEarned + active.reward,
      currentProgress: nextProgress,
      currentValueLabel: nextCurrLabel,
      targetValueLabel: nextTargetLabel,
      allCompleted: allDone,
    },
    completedContract: active,
    rewardAwarded: active.reward,
  };
}
