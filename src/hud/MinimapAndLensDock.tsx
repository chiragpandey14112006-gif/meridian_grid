import { useEffect, useRef, useState } from 'react';
import { Compass, Sun } from 'lucide-react';
import { SimEngine } from '../engine/SimEngine';
import { CELL_SIZE, GRID_SIZE, HALF_WORLD, type DataLens, type VisualTheme } from '../engine/types';
import { congestionColor, heatColor, powerColor, valueColor } from '../render/StructureFactory';

interface MinimapAndLensDockProps {
  sim: SimEngine;
  lens: DataLens;
  theme: VisualTheme;
  lockDaylight: boolean;
  version: number;
  getCam: () => { targetX: number; targetZ: number; dist: number };
  onPanWorld: (wx: number, wz: number) => void;
  onSetLens: (lens: DataLens) => void;
  onResetCity: () => void;
  onToggleBlueprint: () => void;
  onToggleLockDaylight: () => void;
  onResetCamera: () => void;
}

const LENS_BUTTONS: Array<{ id: DataLens; label: string }> = [
  { id: 'none', label: 'OFF' },
  { id: 'power', label: 'POWER' },
  { id: 'heat', label: 'HEAT' },
  { id: 'flow', label: 'FLOW' },
  { id: 'path', label: 'PATH' },
];

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

function stopProp(e: React.SyntheticEvent): void {
  e.stopPropagation();
}

export function MinimapAndLensDock({
  sim,
  lens,
  theme,
  lockDaylight,
  version,
  getCam,
  onPanWorld,
  onSetLens,
  onResetCity,
  onToggleBlueprint,
  onToggleLockDaylight,
  onResetCamera,
}: MinimapAndLensDockProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const [cameraMenuOpen, setCameraMenuOpen] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cw = w / GRID_SIZE;
    const ch = h / GRID_SIZE;

    ctx.fillStyle = theme === 'blueprint' ? '#121d2b' : lens !== 'none' ? '#c8ccd0' : '#7A9B59';
    ctx.fillRect(0, 0, w, h);

    for (const t of sim.tiles) {
      let col = '';
      if (t.terrain === 'water' && t.kind === 'water') {
        col = theme === 'blueprint' ? '#173852' : lens !== 'none' ? '#959da5' : '#3B82A6';
      } else if (lens === 'flow') {
        col = t.kind === 'road' || t.kind === 'avenue' ? hexToCss(congestionColor(t.congestion)) : t.kind === 'empty' ? '' : '#b0b5bb';
      } else if (lens === 'heat') {
        col = hexToCss(heatColor(t.heat));
      } else if (lens === 'power') {
        col = t.kind === 'power_gas' || t.kind === 'power_solar'
          ? '#fbbf24'
          : t.kind === 'substation'
            ? '#38bdf8'
            : t.kind === 'empty'
              ? ''
              : hexToCss(powerColor(t.powered, t.powerLoadRatio));
      } else if (lens === 'path') {
        col = t.kind === 'residential' || t.kind === 'commercial' || t.kind === 'industrial'
          ? hexToCss(valueColor(t.landValue))
          : t.kind === 'road' || t.kind === 'avenue'
            ? '#4c545e'
            : '';
      } else if (t.kind === 'road') col = theme === 'blueprint' ? '#3b5878' : '#3c424a';
      else if (t.kind === 'avenue') col = theme === 'blueprint' ? '#5e8fc0' : '#2a3038';
      else if (t.kind === 'residential') col = '#d87234';
      else if (t.kind === 'commercial') col = '#2f8fb0';
      else if (t.kind === 'industrial') col = '#c98b2e';
      else if (t.kind === 'park') col = '#5d9868';
      else if (t.kind === 'power_gas') col = '#e08b26';
      else if (t.kind === 'power_solar') col = '#38a3b8';
      else if (t.kind === 'substation') col = '#eab308';
      else if (t.kind === 'transit_hub') col = '#4f8fd4';

      if (col) {
        ctx.fillStyle = col;
        ctx.fillRect(t.x * cw, t.z * ch, Math.ceil(cw), Math.ceil(ch));
      }
    }

    // Active vehicles
    ctx.fillStyle = theme === 'blueprint' ? '#e2f1ff' : '#0f172a';
    for (const v of sim.vehicles) {
      const gx = (v.x + HALF_WORLD) / CELL_SIZE;
      const gz = (v.z + HALF_WORLD) / CELL_SIZE;
      ctx.fillRect(gx * cw - 0.5, gz * ch - 0.5, 1.5, 1.5);
    }

    // Crisp white camera viewport rectangle
    const cam = getCam();
    const tx = ((cam.targetX + HALF_WORLD) / (GRID_SIZE * CELL_SIZE)) * w;
    const tz = ((cam.targetZ + HALF_WORLD) / (GRID_SIZE * CELL_SIZE)) * h;
    const boxW = Math.max(18, Math.min(w * 0.72, (cam.dist / 78) * w * 0.72));
    const boxH = boxW * 0.62;
    ctx.strokeStyle = '#F1F5F9';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tx - boxW / 2, tz - boxH / 2, boxW, boxH);
  }, [sim, lens, theme, version, getCam]);

  const panFromClient = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const u = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const wx = u * GRID_SIZE * CELL_SIZE - HALF_WORLD;
    const wz = v * GRID_SIZE * CELL_SIZE - HALF_WORLD;
    onPanWorld(wx, wz);
  };

  return (
    <div className="hud-bottom-right-wrap" onClick={stopProp} onPointerDown={stopProp}>
      {cameraMenuOpen && (
        <div className="hud-panel camera-menu-popover" role="menu" aria-label="Camera and Lighting">
          <div className="help-head">
            <span>CAMERA & LIGHTING</span>
          </div>
          <button
            className="cam-menu-row"
            onClick={() => {
              onResetCamera();
              setCameraMenuOpen(false);
            }}
          >
            <Compass size={12} />
            <span>Reset Camera View</span>
            <span className="mono help-key">F</span>
          </button>
          <button
            className={`cam-menu-row ${lockDaylight ? 'active' : ''}`}
            onClick={onToggleLockDaylight}
            role="switch"
            aria-checked={lockDaylight}
          >
            <Sun size={12} className={lockDaylight ? 'c-power' : ''} />
            <span>Lock Midday Sun</span>
            <span className={`mono cam-state-pill ${lockDaylight ? 'on' : ''}`}>
              {lockDaylight ? 'ON' : 'AUTO'}
            </span>
          </button>
        </div>
      )}

      <aside className="hud-panel hud-minimap-dock" aria-label="Minimap and Data Lenses">
      <div className="minimap-frame">
        <canvas
          ref={canvasRef}
          width={204}
          height={82}
          className="minimap-canvas-v2"
          title="Click or drag to pan camera"
          onPointerDown={(e) => {
            e.stopPropagation();
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            panFromClient(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            e.stopPropagation();
            panFromClient(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (!draggingRef.current) return;
            e.stopPropagation();
            draggingRef.current = false;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          }}
        />
      </div>

      <div className="lens-pill-row" title="Cycle overlays (V)">
        {LENS_BUTTONS.map((btn) => (
          <button
            key={btn.id}
            className={`micro-pill ${lens === btn.id ? 'active' : ''}`}
            onClick={() => onSetLens(btn.id)}
          >
            {btn.label}
          </button>
        ))}
      </div>

      <div className="util-pill-row">
        <button
          className="micro-pill util"
          onClick={onResetCity}
          title="Reset starter city"
        >
          RESET
        </button>
        <button
          className={`micro-pill util ${theme === 'blueprint' ? 'active' : ''}`}
          onClick={onToggleBlueprint}
          title="Toggle Blueprint Mode (T)"
        >
          BLUEPRINT
        </button>
        <button
          className={`micro-pill util ${cameraMenuOpen || lockDaylight ? 'active' : ''}`}
          onClick={() => setCameraMenuOpen((v) => !v)}
          title="Camera Reset & Lock Midday Daylight"
        >
          CAMERA
        </button>
      </div>
    </aside>
    </div>
  );
}
