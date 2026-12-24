import { useEffect, useRef } from 'react';
import { SimEngine } from '../engine/SimEngine';
import { CELL_SIZE, GRID_SIZE, HALF_WORLD, type DataLens, type VisualTheme } from '../engine/types';
import { congestionColor, heatColor, powerColor, valueColor } from '../render/buildingFactory';

interface MinimapProps {
  sim: SimEngine;
  lens: DataLens;
  theme: VisualTheme;
  version: number;
  getCam: () => { targetX: number; targetZ: number; dist: number };
  onJump: (x: number, z: number) => void;
}

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

export function Minimap({ sim, lens, theme, version, getCam, onJump }: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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
          ? '#f59e0b'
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
      } else if (t.kind === 'road') col = theme === 'blueprint' ? '#3b5878' : '#4a525a';
      else if (t.kind === 'avenue') col = theme === 'blueprint' ? '#5e8fc0' : '#2d343c';
      else if (t.kind === 'residential') col = '#d97736';
      else if (t.kind === 'commercial') col = '#2f8fb0';
      else if (t.kind === 'industrial') col = '#c88a2e';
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

    // Active vehicles as crisp tiny dots
    ctx.fillStyle = theme === 'blueprint' ? '#e2f1ff' : '#18222c';
    for (const v of sim.vehicles) {
      const gx = (v.x + HALF_WORLD) / CELL_SIZE;
      const gz = (v.z + HALF_WORLD) / CELL_SIZE;
      ctx.fillRect(gx * cw - 0.5, gz * ch - 0.5, 1.5, 1.5);
    }

    // Current camera target reticle
    const cam = getCam();
    const tx = ((cam.targetX + HALF_WORLD) / (GRID_SIZE * CELL_SIZE)) * w;
    const tz = ((cam.targetZ + HALF_WORLD) / (GRID_SIZE * CELL_SIZE)) * h;
    const box = Math.max(10, Math.min(w * 0.65, (cam.dist / 78) * w * 0.65));
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(tx - box / 2, tz - box * 0.34, box, box * 0.68);
  }, [sim, lens, theme, version, getCam]);

  return (
    <canvas
      ref={canvasRef}
      width={162}
      height={64}
      className="minimap-canvas"
      title="Click to jump camera"
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const u = (e.clientX - rect.left) / rect.width;
        const v = (e.clientY - rect.top) / rect.height;
        onJump(Math.floor(u * GRID_SIZE), Math.floor(v * GRID_SIZE));
      }}
    />
  );
}
