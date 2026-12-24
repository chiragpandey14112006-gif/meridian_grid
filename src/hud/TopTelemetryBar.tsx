import type { SimMetrics } from '../engine/types';

interface TopTelemetryBarProps {
  metrics: SimMetrics;
  cashflowHistory: number[];
  popRatePerMin: number;
}

function stopProp(e: React.SyntheticEvent): void {
  e.stopPropagation();
}

function Sparkline({ data, positive }: { data: number[]; positive: boolean }) {
  const w = 48;
  const h = 18;
  const pts = data.length >= 2 ? data : [0, 0];
  let min = pts[0];
  let max = pts[0];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i] < min) min = pts[i];
    if (pts[i] > max) max = pts[i];
  }
  const span = Math.max(10, max - min);
  const coords = pts
    .map((val, i) => {
      const x = (i / (pts.length - 1)) * w;
      const y = h - 2 - ((val - min) / span) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const stroke = positive ? '#34D399' : '#F87171';

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="sparkline-svg" aria-hidden="true">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

export function TopTelemetryBar({ metrics, cashflowHistory, popRatePerMin }: TopTelemetryBarProps) {
  const powerColorClass =
    metrics.powerPct > 98 ? 'c-alert' : metrics.powerPct > 84 ? 'c-power' : 'c-ok';
  const flowColorClass =
    metrics.flowPct < 55 ? 'c-alert' : metrics.flowPct < 75 ? 'c-power' : 'c-flow';
  const stabColorClass =
    metrics.stabilityPct < 55 ? 'c-alert' : metrics.stabilityPct < 75 ? 'c-power' : 'c-ok';

  const flowLabel =
    metrics.flowPct >= 80 ? 'Logistics Optimal' :
    metrics.flowPct >= 62 ? 'Moderate Traffic' : 'Heavy Congestion';

  const stabLabel =
    metrics.stabilityPct >= 70 ? 'Nominal' :
    metrics.stabilityPct >= 50 ? 'Strained' : 'Unstable';

  const netRounded = Math.round(metrics.netRatePerSec);
  const popDeltaSign = popRatePerMin >= 0 ? '+' : '';

  return (
    <header
      className="hud-panel hud-top-left"
      aria-label="City Telemetry"
      onClick={stopProp}
      onPointerDown={stopProp}
    >
      <div className="hud-brand">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.2" fill="#FBBF24" />
          <rect x="9" y="1.5" width="5.5" height="5.5" rx="1.2" stroke="#94A3B8" strokeWidth="1.3" />
          <rect x="1.5" y="9" width="5.5" height="5.5" rx="1.2" stroke="#94A3B8" strokeWidth="1.3" />
          <rect x="9" y="9" width="5.5" height="5.5" rx="1.2" fill="#38BDF8" />
        </svg>
        <span>MERIDIAN</span>
      </div>

      <div
        className="tele-cell"
        title="Treasury & Net Cashflow: Tax revenue from zoned buildings minus power & road upkeep."
      >
        <div className="tele-top">
          <span className="tele-val mono">${Math.round(metrics.funds).toLocaleString('en-US')}</span>
          <span className={`tele-delta mono ${netRounded >= 0 ? 'c-ok' : 'c-alert'}`}>
            {netRounded >= 0 ? '+' : ''}${netRounded}/s
          </span>
        </div>
        <div className="tele-sub">
          <span>Treasury</span>
        </div>
      </div>

      <div className="tele-spark-wrap" title="24-sample live net cashflow trend">
        <Sparkline data={cashflowHistory} positive={netRounded >= 0} />
      </div>

      <div className="tele-divider" />

      <div
        className="tele-cell"
        title="Population: Grows when residential blocks have power, parks, and smooth road access."
      >
        <div className="tele-top">
          <span className="tele-val mono">{Math.round(metrics.population).toLocaleString('en-US')}</span>
          <span className={`tele-delta mono ${popRatePerMin >= 0 ? 'c-ok' : 'c-alert'}`}>
            {popDeltaSign}{Math.round(popRatePerMin)}/m
          </span>
        </div>
        <div className="tele-sub">Population</div>
      </div>

      <div className="tele-divider" />

      <div
        className="tele-cell"
        title="Power Load: Add Gas Turbines, Solar Arrays, or Substations before utilization exceeds 95%."
      >
        <div className="tele-top">
          <span className="tele-k">PWR</span>
          <span className={`tele-val mono ${powerColorClass}`}>{metrics.powerPct}%</span>
        </div>
        <div className="tele-sub mono">
          {Math.round(metrics.powerDemandMW)} / {Math.round(metrics.powerSupplyMW)} MW
        </div>
      </div>

      <div className="tele-divider" />

      <div
        className="tele-cell"
        title="Traffic Flow: Widen bottlenecks to Avenues, tune signal timing, or add Transit Hubs."
      >
        <div className="tele-top">
          <span className="tele-k">FLOW</span>
          <span className={`tele-val mono ${flowColorClass}`}>{metrics.flowPct}%</span>
        </div>
        <div className="tele-sub">{flowLabel}</div>
      </div>

      <div className="tele-divider" />

      <div
        className="tele-cell"
        title="City Stability: Driven by power coverage, low thermal pollution, parks, and road fluidity."
      >
        <div className="tele-top">
          <span className="tele-k">STABILITY</span>
          <span className={`tele-val mono ${stabColorClass}`}>{metrics.stabilityPct}%</span>
        </div>
        <div className="tele-sub">{stabLabel}</div>
      </div>
    </header>
  );
}
