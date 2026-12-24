import { ArrowUpRight, RotateCw, Trash2, X, Zap } from 'lucide-react';
import { isBuildingKind, isPowerSourceKind, isRoadKind } from '../engine/catalog';
import type { InspectorSnapshot } from '../engine/types';

interface InspectorPanelProps {
  snapshot: InspectorSnapshot;
  onClose: () => void;
  onUpgradeTile: (tileIndex: number) => void;
  onToggleAvenue: (tileIndex: number) => void;
  onRotateTile: (tileIndex: number) => void;
  onBulldozeTile: (tileIndex: number) => void;
  onSignalChange: (
    tileIndex: number,
    patch: { cycleDuration?: number; greenSplit?: number; adaptive?: boolean },
  ) => void;
  onDispatchChange: (tileIndex: number, pct: number) => void;
  onSpeedLimitChange: (tileIndex: number, speed: number) => void;
}

export function InspectorPanel({
  snapshot,
  onClose,
  onUpgradeTile,
  onToggleAvenue,
  onRotateTile,
  onBulldozeTile,
  onSignalChange,
  onDispatchChange,
  onSpeedLimitChange,
}: InspectorPanelProps) {
  if (!snapshot) return null;

  if (snapshot.kind === 'vehicle') {
    const label = snapshot.vehicleType.charAt(0).toUpperCase() + snapshot.vehicleType.slice(1);
    return (
      <aside
        className="hud-panel inspector-panel"
        aria-label="Entity Inspector"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="inspector-header">
          <div className="inspector-title-row">
            <span className="inspector-dot" style={{ background: '#f59e0b' }} />
            <div>
              <div className="inspector-title">{label} #{snapshot.vehicleId}</div>
              <div className="inspector-subtitle">
                {snapshot.originCoord} → {snapshot.destCoord} · Lane {snapshot.lane}
              </div>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} title="Close (Esc)">
            <X size={13} />
          </button>
        </div>

        <div className="inspector-status-row">
          <span className={`status-pill ${snapshot.stoppedAtSignal ? 'status-warn' : 'status-ok'}`}>
            {snapshot.stoppedAtSignal ? 'Queuing at Signal' : 'In Transit'}
          </span>
          <span className="mono tiny-muted">{snapshot.progressPct}% trip</span>
        </div>

        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${snapshot.progressPct}%`, background: '#f59e0b' }} />
        </div>

        <div className="inspector-grid">
          <div className="kv-cell">
            <span className="kv-label">Speed</span>
            <span className="kv-val mono">{snapshot.speedKmh} <small>km/h</small></span>
          </div>
          <div className="kv-cell">
            <span className="kv-label">Max Speed</span>
            <span className="kv-val mono">{snapshot.maxSpeedKmh} <small>km/h</small></span>
          </div>
          <div className="kv-cell">
            <span className="kv-label">Delay</span>
            <span className="kv-val mono">{snapshot.waitTime.toFixed(1)} <small>s</small></span>
          </div>
          <div className="kv-cell">
            <span className="kv-label">Waypoints</span>
            <span className="kv-val mono">{snapshot.routeTiles.length}</span>
          </div>
        </div>

        <div className="inspector-note">
          <div><span className="tiny-muted">Origin:</span> {snapshot.originLabel} ({snapshot.originCoord})</div>
          <div><span className="tiny-muted">Target:</span> {snapshot.destLabel} ({snapshot.destCoord})</div>
        </div>
      </aside>
    );
  }

  const s = snapshot;
  const isRoad = isRoadKind(s.tileKind);
  const isBld = isBuildingKind(s.tileKind);
  const isPwr = isPowerSourceKind(s.tileKind);

  const phaseDot = (axis: 'ns' | 'ew') => {
    const p = s.signalPhase;
    const isGreen = axis === 'ns' ? p === 'ns_green' : p === 'ew_green';
    const isAmber = axis === 'ns' ? p === 'ns_amber' : p === 'ew_amber';
    return isGreen ? '#22c55e' : isAmber ? '#f59e0b' : '#ef4444';
  };

  return (
    <aside
      className="hud-panel inspector-panel"
      aria-label="Entity Inspector"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="inspector-header">
        <div className="inspector-title-row">
          <span className="inspector-dot" style={{ background: s.colorTag }} />
          <div>
            <div className="inspector-title">{s.title}</div>
            <div className="inspector-subtitle">{s.subtitle}</div>
          </div>
        </div>
        <button className="icon-btn" onClick={onClose} title="Close (Esc)">
          <X size={13} />
        </button>
      </div>

      <div className="inspector-status-row">
        {s.alert ? (
          <span className="status-pill status-bad">
            {s.alert === 'congestion' ? 'Congested' : s.alert === 'no_power' ? 'No Power' : s.alert === 'overload' ? 'Overloaded' : 'High Heat'}
          </span>
        ) : (
          <span className={`status-pill ${s.powered ? 'status-ok' : 'status-bad'}`}>
            {s.powered ? 'Nominal' : 'Unpowered'}
          </span>
        )}
        <span className="mono tiny-muted">
          {s.incomePerSec - s.upkeepPerSec >= 0 ? '+' : ''}
          {(s.incomePerSec - s.upkeepPerSec).toFixed(1)}/s
        </span>
      </div>

      {/* Live I/O telemetry grid */}
      <div className="inspector-grid">
        {isPwr ? (
          <>
            <div className="kv-cell">
              <span className="kv-label">Output</span>
              <span className="kv-val mono">{s.powerSupplyMW.toFixed(1)} <small>MW</small></span>
            </div>
            <div className="kv-cell">
              <span className="kv-label">Dispatch</span>
              <span className="kv-val mono">{s.dispatchPct}%</span>
            </div>
          </>
        ) : (
          <div className="kv-cell">
            <span className="kv-label">Power Draw</span>
            <span className="kv-val mono">{s.powerDemandMW.toFixed(1)} <small>MW</small></span>
          </div>
        )}

        {s.tileKind === 'residential' && (
          <div className="kv-cell">
            <span className="kv-label">Residents</span>
            <span className="kv-val mono">{s.population}</span>
          </div>
        )}
        {(s.tileKind === 'commercial' || s.tileKind === 'industrial' || s.tileKind === 'transit_hub') && (
          <div className="kv-cell">
            <span className="kv-label">Jobs</span>
            <span className="kv-val mono">{s.jobs}</span>
          </div>
        )}
        {isRoad && (
          <div className="kv-cell">
            <span className="kv-label">Congestion</span>
            <span className="kv-val mono">{Math.round(s.congestion * 100)}%</span>
          </div>
        )}

        <div className="kv-cell">
          <span className="kv-label">Thermal Load</span>
          <span className="kv-val mono">{Math.round(s.heat * 100)}%</span>
        </div>
        <div className="kv-cell">
          <span className="kv-label">Stability</span>
          <span className="kv-val mono">{Math.round(s.landValue * 100)}%</span>
        </div>
      </div>

      {/* Intersection Signal Controller */}
      {s.isIntersection && (
        <div className="inspector-section">
          <div className="section-head">
            <span>SIGNAL CONTROLLER</span>
            <div className="signal-pills">
              <span className="sig-chip">
                <i style={{ background: phaseDot('ns') }} /> N-S {s.queueNS}
              </span>
              <span className="sig-chip">
                <i style={{ background: phaseDot('ew') }} /> E-W {s.queueEW}
              </span>
            </div>
          </div>

          <label className="slider-row">
            <div className="slider-label">
              <span>N-S Green Split</span>
              <span className="mono">{Math.round(s.greenSplit * 100)}%</span>
            </div>
            <input
              type="range"
              min={25}
              max={75}
              value={Math.round(s.greenSplit * 100)}
              onChange={(e) => onSignalChange(s.tileIndex, { greenSplit: Number(e.target.value) / 100 })}
            />
          </label>

          <label className="slider-row">
            <div className="slider-label">
              <span>Cycle Duration</span>
              <span className="mono">{Math.round(s.cycleDuration)}s</span>
            </div>
            <input
              type="range"
              min={8}
              max={28}
              value={Math.round(s.cycleDuration)}
              onChange={(e) => onSignalChange(s.tileIndex, { cycleDuration: Number(e.target.value) })}
            />
          </label>

          <button
            className={`toggle-row ${s.adaptive ? 'toggle-on' : ''}`}
            onClick={() => onSignalChange(s.tileIndex, { adaptive: !s.adaptive })}
          >
            <span>Adaptive Queue Timing</span>
            <span className="mono">{s.adaptive ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      )}

      {/* Road Speed & Avenue Toggle */}
      {isRoad && !s.isIntersection && (
        <div className="inspector-section">
          <label className="slider-row">
            <div className="slider-label">
              <span>Speed Limit</span>
              <span className="mono">{Math.round(s.speedLimit * 11)} km/h</span>
            </div>
            <input
              type="range"
              min={30}
              max={82}
              value={Math.round(s.speedLimit * 10)}
              onChange={(e) => onSpeedLimitChange(s.tileIndex, Number(e.target.value) / 10)}
            />
          </label>
        </div>
      )}

      {/* Power Plant Dispatch Control */}
      {isPwr && (
        <div className="inspector-section">
          <label className="slider-row">
            <div className="slider-label">
              <span><Zap size={11} style={{ verticalAlign: '-1px' }} /> Dispatch Target</span>
              <span className="mono">{s.dispatchPct}%</span>
            </div>
            <input
              type="range"
              min={20}
              max={120}
              step={5}
              value={s.dispatchPct}
              onChange={(e) => onDispatchChange(s.tileIndex, Number(e.target.value))}
            />
          </label>
        </div>
      )}

      {/* Building Level Growth Bar & Coverage Chips */}
      {isBld && (
        <div className="inspector-section">
          <div className="slider-label">
            <span>Level {s.level} Density</span>
            <span className="mono">{s.level >= 3 ? 'MAX' : `${Math.round(s.growthProgress * 100)}%`}</span>
          </div>
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{ width: `${s.level >= 3 ? 100 : Math.round(s.growthProgress * 100)}%`, background: s.colorTag }}
            />
          </div>
          <div className="chip-row">
            <span className={`mini-chip ${s.hasParkCover ? 'chip-on' : ''}`}>Park</span>
            <span className={`mini-chip ${s.hasHubCover ? 'chip-on' : ''}`}>Transit</span>
            <span className={`mini-chip ${s.hasSubstationCover ? 'chip-on' : ''}`}>Grid+</span>
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div className="inspector-actions">
        {isRoad && (
          <button className="action-btn action-primary" onClick={() => onToggleAvenue(s.tileIndex)}>
            <ArrowUpRight size={13} />
            {s.tileKind === 'road' ? 'Widen Avenue ($200)' : 'Revert Street'}
          </button>
        )}
        {isBld && s.upgradeCost !== null && (
          <button
            className="action-btn action-primary"
            disabled={!s.canUpgrade}
            onClick={() => onUpgradeTile(s.tileIndex)}
          >
            <ArrowUpRight size={13} />
            Upgrade L{s.level + 1} (${s.upgradeCost})
          </button>
        )}
        {!isRoad && (
          <button className="action-btn" onClick={() => onRotateTile(s.tileIndex)} title="Rotate">
            <RotateCw size={12} />
          </button>
        )}
        <button className="action-btn action-danger" onClick={() => onBulldozeTile(s.tileIndex)} title="Bulldoze ($25)">
          <Trash2 size={12} />
        </button>
      </div>
    </aside>
  );
}
