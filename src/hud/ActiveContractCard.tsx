import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import { getActiveContractSpec, type ContractState } from '../sim/contracts';

interface ActiveContractCardProps {
  contractState: ContractState;
  completedToast: { title: string; reward: number } | null;
}

function stopProp(e: React.SyntheticEvent): void {
  e.stopPropagation();
}

export function ActiveContractCard({ contractState, completedToast }: ActiveContractCardProps) {
  const [collapsed, setCollapsed] = useState(false);
  const spec = getActiveContractSpec(contractState);
  const pct = Math.round(contractState.currentProgress * 100);
  const activeSegments = Math.round(contractState.currentProgress * 10);

  return (
    <div className="contract-wrap" onClick={stopProp} onPointerDown={stopProp}>
      <section className="hud-panel contract-card" aria-label="Active Contract">
        <div className="contract-top-row">
          <span className="contract-header">
            {spec ? spec.header : 'ALL CONTRACTS // COMPLETED'}
          </span>
          <button
            className="contract-collapse-btn"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Expand contract' : 'Minimize contract'}
            aria-label={collapsed ? 'Expand contract' : 'Minimize contract'}
          >
            {collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
          </button>
        </div>

        {!collapsed && (
          <>
            {spec ? (
              <>
                <div className="contract-objective">
                  <CheckCircle2 size={13} className="c-ok" aria-hidden="true" />
                  <span>{spec.objective}</span>
                </div>

                <div className="contract-bar-row">
                  <div className="contract-segments" aria-label={`Progress ${pct}%`}>
                    {Array.from({ length: 10 }, (_, idx) => (
                      <span
                        key={idx}
                        className={`contract-seg ${idx < activeSegments ? 'filled' : ''}`}
                      />
                    ))}
                  </div>
                  <span className="contract-pct mono">{pct}%</span>
                </div>

                <div className="contract-foot">
                  <span className="mono tiny-muted">
                    {contractState.currentValueLabel} / {contractState.targetValueLabel}
                  </span>
                  <span className="contract-reward mono">
                    +${spec.reward.toLocaleString('en-US')}
                  </span>
                </div>
              </>
            ) : (
              <div className="contract-foot">
                <span className="c-ok">All 5 Regional Tiers Cleared</span>
                <span className="contract-reward mono">
                  +${contractState.totalRewardsEarned.toLocaleString('en-US')}
                </span>
              </div>
            )}
          </>
        )}
      </section>

      {completedToast && (
        <div className="hud-panel contract-toast" role="status">
          <CheckCircle2 size={14} className="c-ok" />
          <span className="toast-label">CONTRACT COMPLETE</span>
          <span className="toast-reward mono">+${completedToast.reward.toLocaleString('en-US')}</span>
        </div>
      )}
    </div>
  );
}
