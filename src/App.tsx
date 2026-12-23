import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  BusFront,
  Compass,
  Factory,
  Flame,
  Hammer,
  Home,
  Layers,
  MousePointer2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Route,
  ShieldCheck,
  Sun,
  Trees,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { InspectorPanel } from './components/InspectorPanel';
import { Minimap } from './components/Minimap';
import { BUILD_TAB_TOOLS, INFRA_TAB_TOOLS, TOOL_SPECS, fmtCompact } from './engine/catalog';
import { SimEngine } from './engine/SimEngine';
import type {
  DataLens,
  Direction,
  DockTab,
  InspectorSnapshot,
  PlacementCheck,
  SelectionTarget,
  SimMetrics,
  SimSpeed,
  ToolId,
  VisualTheme,
} from './engine/types';
import { WorldRenderer } from './render/WorldRenderer';

const TOOL_ICONS: Record<ToolId, LucideIcon> = {
  select: MousePointer2,
  road: Route,
  avenue: Layers,
  residential: Home,
  commercial: Building2,
  industrial: Factory,
  park: Trees,
  power_gas: Flame,
  power_solar: Sun,
  substation: Zap,
  transit_hub: BusFront,
  bulldoze: Hammer,
};

const LENS_OPTIONS: Array<{ id: DataLens; label: string }> = [
  { id: 'none', label: 'Off' },
  { id: 'flow', label: 'Flow' },
  { id: 'heat', label: 'Heat' },
  { id: 'power', label: 'Power' },
  { id: 'path', label: 'Path' },
];

function formatClock(minutes: number): string {
  const m = Math.floor(minutes) % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function App() {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<SimEngine | null>(null);
  const rendererRef = useRef<WorldRenderer | null>(null);

  if (!simRef.current) {
    simRef.current = new SimEngine();
  }

  const [metrics, setMetrics] = useState<SimMetrics>(() => simRef.current!.metrics);
  const [speed, setSpeed] = useState<SimSpeed>(1);
  const [activeTab, setActiveTab] = useState<DockTab>('build');
  const [activeTool, setActiveTool] = useState<ToolId>('select');
  const [rotation, setRotation] = useState<Direction>(0);
  const [dataLens, setDataLens] = useState<DataLens>('none');
  const [theme, setTheme] = useState<VisualTheme>('daylight');
  const [selection, setSelection] = useState<SelectionTarget>(null);
  const [inspector, setInspector] = useState<InspectorSnapshot>(null);
  const [minimapTick, setMinimapTick] = useState(0);
  const [hoverInfo, setHoverInfo] = useState<{
    x: number;
    z: number;
    screenX: number;
    screenY: number;
    check: PlacementCheck;
    pathCount: number;
    totalCost: number;
  } | null>(null);

  const selectionRef = useRef<SelectionTarget>(null);
  selectionRef.current = selection;

  const refreshUI = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    setMetrics({ ...sim.metrics });
    setMinimapTick((n) => n + 1);
    const sel = selectionRef.current;
    if (sel) {
      const snap = sim.getInspectorSnapshot(sel);
      setInspector(snap);
      if (!snap) {
        setSelection(null);
        rendererRef.current?.setSelection(null);
      }
    }
  }, []);

  // Mount Three.js WorldRenderer once
  useEffect(() => {
    const el = viewportRef.current;
    const sim = simRef.current;
    if (!el || !sim) return;

    const renderer = new WorldRenderer(el, sim, {
      onSelect: (target) => {
        selectionRef.current = target;
        setSelection(target);
        setInspector(sim.getInspectorSnapshot(target));
      },
      onHoverInfo: (info) => setHoverInfo(info),
      onTelemetryTick: refreshUI,
    });
    rendererRef.current = renderer;

    return () => {
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [refreshUI]);

  // Sync React controls to renderer
  useEffect(() => {
    rendererRef.current?.setTool(activeTool);
    if (activeTool === 'select') setHoverInfo(null);
  }, [activeTool]);

  useEffect(() => {
    rendererRef.current?.setRotation(rotation);
  }, [rotation]);

  useEffect(() => {
    rendererRef.current?.setSpeed(speed);
  }, [speed]);

  useEffect(() => {
    rendererRef.current?.setDataLens(dataLens);
  }, [dataLens]);

  useEffect(() => {
    rendererRef.current?.setTheme(theme);
  }, [theme]);

  const cycleLens = useCallback(() => {
    setDataLens((prev) => {
      const idx = LENS_OPTIONS.findIndex((o) => o.id === prev);
      return LENS_OPTIONS[(idx + 1) % LENS_OPTIONS.length].id;
    });
  }, []);

  const jumpToAlert = useCallback(() => {
    const first = metrics.alerts[0];
    if (!first || !simRef.current) return;
    const target: SelectionTarget = { type: 'tile', tileIndex: first.tileIndex };
    setSelection(target);
    selectionRef.current = target;
    setInspector(simRef.current.getInspectorSnapshot(target));
    rendererRef.current?.setSelection(target);
    rendererRef.current?.focusTile(first.x, first.z);
    if (first.kind === 'congestion') setDataLens('flow');
    else if (first.kind === 'no_power' || first.kind === 'overload') setDataLens('power');
    else if (first.kind === 'overheat') setDataLens('heat');
  }, [metrics.alerts]);

  const getCam = useCallback(() => {
    return rendererRef.current?.getCameraInfo() ?? { targetX: 0, targetZ: 0, dist: 42 };
  }, []);

  // Global keyboard bindings: Space=Pause, 1/2/3=Speed, 0/Esc=Select+Close, 4-8=Tools, R=Rotate, X=Demo, V=Lens, F=Reset, T=Theme
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setSpeed((prev) => (prev === 0 ? 1 : 0));
      } else if (e.key === '1') {
        setSpeed(1);
      } else if (e.key === '2') {
        setSpeed(2);
      } else if (e.key === '3') {
        setSpeed(5);
      } else if (e.key === '0') {
        setActiveTool('select');
      } else if (e.key === 'Escape') {
        if (activeTool !== 'select') setActiveTool('select');
        else {
          setSelection(null);
          selectionRef.current = null;
          setInspector(null);
          rendererRef.current?.setSelection(null);
        }
      } else if (e.key === '4' || e.key === '5' || e.key === '6' || e.key === '7' || e.key === '8') {
        const idx = Number(e.key) - 4;
        const list = activeTab === 'build' ? BUILD_TAB_TOOLS : INFRA_TAB_TOOLS;
        if (list[idx]) setActiveTool(list[idx]);
      } else if (e.key === 'r' || e.key === 'R') {
        if (selectionRef.current?.type === 'tile' && activeTool === 'select') {
          simRef.current?.rotateTile(selectionRef.current.tileIndex);
          refreshUI();
        } else {
          setRotation((prev) => ((prev + 1) % 4) as Direction);
        }
      } else if (e.key === 'x' || e.key === 'X') {
        setActiveTool((prev) => (prev === 'bulldoze' ? 'select' : 'bulldoze'));
      } else if (e.key === 'v' || e.key === 'V') {
        cycleLens();
      } else if (e.key === 'f' || e.key === 'F') {
        rendererRef.current?.resetCamera();
      } else if (e.key === 't' || e.key === 'T') {
        setTheme((prev) => (prev === 'daylight' ? 'blueprint' : 'daylight'));
      } else if (e.key === 'Tab') {
        e.preventDefault();
        setActiveTab((prev) => (prev === 'build' ? 'infra' : 'build'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, activeTool, cycleLens, refreshUI]);

  const tabTools = activeTab === 'build' ? BUILD_TAB_TOOLS : INFRA_TAB_TOOLS;
  const powerClass = metrics.powerPct > 98 ? 'val-bad' : metrics.powerPct > 84 ? 'val-warn' : 'val-ok';
  const flowClass = metrics.flowPct < 55 ? 'val-bad' : metrics.flowPct < 75 ? 'val-warn' : 'val-ok';
  const stabClass = metrics.stabilityPct < 55 ? 'val-bad' : metrics.stabilityPct < 75 ? 'val-warn' : 'val-ok';

  const legendMeta = useMemo(() => {
    if (dataLens === 'flow') {
      return {
        title: 'Traffic Flow & Queues',
        ramp: 'linear-gradient(90deg, #2fb36d 0%, #e8a82e 50%, #dc4437 100%)',
        low: 'Free Flow',
        high: 'Gridlock',
        stats: [
          { label: 'Vehicles', val: String(metrics.vehicleCount) },
          { label: 'Queued', val: String(metrics.queuedCount) },
          { label: 'Fluidity', val: `${metrics.flowPct}%` },
        ],
        desc: 'Click any signalized junction to tune green splits or toggle Adaptive timing.',
      };
    }
    if (dataLens === 'heat') {
      return {
        title: 'Thermal & Emissions',
        ramp: 'linear-gradient(90deg, #4a7ea8 0%, #44b07e 34%, #eb9e2b 68%, #d93829 100%)',
        low: 'Ambient',
        high: 'Hotspot',
        stats: [
          { label: 'Avg Load', val: `${Math.round(metrics.avgHeat * 100)}%` },
          { label: 'Peak', val: `${Math.round(metrics.peakHeat * 100)}%` },
          { label: 'Alerts', val: String(metrics.alertCount) },
        ],
        desc: 'Industrial stacks and queued vehicles raise heat; parks & river cool nearby blocks.',
      };
    }
    if (dataLens === 'power') {
      return {
        title: 'Power Grid & Coverage',
        ramp: 'linear-gradient(90deg, #27b56b 0%, #e6ac2e 60%, #dc3b32 100%)',
        low: 'Headroom',
        high: 'Overload',
        stats: [
          { label: 'Supply', val: `${Math.round(metrics.powerSupplyMW)} MW` },
          { label: 'Demand', val: `${Math.round(metrics.powerDemandMW)} MW` },
          { label: 'Reserve', val: `${metrics.powerHeadroomPct}%` },
        ],
        desc: 'Rings show substation voltage coverage; amber arcs carry trunk generation across the river.',
      };
    }
    if (dataLens === 'path') {
      return {
        title: 'OD Paths & Stability',
        ramp: 'linear-gradient(90deg, #d64b3b 0%, #e5aa32 50%, #2fb36d 100%)',
        low: 'Stressed',
        high: 'Thriving',
        stats: [
          { label: 'R Demand', val: `${Math.round(metrics.demandR * 100)}%` },
          { label: 'C Demand', val: `${Math.round(metrics.demandC * 100)}%` },
          { label: 'Stability', val: `${metrics.stabilityPct}%` },
        ],
        desc: 'Arcs trace live commuter (green), freight (amber), and transit (blue) demand corridors.',
      };
    }
    return null;
  }, [dataLens, metrics]);

  return (
    <div className={`app-root theme-${theme}`}>
      {/* Full-viewport 100vw x 100vh live 3D simulation world */}
      <div
        ref={viewportRef}
        className={`world-canvas ${activeTool !== 'select' ? 'mode-build' : ''}`}
      />

      {/* Zone 1: Top-Left Macro Telemetry (height: 36px) */}
      <header className="hud-panel telemetry-bar" aria-label="City Telemetry">
        <div className="brand-mark">
          <span className="brand-dot" />
          Meridian
        </div>
        <div className="tele-item" title="City Treasury & Net Cashflow">
          <Wallet size={13} className="tele-icon" />
          <span className="tele-val mono">${fmtCompact(metrics.funds)}</span>
          <span className={`tele-sub mono ${metrics.netRatePerSec >= 0 ? 'val-ok' : 'val-bad'}`}>
            {metrics.netRatePerSec >= 0 ? '+' : ''}
            {Math.round(metrics.netRatePerSec)}/s
          </span>
        </div>
        <div className="tele-item" title="Population">
          <Users size={13} className="tele-icon" />
          <span className="tele-val mono">{fmtCompact(metrics.population)}</span>
        </div>
        <div className="tele-item" title="Power Grid Utilization">
          <Zap size={13} className="tele-icon" />
          <span className="tele-label">PWR</span>
          <span className={`tele-val mono ${powerClass}`}>{metrics.powerPct}%</span>
        </div>
        <div className="tele-item" title="Traffic Flow Efficiency">
          <Activity size={13} className="tele-icon" />
          <span className="tele-label">FLOW</span>
          <span className={`tele-val mono ${flowClass}`}>{metrics.flowPct}%</span>
        </div>
        <div className="tele-item" title="Overall City Stability & Value">
          <ShieldCheck size={13} className="tele-icon" />
          <span className="tele-label">STB</span>
          <span className={`tele-val mono ${stabClass}`}>{metrics.stabilityPct}%</span>
        </div>
      </header>

      {/* Zone 2: Top-Right Time & Sim Clock (width: 240px) */}
      <div className="clock-stack">
        <div className="hud-panel clock-bar" aria-label="Simulation Clock">
          <div className="speed-group">
            <button
              className={`speed-btn ${speed === 0 ? 'active' : ''}`}
              onClick={() => setSpeed((s) => (s === 0 ? 1 : 0))}
              title="Pause / Resume (Space)"
            >
              {speed === 0 ? <Play size={11} /> : <Pause size={11} />}
            </button>
            {([1, 2, 5] as const).map((mult, idx) => (
              <button
                key={mult}
                className={`speed-btn ${speed === mult ? 'active' : ''}`}
                onClick={() => setSpeed(mult)}
                title={`Set speed ${mult}x (key ${idx + 1})`}
              >
                {mult}x
              </button>
            ))}
          </div>
          <div className="clock-readout mono">
            D{String(metrics.day).padStart(2, '0')} · {formatClock(metrics.clockMinutes)}
          </div>
        </div>
        {metrics.alertCount > 0 && (
          <button
            className="alert-badge"
            onClick={jumpToAlert}
            title={metrics.alerts[0]?.label ?? 'Jump to alert'}
          >
            <AlertTriangle size={11} />
            <span className="mono">{metrics.alertCount}</span>
            <span>{metrics.alertCount === 1 ? 'Alert' : 'Alerts'}</span>
          </button>
        )}
      </div>

      {/* Left-Side Data-Lens Legend (only when a lens is active) */}
      {legendMeta && (
        <aside className="hud-panel lens-legend" aria-label="Data Lens Legend">
          <div className="legend-title-row">
            <span>{legendMeta.title}</span>
            <button className="icon-btn" onClick={() => setDataLens('none')} title="Close Lens (V)">
              <Layers size={12} />
            </button>
          </div>
          <div className="legend-ramp" style={{ background: legendMeta.ramp }} />
          <div className="legend-scale">
            <span>{legendMeta.low}</span>
            <span>{legendMeta.high}</span>
          </div>
          <div className="legend-stats">
            {legendMeta.stats.map((st) => (
              <div className="legend-stat" key={st.label}>
                <span>{st.label}</span>
                <strong className="mono">{st.val}</strong>
              </div>
            ))}
          </div>
          <div className="legend-desc">{legendMeta.desc}</div>
        </aside>
      )}

      {/* Zone 3: Center-Right Contextual Inspector (hidden until entity clicked) */}
      <InspectorPanel
        snapshot={inspector}
        onClose={() => {
          setSelection(null);
          selectionRef.current = null;
          setInspector(null);
          rendererRef.current?.setSelection(null);
        }}
        onUpgradeTile={(idx) => {
          simRef.current?.upgradeTile(idx);
          refreshUI();
        }}
        onToggleAvenue={(idx) => {
          simRef.current?.toggleRoadToAvenue(idx);
          refreshUI();
        }}
        onRotateTile={(idx) => {
          simRef.current?.rotateTile(idx);
          refreshUI();
        }}
        onBulldozeTile={(idx) => {
          const t = simRef.current?.tiles[idx];
          if (t && simRef.current?.applyTool('bulldoze', t.x, t.z, 0)) {
            setSelection(null);
            selectionRef.current = null;
            setInspector(null);
            rendererRef.current?.setSelection(null);
            refreshUI();
          }
        }}
        onSignalChange={(idx, patch) => {
          simRef.current?.setSignalConfig(idx, patch);
          refreshUI();
        }}
        onDispatchChange={(idx, pct) => {
          simRef.current?.setTileDispatchPct(idx, pct);
          refreshUI();
        }}
        onSpeedLimitChange={(idx, spd) => {
          simRef.current?.setTileSpeedLimit(idx, spd);
          refreshUI();
        }}
      />

      {/* Zone 4: Bottom-Center Action & Build Dock (height: 56px) */}
      <nav className="hud-panel build-dock" aria-label="Build Dock">
        <div className="dock-tabs">
          <button
            className={`dock-tab ${activeTab === 'build' ? 'active' : ''}`}
            onClick={() => setActiveTab('build')}
          >
            Build
          </button>
          <button
            className={`dock-tab ${activeTab === 'infra' ? 'active' : ''}`}
            onClick={() => setActiveTab('infra')}
          >
            Infra
          </button>
        </div>

        <button
          className={`dock-btn ${activeTool === 'select' ? 'active' : ''}`}
          onClick={() => setActiveTool('select')}
          title="Select & Inspect (0 / Esc)"
        >
          <span className="dock-hotkey">0</span>
          <MousePointer2 size={15} />
          <span className="dock-btn-label">Select</span>
        </button>

        <div className="dock-sep" />

        {tabTools.map((toolId, idx) => {
          const spec = TOOL_SPECS[toolId];
          const Icon = TOOL_ICONS[toolId];
          const active = activeTool === toolId;
          return (
            <button
              key={toolId}
              className={`dock-btn ${active ? 'active' : ''}`}
              onClick={() => setActiveTool(active ? 'select' : toolId)}
              title={`${spec.label} ($${spec.cost}) — ${spec.description}`}
            >
              <span className="dock-hotkey">{idx + 4}</span>
              <Icon size={15} />
              <span className="dock-btn-label">{spec.shortLabel}</span>
              <span className="dock-accent-bar" style={{ background: spec.accentHex }} />
            </button>
          );
        })}

        <div className="dock-sep" />

        <button
          className="dock-btn"
          onClick={() => setRotation((r) => ((r + 1) % 4) as Direction)}
          title="Rotate Structure Preview (R)"
        >
          <span className="dock-hotkey">R</span>
          <RotateCw size={14} />
          <span className="dock-btn-label mono">{rotation * 90}°</span>
        </button>

        <button
          className={`dock-btn danger ${activeTool === 'bulldoze' ? 'active' : ''}`}
          onClick={() => setActiveTool((t) => (t === 'bulldoze' ? 'select' : 'bulldoze'))}
          title="Bulldoze Structure ($25) — X"
        >
          <span className="dock-hotkey">X</span>
          <Hammer size={14} />
          <span className="dock-btn-label">Demo</span>
        </button>
      </nav>

      {/* Zone 5: Bottom-Right Data Lenses & Camera (width: 180px) */}
      <aside className="hud-panel lens-panel" aria-label="Data Lenses and Camera">
        <Minimap
          sim={simRef.current}
          lens={dataLens}
          theme={theme}
          version={minimapTick}
          getCam={getCam}
          onJump={(x, z) => rendererRef.current?.focusTile(x, z)}
        />
        <div className="lens-grid" title="Cycle data lenses (V)">
          {LENS_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              className={`lens-chip ${dataLens === opt.id ? 'active' : ''}`}
              onClick={() => setDataLens(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="cam-row">
          <button
            className="cam-btn"
            onClick={() => rendererRef.current?.resetCamera()}
            title="Reset Camera (F)"
          >
            <Compass size={11} /> Reset
          </button>
          <button
            className={`cam-btn ${theme === 'blueprint' ? 'active' : ''}`}
            onClick={() => setTheme((t) => (t === 'daylight' ? 'blueprint' : 'daylight'))}
            title="Toggle Daylight / Blueprint Theme (T)"
          >
            {theme === 'blueprint' ? 'Daylight' : 'Blueprint'}
          </button>
          <button
            className="cam-btn"
            style={{ flex: '0 0 34px' }}
            onClick={() => {
              simRef.current?.resetWorld();
              setSelection(null);
              selectionRef.current = null;
              setInspector(null);
              rendererRef.current?.setSelection(null);
              rendererRef.current?.resetCamera();
              refreshUI();
            }}
            title="Reset starter city"
            aria-label="Reset city"
          >
            <RotateCcw size={10} />
          </button>
        </div>
      </aside>

      {/* Ghost Placement Tooltip (one-line reason when blocked, cost when valid) */}
      {hoverInfo && activeTool !== 'select' && (
        <div
          className={`ghost-tooltip mono ${hoverInfo.check.valid ? 'ghost-valid' : 'ghost-invalid'}`}
          style={{
            left: Math.min(window.innerWidth - 240, hoverInfo.screenX + 16),
            top: Math.max(54, hoverInfo.screenY - 26),
          }}
        >
          {hoverInfo.check.valid
            ? `${TOOL_SPECS[activeTool].shortLabel}${hoverInfo.pathCount > 1 ? ` ×${hoverInfo.pathCount}` : ''} · $${hoverInfo.totalCost || hoverInfo.check.cost}`
            : hoverInfo.check.reason}
        </div>
      )}
    </div>
  );
}

export default App;
