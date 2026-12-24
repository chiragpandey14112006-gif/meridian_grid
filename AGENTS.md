# MERIDIAN GRID — AGENT CONTRACT

Persistent workspace rules enforced on every subsequent change to `meridian-grid`.

## 1. Stack & Architecture Boundaries
- **Stack:** Vite, React 19, TypeScript (`strict: true`, `noUnusedLocals: true`), raw Three.js `WebGLRenderer` with `InstancedMesh` and `PCFSoftShadowMap` shadows (no React-Three-Fiber wrappers), Vitest.
- **Hard Module Boundary:**
  - `src/engine/` contains pure deterministic TypeScript with **ZERO** imports from `three`, `react`, or DOM APIs. All city telemetry (population, power MW, traffic flow, congestion, thermal heat, land value, vehicle kinematics, road/intersection signals) MUST be computed deterministically inside the fixed-timestep 20 Hz `SimEngine` loop.
  - `src/render/` owns the Three.js scene, `PerspectiveCamera` rig, procedural geometry (`buildingFactory.ts`, `environmentBuilder.ts`), instanced foliage/rocks/vehicles, raycasting, and Data-Lens materials.
  - `src/App.tsx` and `src/components/` own only thin perimeter HUD overlays reading snapshots from `SimEngine`.

## 2. Upgraded World Aesthetic Contract
- **Sunlit Diorama World:** Warm, crisp sunlit low-poly architectural diorama. Lush meadow green ground (`#7A9B59` base with subtle elevation/turf variation `#6D8C4F` to `#8FAE68`), sculpted low-poly perimeter hills and distant faceted mountain ridges (`#9BA096` to `#7C8488` rock slopes), and soft atmospheric daylight fog (`#B9C9CE` far haze).
- **Recessed River & Bridges:** River channel carved below ground level with beveled stone/concrete canal embankments (`#8C9298` / `#6E747B`), sandy/stone shoreline transitions, depth-tinted shimmering water (`#3B82A6` deep channel to `#67B0C9` near banks), and concrete arched road bridges with guardrails and support piers wherever roads cross water.
- **Instanced Natural Props:** Multi-species foliage (stylized pines, rounded deciduous trees, low bushes) and low-poly boulders rendered via `THREE.InstancedMesh` around foothills and riverbanks without overlapping playable roads or buildings.
- **Sunlit Lighting Rig:** Warm golden-daylight `DirectionalLight` with high-resolution `PCFSoftShadowMap` shadows tightly fitted to the city, paired with a `HemisphereLight` (`#DCEEFF` sky / `#5E6B4F` ground bounce) and `ACESFilmicToneMapping`.
- **Playable Clarity & Lenses:** Playable `24x24` grid stays crisp and flat for clean tile placement; toggling Data Lenses (`Flow`, `Heat`, `Power`, `Path`) cleanly desaturates the base diorama into neutral greyscale so numeric simulation heatmaps read effortlessly.

## 3. Softened Perimeter HUD Contract
- **Viewport Ownership:** 3D simulation world owns `100vw x 100vh` (`overflow: hidden`) and boots directly into the live running starter city with zero splash screens or tutorial modals. Perimeter HUD stays docked to edges (`< 15%` viewport footprint at rest).
- **Softened UI Geometry:** Floating dark-slate translucent surfaces (`rgba(24, 32, 42, 0.90)`), soft rounded corners (`10px-12px` radius on floating modules, `6px-8px` on buttons), crisp `1px solid rgba(255, 255, 255, 0.12)` borders, and subtle elevation shadows (`0 8px 24px rgba(0, 0, 0, 0.28)`).
- **Typography:** Clean geometric sans (`Inter` / system sans) for crisp labels; strict monospace (`JetBrains Mono` / system mono) with `font-variant-numeric: tabular-nums` on every live number so readouts never jitter horizontally.

## 4. Strict Anti-AI-Slop Guardrails
- Zero purple/cyan cyberpunk neon glow.
- Zero loud rainbow gradients.
- Zero cluttered marketing modals, splash screens, or tutorials.
- Zero emojis anywhere in UI or canvas.
- Zero fake simulation numbers (`Math.random()` telemetry is forbidden; every figure must come directly from `src/engine/`).
