import * as THREE from 'three';
import { TOOL_SPECS, isRoadKind } from '../engine/catalog';
import { SimEngine } from '../engine/SimEngine';
import { CELL_SIZE, type Direction, type TileKind, type ToolId } from '../engine/types';
import { buildGhostMesh, type ThemePalette } from './StructureFactory';

export interface HoverPreviewSummary {
  x: number;
  z: number;
  validCount: number;
  tileCount: number;
  totalCost: number;
  affordable: boolean;
  blockedReason: string;
}

export class PlacementController {
  readonly group = new THREE.Group();
  private sim: SimEngine;
  private lastKey = '';

  constructor(sim: SimEngine) {
    this.sim = sim;
  }

  clear(): void {
    this.lastKey = '';
    while (this.group.children.length > 0) {
      const child = this.group.children.pop()!;
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
          obj.geometry.dispose();
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
          else m.dispose();
        }
      });
    }
  }

  evaluateDrag(
    tool: ToolId,
    hoverTile: { x: number; z: number },
    dragStartTile: { x: number; z: number } | null,
    isDragging: boolean,
  ): { tiles: Array<{ x: number; z: number }>; summary: HoverPreviewSummary } {
    const tiles = isDragging && dragStartTile && TOOL_SPECS[tool].draggable
      ? this.sim.computeDragTiles(tool, dragStartTile.x, dragStartTile.z, hoverTile.x, hoverTile.z)
      : [hoverTile];

    let validCount = 0;
    let totalCost = 0;
    let firstReason = '';
    for (const pt of tiles) {
      const c = this.sim.checkPlacement(tool, pt.x, pt.z);
      if (c.valid) {
        validCount++;
        totalCost += c.cost;
      } else if (!firstReason && c.reason) {
        firstReason = c.reason;
      }
    }

    const affordable = totalCost <= this.sim.funds;
    let blockedReason = '';
    if (tiles.length === 1 && validCount === 0) {
      blockedReason = firstReason;
    } else if (validCount === 0) {
      blockedReason = firstReason || 'NO VALID TILES';
    } else if (!affordable) {
      blockedReason = `NEED $${totalCost.toLocaleString('en-US')}`;
    }

    return {
      tiles,
      summary: {
        x: hoverTile.x,
        z: hoverTile.z,
        validCount,
        tileCount: tiles.length,
        totalCost,
        affordable,
        blockedReason,
      },
    };
  }

  updatePreview(
    tool: ToolId,
    rotation: Direction,
    hoverTile: { x: number; z: number } | null,
    dragStartTile: { x: number; z: number } | null,
    isDragging: boolean,
    palette: ThemePalette,
  ): HoverPreviewSummary | null {
    if (tool === 'select' || !hoverTile) {
      if (this.group.children.length > 0) this.clear();
      return null;
    }

    const { tiles, summary } = this.evaluateDrag(tool, hoverTile, dragStartTile, isDragging);
    const dragKey = isDragging && dragStartTile ? `${dragStartTile.x},${dragStartTile.z}` : 'single';
    const key = `${tool}:${rotation}:${hoverTile.x},${hoverTile.z}:${dragKey}:${this.sim.terrainVersion}:${Math.floor(this.sim.funds)}`;

    if (key === this.lastKey) {
      return summary;
    }

    this.clear();
    this.lastKey = key;

    // 1. Soft translucent coverage radius ring for Substation / Park / Transit Hub
    const covRadius =
      tool === 'substation' ? 6.2 :
      tool === 'park' ? 4.3 :
      tool === 'transit_hub' ? 6.5 : 0;

    if (covRadius > 0) {
      const wx = this.sim.tileToWorldX(hoverTile.x);
      const wz = this.sim.tileToWorldZ(hoverTile.z);
      const covColor = tool === 'park' ? 0x34d399 : 0x38bdf8;
      const fill = new THREE.Mesh(
        new THREE.CircleGeometry(covRadius * CELL_SIZE, 44),
        new THREE.MeshBasicMaterial({
          color: covColor,
          transparent: true,
          opacity: 0.12,
          depthWrite: false,
        }),
      );
      fill.rotation.x = -Math.PI / 2;
      fill.position.set(wx, 0.11, wz);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(covRadius * CELL_SIZE - 0.14, covRadius * CELL_SIZE, 48),
        new THREE.MeshBasicMaterial({
          color: covColor,
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(wx, 0.12, wz);
      this.group.add(fill, ring);
    }

    // 2. Render per-tile translucent ghost silhouettes + crisp tile bounds
    for (const pt of tiles) {
      const check = this.sim.checkPlacement(tool, pt.x, pt.z);
      const wx = this.sim.tileToWorldX(pt.x);
      const wz = this.sim.tileToWorldZ(pt.z);
      const tileOk = check.valid && summary.affordable;
      const tintColor = tileOk ? 0x10b981 : 0xef4444;

      if (tool === 'bulldoze') {
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(CELL_SIZE * 0.96, 0.45, CELL_SIZE * 0.96),
          new THREE.MeshBasicMaterial({
            color: tintColor,
            transparent: true,
            opacity: tileOk ? 0.36 : 0.48,
            depthWrite: false,
          }),
        );
        box.position.set(wx, 0.25, wz);
        this.group.add(box);
      } else {
        const preview = buildGhostMesh(tool as TileKind, palette);
        preview.position.set(wx, 0.04, wz);
        if (!isRoadKind(tool as TileKind)) {
          preview.rotation.y = -rotation * (Math.PI / 2);
        }
        preview.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = false;
            obj.receiveShadow = false;
            obj.material = new THREE.MeshBasicMaterial({
              color: tintColor,
              transparent: true,
              opacity: tileOk ? 0.42 : 0.54,
              depthWrite: false,
            });
          }
        });
        this.group.add(preview);
      }

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(CELL_SIZE * 0.98, 0.08, CELL_SIZE * 0.98)),
        new THREE.LineBasicMaterial({ color: tintColor }),
      );
      edges.position.set(wx, 0.06, wz);
      this.group.add(edges);
    }

    return summary;
  }

  dispose(): void {
    this.clear();
  }
}
