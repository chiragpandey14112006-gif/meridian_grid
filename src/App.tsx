import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Layers } from 'lucide-react';
import { BUILD_TAB_TOOLS, INFRA_TAB_TOOLS, TOOL_SPECS } from './engine/catalog';
import { SimEngine } from './engine/SimEngine';
import type {
  DataLens,
  Direction,
  DockTab,
  InspectorSnapshot,
  SelectionTarget,
  SimMetrics,
  SimSpeed,
  ToolId,
  VisualTheme,
} from './engine/types';
import { ActiveContractCard } from './hud/ActiveContractCard';
import { BuildDock } from './hud/BuildDock';
import { MinimapAndLensDock } from './hud/MinimapAndLensDock';
import { SimClockBar } from './hud/SimClockBar';
import { ToolHintBar } from './hud/ToolHintBar';
import { TopTelemetryBar } from './hud/TopTelemetryBar';
import { WorldCalloutCard } from './hud/WorldCalloutCard';
import { WorldRenderer, type HoverUIInfo, type SelectionProjection } from './render/WorldRenderer';
import type { ContractState } from './sim/contracts';
import { soundEngine } from './audio/SoundEngine';

const LENS_OPTIONS: Array<{ id: DataLens; label: string }> = [
  { id: 'none', label: 'Off' },
  { id: 'power', label: 'Power' },
  { id: 'heat', label: 'Heat' },
  { id: 'flow', label: 'Flow' },
  { id: 'path', label: 'Path' },
];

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
  const [hoveredTool, setHoveredTool] = useState<ToolId | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [muted, setMuted] = useState(false);
  const [lockDaylight, setLockDaylight] = useState(false);
  const [contractState, setContractState] = useState<ContractState>(() => simRef.current!.contractState);
  const [completedToast, setCompletedToast] = useState<{ title: string; reward: number } | null>(null);
  const lastCompletedTickRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const calloutProjectorRef = useRef<((proj: SelectionProjection | null) => void) | null>(null);
  const [cashflowHistory, setCashflowHistory] = useState<number[]>(() =>
    new Array(24).fill(Math.round(simRef.current!.metrics.netRatePerSec)),
  );
  const [popRatePerMin, setPopRatePerMin] = useState(0);
  const lastPopSampleRef = useRef<{ tick: number; pop: number }>({
    tick: simRef.current!.metrics.tick,
    pop: simRef.current!.metrics.population,
  });
  const lastHistoryTickRef = useRef(simRef.current!.metrics.tick);
  const [hoverInfo, setHoverInfo] = useState<HoverUIInfo | null>(null);

  const selectionRef = useRef<SelectionTarget>(null);
  selectionRef.current = selection;

  const refreshUI = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    setMetrics({ ...sim.metrics });
    setContractState({ ...sim.contractState });
    setMinimapTick((n) => n + 1);

    if (sim.lastCompletedContract && sim.lastCompletedContract.tick !== lastCompletedTickRef.current) {
      lastCompletedTickRef.current = sim.lastCompletedContract.tick;
      soundEngine.playContractChime();
      setCompletedToast({
        title: sim.lastCompletedContract.spec.title,
        reward: sim.lastCompletedContract.reward,
      });
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setCompletedToast(null), 4200);
    }

    if (sim.tick > lastHistoryTickRef.current) {
      lastHistoryTickRef.current = sim.tick;
      setCashflowHistory((prev) => [...prev.slice(-23), Math.round(sim.metrics.netRatePerSec)]);

      const dtTicks = sim.tick - lastPopSampleRef.current.tick;
      if (dtTicks >= 30) {
        const dPop = sim.metrics.population - lastPopSampleRef.current.pop;
        const perMin = (dPop / (dtTicks / 30)) * 60;
        setPopRatePerMin(Math.round(perMin));
        lastPopSampleRef.current = { tick: sim.tick, pop: sim.metrics.population };
      }
    }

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
      onProjectSelection: (proj) => calloutProjectorRef.current?.(proj),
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

  useEffect(() => {
    rendererRef.current?.setLockMidday(lockDaylight);
  }, [lockDaylight]);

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
      } else if (e.key === '?' || e.key === '/') {
        setShowHelp((prev) => !prev);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        setActiveTab((prev) => (prev === 'build' ? 'infra' : 'build'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, activeTool, cycleLens, refreshUI]);

  const legendMeta = useMemo(() => {
    if (dataLens === 'flow') {
      return {
        title: 'Traffic Flow & Queues',
        ramp: 'linear-gradient(90deg, #10B981 0%, #F59E0B 50%, #EF4444 100%)',
        low: 'Emerald Free',
        mid: 'Amber Busy',
        high: 'Red Bottleneck',
        stats: [
          { label: 'Vehicles', val: String(metrics.vehicleCount) },
          { label: 'Queued', val: String(metrics.queuedCount) },
          { label: 'Fluidity', val: `${metrics.flowPct}%` },
        ],
        desc: 'Flow chevrons trace corridor direction; tune signals or widen busy avenues.',
      };
    }
    if (dataLens === 'heat') {
      return {
        title: 'Thermal Load',
        ramp: 'linear-gradient(90deg, #38BDF8 0%, #F59E0B 52%, #EF4444 100%)',
        low: '22°C Cool',
        mid: '60°C Warm',
        high: '95+°C Critical',
        stats: [
          { label: 'Avg Load', val: `${Math.round(22 + metrics.avgHeat * 78)}°C` },
          { label: 'Peak', val: `${Math.round(22 + metrics.peakHeat * 78)}°C` },
          { label: 'Alerts', val: String(metrics.alertCount) },
        ],
        desc: 'Power plants and congested streets raise heat; civic parks and riverfronts cool.',
      };
    }
    if (dataLens === 'power') {
      return {
        title: 'Power Grid & Coverage',
        ramp: 'linear-gradient(90deg, #38BDF8 0%, #FBBF24 55%, #EF4444 100%)',
        low: 'Substation',
        mid: 'Trunk Load',
        high: 'Unpowered',
        stats: [
          { label: 'Supply', val: `${Math.round(metrics.powerSupplyMW)} MW` },
          { label: 'Demand', val: `${Math.round(metrics.powerDemandMW)} MW` },
          { label: 'Reserve', val: `${metrics.powerHeadroomPct}%` },
        ],
        desc: 'Teal zones show substation reach; pulsing red buildings lack grid feed.',
      };
    }
    if (dataLens === 'path') {
      return {
        title: 'OD Paths & Logistics',
        ramp: 'linear-gradient(90deg, #10B981 0%, #F59E0B 50%, #EF4444 100%)',
        low: 'Emerald Free',
        mid: 'Amber Busy',
        high: 'Red Bottleneck',
        stats: [
          { label: 'R Demand', val: `${Math.round(metrics.demandR * 100)}%` },
          { label: 'C Demand', val: `${Math.round(metrics.demandC * 100)}%` },
          { label: 'Stability', val: `${metrics.stabilityPct}%` },
        ],
        desc: 'Animated arcs trace commuter (green), freight (amber), and transit (cyan) routes.',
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

      {/* Zone 1: Top-Left Macro Telemetry */}
      <TopTelemetryBar
        metrics={metrics}
        cashflowHistory={cashflowHistory}
        popRatePerMin={popRatePerMin}
      />

      {/* Zone 2: Top-Right Time & Sim Clock */}
      <SimClockBar
        speed={speed}
        day={metrics.day}
        clockMinutes={metrics.clockMinutes}
        alertCount={metrics.alertCount}
        firstAlert={metrics.alerts[0]}
        showHelp={showHelp}
        muted={muted}
        onToggleHelp={() => {
          soundEngine.playSelectClick();
          setShowHelp((v) => !v);
        }}
        onToggleMute={() => {
          const next = !muted;
          setMuted(next);
          soundEngine.setMuted(next);
          if (!next) {
            soundEngine.unlock();
            soundEngine.playSelectClick();
          }
        }}
        onSetSpeed={(s) => {
          soundEngine.unlock();
          soundEngine.playSelectClick();
          setSpeed(s);
        }}
        onJumpToAlert={jumpToAlert}
      />

      {/* Top-Left Active Contract Tracker */}
      <div style={{ position: 'fixed', top: '68px', left: '14px', zIndex: 20 }}>
        <ActiveContractCard
          contractState={contractState}
          completedToast={completedToast}
        />
      </div>

      {/* Bottom-Left Data-Lens Legend Pill (shown ONLY when a lens is active) */}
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
            <span>{legendMeta.mid}</span>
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

      {/* 3D-Anchored Contextual World Callout (projects directly onto clicked object) */}
      <WorldCalloutCard
        snapshot={inspector}
        registerProjector={(fn) => {
          calloutProjectorRef.current = fn;
        }}
        onClose={() => {
          setSelection(null);
          selectionRef.current = null;
          setInspector(null);
          rendererRef.current?.setSelection(null);
        }}
        onTogglePower={(idx) => {
          simRef.current?.toggleTilePower(idx);
          refreshUI();
        }}
        onUpgradeTile={(idx) => {
          simRef.current?.upgradeTile(idx);
          refreshUI();
        }}
        onToggleAvenue={(idx) => {
          simRef.current?.toggleRoadToAvenue(idx);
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
      />

      {/* Smart Beginner Hover Hint Bar (above BuildDock) */}
      <ToolHintBar hoveredTool={hoveredTool} />

      {/* Zone 4: Bottom-Center Action & Build Dock */}
      <BuildDock
        activeTab={activeTab}
        activeTool={activeTool}
        rotation={rotation}
        funds={metrics.funds}
        onSelectTab={(t) => {
          soundEngine.playSelectClick();
          setActiveTab(t);
        }}
        onSelectTool={(t) => {
          soundEngine.unlock();
          soundEngine.playSelectClick();
          setActiveTool(t);
        }}
        onRotate={() => {
          soundEngine.playSelectClick();
          setRotation((r) => ((r + 1) % 4) as Direction);
        }}
        onHoverTool={setHoveredTool}
      />

      {/* Zone 5: Bottom-Right Minimap, Data Lenses & Camera */}
      <MinimapAndLensDock
        sim={simRef.current}
        lens={dataLens}
        theme={theme}
        lockDaylight={lockDaylight}
        version={minimapTick}
        getCam={getCam}
        onPanWorld={(wx, wz) => rendererRef.current?.panToWorld(wx, wz)}
        onSetLens={(l) => {
          soundEngine.playSelectClick();
          setDataLens(l);
        }}
        onResetCity={() => {
          soundEngine.playSelectClick();
          simRef.current?.resetWorld();
          lastCompletedTickRef.current = 0;
          setCompletedToast(null);
          setSelection(null);
          selectionRef.current = null;
          setInspector(null);
          rendererRef.current?.setSelection(null);
          rendererRef.current?.resetCamera();
          refreshUI();
        }}
        onToggleBlueprint={() => {
          soundEngine.playSelectClick();
          setTheme((t) => (t === 'daylight' ? 'blueprint' : 'daylight'));
        }}
        onToggleLockDaylight={() => {
          soundEngine.playSelectClick();
          setLockDaylight((prev) => !prev);
        }}
        onResetCamera={() => {
          soundEngine.playSelectClick();
          rendererRef.current?.resetCamera();
        }}
      />

      {/* Floating Cursor Placement Cost & Block Tooltip */}
      {hoverInfo && activeTool !== 'select' && (
        <div
          className={`ghost-tooltip mono ${hoverInfo.validCount > 0 && hoverInfo.affordable ? 'ghost-valid' : 'ghost-invalid'}`}
          style={{
            left: Math.min(window.innerWidth - 280, hoverInfo.screenX + 16),
            top: Math.max(66, hoverInfo.screenY - 28),
          }}
        >
          {hoverInfo.tileCount > 1
            ? `${hoverInfo.validCount} ${hoverInfo.validCount === 1 ? 'TILE' : 'TILES'} · $${hoverInfo.totalCost.toLocaleString('en-US')}${hoverInfo.blockedReason ? ` · ${hoverInfo.blockedReason}` : ''}`
            : hoverInfo.validCount === 1 && hoverInfo.affordable
              ? `${TOOL_SPECS[activeTool].shortLabel.toUpperCase()} · $${hoverInfo.totalCost.toLocaleString('en-US')}`
              : hoverInfo.blockedReason}
        </div>
      )}
    </div>
  );
}

export default App;
