import * as THREE from 'three';
import { isBuildingKind, isPowerSourceKind, isRoadKind } from '../engine/catalog';
import { SimEngine } from '../engine/SimEngine';
import { CELL_SIZE, GRID_SIZE, type DataLens } from '../engine/types';
import {
  congestionColor,
  heatColor,
  lerpColorHex,
  powerColor,
  valueColor,
  type ThemePalette,
  type TileMeshBundle,
} from './StructureFactory';

export class DataLensController {
  readonly group = new THREE.Group();

  private sim: SimEngine;
  private heatMesh: THREE.Mesh;
  private heatColors: Float32Array;
  private powerLinesGroup = new THREE.Group();
  private pathArcsGroup = new THREE.Group();
  private coverageRingsGroup = new THREE.Group();
  private flowChevronsGroup = new THREE.Group();
  private tracerDots: Array<{ mesh: THREE.Mesh; curve: THREE.QuadraticBezierCurve3; phase: number; speed: number }> = [];
  private lastRebuildKey = '';
  private readonly scratchColor = new THREE.Color();

  constructor(sim: SimEngine) {
    this.sim = sim;

    // Thermal vertex color overlay sitting cleanly on ground under lane markings
    const size = GRID_SIZE * CELL_SIZE;
    const geom = new THREE.PlaneGeometry(size, size, GRID_SIZE - 1, GRID_SIZE - 1);
    geom.rotateX(-Math.PI / 2);
    this.heatColors = new Float32Array(geom.attributes.position.count * 3);
    geom.setAttribute('color', new THREE.BufferAttribute(this.heatColors, 3));
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.heatMesh = new THREE.Mesh(geom, mat);
    this.heatMesh.position.y = 0.045;
    this.heatMesh.visible = false;

    this.group.add(
      this.heatMesh,
      this.powerLinesGroup,
      this.pathArcsGroup,
      this.coverageRingsGroup,
      this.flowChevronsGroup,
    );
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const child = g.children.pop()!;
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          obj.geometry.dispose();
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
          else m.dispose();
        }
      });
    }
  }

  applyTileColors(
    lens: DataLens,
    palette: ThemePalette,
    tileBundles: Array<TileMeshBundle | null>,
    clockSec: number,
  ): void {
    const pulseWave = 0.5 + 0.5 * Math.sin(clockSec * 5.5);

    for (const tile of this.sim.tiles) {
      const b = tileBundles[tile.index];
      if (!b) continue;

      // Always restore base palette roles cleanly before applying lens highlights
      for (const entry of b.paletteMats) {
        entry.mat.color.setHex(palette[entry.role]);
      }

      if (lens === 'none') continue;

      if (lens === 'flow') {
        if (isRoadKind(tile.kind) && b.roadMat) {
          b.roadMat.color.setHex(congestionColor(tile.congestion));
        }
      } else if (lens === 'heat') {
        const col = heatColor(tile.heat);
        if (b.roadMat) b.roadMat.color.setHex(heatColor(tile.heat * 0.85));
        if (b.primaryMat) b.primaryMat.color.setHex(col);
        if (b.accentMat) b.accentMat.color.setHex(col);
      } else if (lens === 'power') {
        if (isPowerSourceKind(tile.kind)) {
          if (b.primaryMat) b.primaryMat.color.setHex(tile.enabled ? 0xf59e0b : 0x73787e);
          if (b.accentMat) b.accentMat.color.setHex(tile.enabled ? 0xfbbf24 : 0x565b61);
        } else if (tile.kind === 'substation') {
          if (b.primaryMat) b.primaryMat.color.setHex(tile.enabled ? 0x0ea5e9 : 0x73787e);
          if (b.accentMat) b.accentMat.color.setHex(tile.enabled ? 0x38bdf8 : 0x565b61);
        } else if (isRoadKind(tile.kind) && b.roadMat) {
          b.roadMat.color.setHex(tile.powered ? 0x3f4f5e : lerpColorHex(0xef4444, 0x991b1b, pulseWave));
        } else if (isBuildingKind(tile.kind) || tile.kind === 'transit_hub') {
          const col = tile.powered && tile.enabled
            ? powerColor(true, tile.powerLoadRatio)
            : lerpColorHex(0xef4444, 0x991b1b, pulseWave);
          if (b.primaryMat) b.primaryMat.color.setHex(col);
          if (b.accentMat) b.accentMat.color.setHex(col);
        }
      } else if (lens === 'path') {
        if (isRoadKind(tile.kind) && b.roadMat) {
          b.roadMat.color.setHex(congestionColor(tile.congestion));
        } else if (isBuildingKind(tile.kind)) {
          const col = valueColor(tile.landValue);
          if (b.primaryMat) b.primaryMat.color.setHex(col);
        } else if (tile.kind === 'transit_hub' && b.accentMat) {
          b.accentMat.color.setHex(0x38bdf8);
        }
      }
    }

    // Smooth per-tile thermal vertex heatmap
    this.heatMesh.visible = lens === 'heat';
    if (lens === 'heat') {
      for (let z = 0; z < GRID_SIZE; z++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          const t = this.sim.getTile(x, z)!;
          this.scratchColor.setHex(heatColor(t.heat));
          const i3 = (z * GRID_SIZE + x) * 3;
          this.heatColors[i3] = this.scratchColor.r;
          this.heatColors[i3 + 1] = this.scratchColor.g;
          this.heatColors[i3 + 2] = this.scratchColor.b;
        }
      }
      this.heatMesh.geometry.attributes.color.needsUpdate = true;
    }
  }

  rebuildOverlays(lens: DataLens, force = false): void {
    const key = `${lens}:${this.sim.terrainVersion}:${this.sim.powerLinks.length}:${this.sim.pathArcs.length}`;
    if (!force && key === this.lastRebuildKey) return;
    this.lastRebuildKey = key;

    this.clearGroup(this.powerLinesGroup);
    this.clearGroup(this.pathArcsGroup);
    this.clearGroup(this.coverageRingsGroup);
    this.clearGroup(this.flowChevronsGroup);
    this.tracerDots = [];

    if (lens === 'power') {
      // Soft teal Substation coverage circles
      for (const tile of this.sim.tiles) {
        if (tile.kind !== 'substation' || !tile.enabled) continue;
        const wx = this.sim.tileToWorldX(tile.x);
        const wz = this.sim.tileToWorldZ(tile.z);
        const fill = new THREE.Mesh(
          new THREE.CircleGeometry(6.2 * CELL_SIZE, 40),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.13, depthWrite: false }),
        );
        fill.rotation.x = -Math.PI / 2;
        fill.position.set(wx, 0.13, wz);
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(6.14 * CELL_SIZE, 6.26 * CELL_SIZE, 48),
          new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(wx, 0.14, wz);
        this.coverageRingsGroup.add(fill, ring);
      }

      // Elevated overhead energy arcs + animated directional power pulses
      for (const link of this.sim.powerLinks) {
        const yBase = link.kind === 'trunk' ? 1.65 : 0.95;
        const start = new THREE.Vector3(link.fromX, yBase, link.fromZ);
        const end = new THREE.Vector3(link.toX, yBase, link.toZ);
        const mid = start.clone().lerp(end, 0.5);
        mid.y += link.kind === 'trunk' ? 2.4 : 0.75;
        const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        const col = link.loadRatio > 0.96 ? 0xef4444 : link.kind === 'trunk' ? 0xf59e0b : 0x38bdf8;
        const radius = link.kind === 'trunk' ? 0.08 : 0.04;
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 20, radius, 6, false),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: link.kind === 'trunk' ? 0.92 : 0.62 }),
        );
        this.powerLinesGroup.add(tube);

        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(link.kind === 'trunk' ? 0.18 : 0.1, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xffffff }),
        );
        this.powerLinesGroup.add(dot);
        this.tracerDots.push({
          mesh: dot,
          curve,
          phase: Math.random(),
          speed: link.kind === 'trunk' ? 0.45 : 0.65,
        });
      }
    } else if (lens === 'flow' || lens === 'path') {
      // Directional road flow chevrons on avenues & busy roads + intersection highlight rings
      const chevronGeo = new THREE.ConeGeometry(0.18, 0.28, 3);
      chevronGeo.rotateX(Math.PI / 2);

      for (const tile of this.sim.tiles) {
        if (!isRoadKind(tile.kind)) continue;
        const wx = this.sim.tileToWorldX(tile.x);
        const wz = this.sim.tileToWorldZ(tile.z);

        if (tile.signal.isIntersection && tile.congestion >= 0.35) {
          const pad = new THREE.Mesh(
            new THREE.RingGeometry(0.88, 1.08, 24),
            new THREE.MeshBasicMaterial({
              color: congestionColor(tile.congestion),
              transparent: true,
              opacity: 0.78,
              side: THREE.DoubleSide,
              depthWrite: false,
            }),
          );
          pad.rotation.x = -Math.PI / 2;
          pad.position.set(wx, 0.14, wz);
          this.coverageRingsGroup.add(pad);
        } else if (!tile.signal.isIntersection && (tile.kind === 'avenue' || (tile.x + tile.z) % 2 === 0)) {
          const mask = this.sim.getNeighborMask(tile.x, tile.z);
          const isNS = (mask & 1) !== 0 || (mask & 4) !== 0;
          const isEW = (mask & 2) !== 0 || (mask & 8) !== 0;
          const chevCol = tile.congestion > 0.6 ? 0xfef08a : 0xf1f5f9;
          const chevMat = new THREE.MeshBasicMaterial({
            color: chevCol,
            transparent: true,
            opacity: 0.78,
            depthWrite: false,
          });
          const arrow = new THREE.Mesh(chevronGeo.clone(), chevMat);
          arrow.scale.set(1.0, 0.18, 1.0);
          arrow.position.set(wx, 0.12, wz);
          arrow.rotation.y = isEW && !isNS ? Math.PI / 2 : 0;
          this.flowChevronsGroup.add(arrow);
        }
      }
      chevronGeo.dispose();

      if (lens === 'path') {
        for (const arc of this.sim.pathArcs) {
          const start = new THREE.Vector3(arc.fromX, 0.35, arc.fromZ);
          const end = new THREE.Vector3(arc.toX, 0.35, arc.toZ);
          const dist = start.distanceTo(end);
          const mid = start.clone().lerp(end, 0.5);
          mid.y = 1.9 + Math.min(5.2, dist * 0.24);
          const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
          const col = arc.kind === 'transit' ? 0x38bdf8 : arc.kind === 'freight' ? 0xf59e0b : 0x34d399;
          const tube = new THREE.Mesh(
            new THREE.TubeGeometry(curve, 24, 0.06, 6, false),
            new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8 }),
          );
          this.pathArcsGroup.add(tube);

          const dot = new THREE.Mesh(
            new THREE.SphereGeometry(0.16, 8, 8),
            new THREE.MeshBasicMaterial({ color: 0xffffff }),
          );
          this.pathArcsGroup.add(dot);
          this.tracerDots.push({ mesh: dot, curve, phase: Math.random(), speed: 0.35 + arc.volume * 0.25 });
        }
      }
    }
  }

  animate(dt: number, clockSec: number, lens: DataLens, palette: ThemePalette, tileBundles: Array<TileMeshBundle | null>): void {
    // Animate tracer dots along power & OD path arcs
    for (const dot of this.tracerDots) {
      dot.phase = (dot.phase + dt * dot.speed) % 1;
      dot.mesh.position.copy(dot.curve.getPoint(dot.phase));
    }
    // Pulse unpowered warning buildings smoothly under POWER lens
    if (lens === 'power') {
      this.applyTileColors(lens, palette, tileBundles, clockSec);
    }
  }

  dispose(): void {
    this.clearGroup(this.powerLinesGroup);
    this.clearGroup(this.pathArcsGroup);
    this.clearGroup(this.coverageRingsGroup);
    this.clearGroup(this.flowChevronsGroup);
    this.heatMesh.geometry.dispose();
    (this.heatMesh.material as THREE.Material).dispose();
  }
}
