import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Power, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { isBuildingKind, isPowerSourceKind, isRoadKind } from '../engine/catalog';
import type { InspectorSnapshot } from '../engine/types';
import type { SelectionProjection } from '../render/WorldRenderer';

interface WorldCalloutCardProps {
  snapshot: InspectorSnapshot;
  registerProjector: (fn: ((proj: SelectionProjection | null) => void) | null) => void;
  onClose: () => void;
  onTogglePower: (tileIndex: number) => void;
  onUpgradeTile: (tileIndex: number) => void;
  onToggleAvenue: (tileIndex: number) => void;
  onBulldozeTile: (tileIndex: number) => void;
  onSignalChange: (
    tileIndex: number,
    patch: { cycleDuration?: number; greenSplit?: number; adaptive?: boolean },
  ) => void;
  onDispatchChange: (tileIndex: number, pct: number) => void;
}

function stopProp(e: React.SyntheticEvent): void {
  e.stopPropagation();
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function formatTemp(heat01: number): { label: string; toneClass: string } {
  const c = Math.round(22 + heat01 * 78);
  if (c <= 38) return { label: `${c}°C (COOL)`, toneClass: 'c-ok' };
  if (c <= 62) return { label: `${c}°C (STABLE)`, toneClass: 'c-ok' };
  if (c <= 82) return { label: `${c}°C (WARM)`, toneClass: 'c-power' };
  return { label: `${c}°C (OVERHEAT)`, toneClass: 'c-alert' };
}

export function WorldCalloutCard({
  snapshot,
  registerProjector,
  onClose,
  onTogglePower,
  onUpgradeTile,
  onToggleAvenue,
  onBulldozeTile,
  onSignalChange,
  onDispatchChange,
}: WorldCalloutCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const lineRef = useRef<SVGLineElement | null>(null);
  const dotRef = useRef<SVGCircleElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [showTuning, setShowTuning] = useState(false);

  // Reset inline tuning expansion when switching entity
  const entityKey = snapshot ? (snapshot.kind === 'tile' ? `t-${snapshot.tileIndex}` : `v-${snapshot.vehicleId}`) : 'none';
  useEffect(() => {
    setShowTuning(false);
  }, [entityKey]);

  // Register zero-lag 60 FPS projection callback
  useEffect(() => {
    if (!snapshot) {
      registerProjector(null);
      return;
    }

    const updateDom = (proj: SelectionProjection | null) => {
      const card = cardRef.current;
      const line = lineRef.current;
      const dot = dotRef.current;
      const svg = svgRef.current;
      if (!card || !line || !dot || !svg) return;

      if (!proj || !proj.visible) {
        card.style.opacity = '0';
        card.style.pointerEvents = 'none';
        svg.style.opacity = '0';
        return;
      }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const cardW = card.offsetWidth || 256;
      const cardH = card.offsetHeight || 176;

      // Prefer above and slightly right of the selected 3D object; flip near screen edges
      const preferLeft = proj.screenX + 26 + cardW > vw - 16;
      const rawX = preferLeft ? proj.screenX - 24 - cardW : proj.screenX + 24;
      const preferBelow = proj.screenY - cardH - 22 < 68;
      const rawY = preferBelow ? proj.screenY + 24 : proj.screenY - cardH - 22;

      const cardX = clamp(rawX, 14, vw - cardW - 14);
      const cardY = clamp(rawY, 68, vh - cardH - 94);

      card.style.opacity = '1';
      card.style.pointerEvents = 'auto';
      card.style.transform = `translate3d(${Math.round(cardX)}px, ${Math.round(cardY)}px, 0)`;

      // Draw crisp leader line from card's nearest horizontal/vertical edge to anchor dot
      const attachX = cardX + (proj.screenX < cardX ? 0 : proj.screenX > cardX + cardW ? cardW : cardW * 0.5);
      const attachY = proj.screenY < cardY ? cardY : cardY + cardH;

      svg.style.opacity = '1';
      line.setAttribute('x1', String(Math.round(attachX)));
      line.setAttribute('y1', String(Math.round(attachY)));
      line.setAttribute('x2', String(Math.round(proj.screenX)));
      line.setAttribute('y2', String(Math.round(proj.screenY)));
      dot.setAttribute('cx', String(Math.round(proj.screenX)));
      dot.setAttribute('cy', String(Math.round(proj.screenY)));
    };

    registerProjector(updateDom);
    return () => registerProjector(null);
  }, [snapshot, registerProjector, showTuning]);

  if (!snapshot) return null;

  if (snapshot.kind === 'vehicle') {
    const vTitle = `${snapshot.vehicleType.toUpperCase()} #${snapshot.vehicleId}`;
    return (
      <>
        <svg ref={svgRef} className="callout-leader-svg" aria-hidden="true">
          <line ref={lineRef} className="callout-leader-line" />
          <circle ref={dotRef} r="4" className="callout-anchor-dot" />
        </svg>
        <div
          ref={cardRef}
          className="hud-panel world-callout-card"
          role="dialog"
          aria-label="Vehicle Callout"
          onClick={stopProp}
          onPointerDown={stopProp}
        >
          <div className="callout-head">
            <div className="callout-title-group">
              <span className="callout-dot" style={{ background: '#FBBF24' }} />
              <div>
                <div className="callout-title">{vTitle}</div>
                <div className="callout-sub mono">{snapshot.originCoord} → {snapshot.destCoord} · LANE {snapshot.lane}</div>
              </div>
            </div>
            <button className="callout-close" onClick={onClose} title="Close (Esc)">
              <span className="mono">ESC</span>
              <X size={12} />
            </button>
          </div>

          <div className="callout-metrics">
            <div className="callout-row">
              <span>STATUS</span>
              <strong className={`mono ${snapshot.stoppedAtSignal ? 'c-power' : 'c-ok'}`}>
                {snapshot.stoppedAtSignal ? 'SIGNAL WAIT' : 'IN TRANSIT'}
              </strong>
            </div>
            <div className="callout-row">
              <span>SPEED</span>
              <strong className="mono">{snapshot.speedKmh} / {snapshot.maxSpeedKmh} KM/H</strong>
            </div>
            <div className="callout-row">
              <span>TRIP PROGRESS</span>
              <strong className="mono">{snapshot.progressPct}%</strong>
            </div>
            <div className="callout-row">
              <span>SIGNAL DELAY</span>
              <strong className="mono">{snapshot.waitTime.toFixed(1)} S</strong>
            </div>
          </div>
        </div>
      </>
    );
  }

  const s = snapshot;
  const isPwr = isPowerSourceKind(s.tileKind);
  const isRoad = isRoadKind(s.tileKind);
  const isBld = isBuildingKind(s.tileKind);
  const temp = formatTemp(s.heat);

  const displayTitle =
    s.tileKind === 'power_gas' ? 'THERMAL POWER PLANT' : s.title.toUpperCase();

  const phaseText =
    s.signalPhase === 'ns_green' ? 'N-S GREEN' :
    s.signalPhase === 'ew_green' ? 'E-W GREEN' : 'AMBER CLEAR';

  const efficiencyPct = s.enabled
    ? (isPwr ? Math.min(100, Math.round(s.dispatchPct * 0.88)) : Math.round(s.landValue * 100))
    : 0;

  return (
    <>
      <svg ref={svgRef} className="callout-leader-svg" aria-hidden="true">
        <line ref={lineRef} className="callout-leader-line" />
        <circle ref={dotRef} r="4.5" className="callout-anchor-dot" />
      </svg>

      <div
        ref={cardRef}
        className="hud-panel world-callout-card"
        role="dialog"
        aria-label={displayTitle}
        onClick={stopProp}
        onPointerDown={stopProp}
      >
        <div className="callout-head">
          <div className="callout-title-group">
            <span className="callout-dot" style={{ background: s.colorTag }} />
            <div>
              <div className="callout-title">{displayTitle}</div>
              <div className="callout-sub mono">{s.subtitle.toUpperCase()}</div>
            </div>
          </div>
          <button className="callout-close" onClick={onClose} title="Close (Esc)">
            <span className="mono">ESC</span>
            <X size={12} />
          </button>
        </div>

        <div className="callout-metrics">
          {isPwr && (
            <>
              <div className="callout-row">
                <span>OUTPUT</span>
                <strong className={`mono ${s.enabled ? 'c-power' : 'muted'}`}>
                  {Math.round(s.powerSupplyMW)} MW
                </strong>
              </div>
              <div className="callout-row">
                <span>TEMP</span>
                <strong className={`mono ${temp.toneClass}`}>{temp.label}</strong>
              </div>
              <div className="callout-row">
                <span>EFFICIENCY</span>
                <strong className="mono">{efficiencyPct}%</strong>
              </div>
              <div className="callout-row">
                <span>POWERED</span>
                <strong className={`mono ${s.enabled ? 'c-ok' : 'c-alert'}`}>
                  {s.enabled ? 'ACTIVE' : 'OFFLINE'}
                </strong>
              </div>
            </>
          )}

          {s.tileKind === 'residential' && (
            <>
              <div className="callout-row">
                <span>OCCUPANCY</span>
                <strong className="mono">{s.population}/{s.maxOccupancy}</strong>
              </div>
              <div className="callout-row">
                <span>POWERED</span>
                <strong className={`mono ${s.enabled && s.powered ? 'c-ok' : 'c-alert'}`}>
                  {s.enabled && s.powered ? 'YES' : s.enabled ? 'NO GRID' : 'OFFLINE'}
                </strong>
              </div>
              <div className="callout-row">
                <span>TEMP</span>
                <strong className={`mono ${temp.toneClass}`}>{temp.label}</strong>
              </div>
              <div className="callout-row">
                <span>STABILITY</span>
                <strong className="mono">{Math.round(s.landValue * 100)}%</strong>
              </div>
            </>
          )}

          {(s.tileKind === 'commercial' || s.tileKind === 'industrial' || s.tileKind === 'transit_hub') && (
            <>
              <div className="callout-row">
                <span>JOBS / DRAW</span>
                <strong className="mono">{s.jobs} · {s.powerDemandMW.toFixed(1)} MW</strong>
              </div>
              <div className="callout-row">
                <span>POWERED</span>
                <strong className={`mono ${s.enabled && s.powered ? 'c-ok' : 'c-alert'}`}>
                  {s.enabled && s.powered ? 'YES' : s.enabled ? 'NO GRID' : 'OFFLINE'}
                </strong>
              </div>
              <div className="callout-row">
                <span>TEMP</span>
                <strong className={`mono ${temp.toneClass}`}>{temp.label}</strong>
              </div>
              <div className="callout-row">
                <span>NET TAX</span>
                <strong className={`mono ${s.incomePerSec - s.upkeepPerSec >= 0 ? 'c-ok' : 'c-alert'}`}>
                  {s.incomePerSec - s.upkeepPerSec >= 0 ? '+' : ''}
                  ${(s.incomePerSec - s.upkeepPerSec).toFixed(1)}/s
                </strong>
              </div>
            </>
          )}

          {(s.tileKind === 'substation' || s.tileKind === 'park') && (
            <>
              <div className="callout-row">
                <span>COVERAGE</span>
                <strong className="mono">{s.tileKind === 'substation' ? '6-TILE GRID' : '4-TILE COOL'}</strong>
              </div>
              <div className="callout-row">
                <span>TEMP</span>
                <strong className={`mono ${temp.toneClass}`}>{temp.label}</strong>
              </div>
              <div className="callout-row">
                <span>POWERED</span>
                <strong className={`mono ${s.enabled && s.powered ? 'c-ok' : 'c-alert'}`}>
                  {s.enabled && s.powered ? 'YES' : s.enabled ? 'STANDBY' : 'OFFLINE'}
                </strong>
              </div>
            </>
          )}

          {isRoad && (
            <>
              <div className="callout-row">
                <span>FLOW</span>
                <strong className={`mono ${s.congestion > 0.6 ? 'c-alert' : s.congestion > 0.35 ? 'c-power' : 'c-ok'}`}>
                  {Math.round((1 - s.congestion) * 100)}%
                </strong>
              </div>
              <div className="callout-row">
                <span>QUEUE</span>
                <strong className="mono">{s.queueNS + s.queueEW} VEH</strong>
              </div>
              <div className="callout-row">
                <span>SIGNAL</span>
                <strong className="mono">{s.isIntersection ? phaseText : 'FREE CORRIDOR'}</strong>
              </div>
            </>
          )}
        </div>

        {showTuning && (isPwr || s.isIntersection) && (
          <div className="callout-tune-box">
            {isPwr && (
              <label className="slider-row">
                <div className="slider-label">
                  <span>Dispatch Output</span>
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
            )}
            {s.isIntersection && (
              <>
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
                <button
                  className={`toggle-row ${s.adaptive ? 'toggle-on' : ''}`}
                  onClick={() => onSignalChange(s.tileIndex, { adaptive: !s.adaptive })}
                >
                  <span>Adaptive Signal Timing</span>
                  <span className="mono">{s.adaptive ? 'ON' : 'OFF'}</span>
                </button>
              </>
            )}
          </div>
        )}

        <div className="callout-actions">
          <button
            className={`callout-btn ${s.enabled ? 'btn-on' : ''}`}
            onClick={() => onTogglePower(s.tileIndex)}
            title="Toggle power supply to this tile"
          >
            <Power size={11} />
            <span>{s.enabled ? 'POWER ON' : 'POWER OFF'}</span>
          </button>

          {isBld && s.upgradeCost !== null && (
            <button
              className="callout-btn btn-accent"
              disabled={!s.canUpgrade}
              onClick={() => onUpgradeTile(s.tileIndex)}
              title={`Upgrade to Level ${s.level + 1} ($${s.upgradeCost})`}
            >
              <ArrowUpRight size={11} />
              <span>UPGRADE</span>
            </button>
          )}

          {isRoad && (
            <button
              className="callout-btn btn-accent"
              onClick={() => onToggleAvenue(s.tileIndex)}
              title="Convert between Street Road and Arterial Avenue"
            >
              <ArrowUpRight size={11} />
              <span>{s.tileKind === 'road' ? 'WIDEN' : 'STREET'}</span>
            </button>
          )}

          {(isPwr || s.isIntersection) && (
            <button
              className={`callout-btn ${showTuning ? 'btn-accent' : ''}`}
              onClick={() => setShowTuning((v) => !v)}
              title="Tune signal timing or dispatch output"
            >
              <SlidersHorizontal size={11} />
            </button>
          )}

          <button
            className="callout-btn btn-danger"
            onClick={() => onBulldozeTile(s.tileIndex)}
            title="Demolish tile ($25)"
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>
    </>
  );
}
