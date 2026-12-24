# Meridian Grid

A sunlit 3D isometric city, traffic, and infrastructure grid simulator built with **React 19**, **TypeScript**, **Vite**, and **Three.js**.

Meridian Grid gives 100% of the viewport (`100vw x 100vh`) to the live 3D city diorama while docking a translucent dark-slate HUD strictly along the screen perimeter.

---

## Architecture Overview

| Layer | Directory | Responsibility |
| --- | --- | --- |
| **Deterministic Simulation** | `src/engine/`, `src/sim/` | Pure TypeScript engine (`SimEngine`, `contracts`) with zero `three`, `react`, or DOM dependencies. Computes multi-lane A\* vehicle kinematics, intersection queues, BFS power distribution, thermal diffusion, land value, and 5-tier contract rewards on a fixed `30 Hz` step (`FIXED_DT = 1/30`). |
| **3D Diorama & Lenses** | `src/render/` | Raw Three.js `WebGLRenderer` (`PCFSoftShadowMap`, `ACESFilmicToneMapping`). Houses procedural low-poly buildings (`StructureFactory`), sculpted valley/canal/foliage (`environmentBuilder`), pooled `InstancedMesh` vehicles/barges/turbines/smoke (`AmbientLifeController`), continuous drag placement + coverage rings (`PlacementController`), telemetry overlays (`DataLensController`), and sun/twilight progression (`DaylightController`). |
| **Perimeter HUD & Callouts** | `src/hud/` | Thin dark-slate floating modules (`TopTelemetryBar` with 24-point cashflow sparkline, `SimClockBar` with speed/mute/`?` controls, `ActiveContractCard`, `BuildDock`, `ToolHintBar`, `MinimapAndLensDock`, and 60 FPS projected `WorldCalloutCard`). |
| **Procedural Audio** | `src/audio/` | Zero-asset Web Audio API synthesizer (`SoundEngine`) generating tactile clicks, drag ticks, placement thuds, demolish decays, and contract completion chimes. |

---

## Gameplay & Visualization Systems

- **Click-and-Drag Continuous Placement (`PlacementController`)**: L-shaped road & avenue path previews, rectangular grid drags for Residential / Commercial / Industrial / Demolish, live cost & block-reason cursor tooltips, and pre-click neighborhood radius rings for Substations, Civic Parks, and Transit Hubs.
- **Tactile Feedback & 3D World Callouts (`WorldCalloutCard`)**: 180ms spring scale-in placement pops, 140ms demolish collapses, animated white/amber selection corner brackets, and viewport-clamped 3D-anchored inspection cards with leader lines and live power toggling.
- **Data-Lens Overlays (`DataLensController`)**: Smoothly desaturates terrain and buildings into neutral greyscale when activating `POWER` (teal coverage zones, pulsing red unpowered buildings, animated line pulses), `HEAT` (22°C -> 95+°C vertex heatmap), `FLOW` (green/amber/red congestion + directional chevrons), or `PATH` (curved OD corridor arcs).
- **Dynamic Daylight Cycle (`DaylightController`)**: Syncs sun azimuth, shadow length, sky haze, and twilight window lighting to the simulation clock, with a `Lock Midday Sun` override inside the bottom-right `CAMERA` menu.

---

## Local Development & Verification

```bash
npm install
npm run dev        # Start Vite dev server at http://127.0.0.1:5174
npm test           # Run Vitest unit test suite
npm run typecheck  # Strict TypeScript check (noUnusedLocals, strict: true)
npm run build      # Typecheck + production Vite bundle
```

### Verified Metrics

- **Unit Tests:** 10 / 10 passed across 3 suites (`SimEngine.test.ts`, `contracts.test.ts`, `DaylightController.test.ts`)
- **TypeScript (`tsc --noEmit`):** 0 errors
- **Production Bundle (`vite build`):** `889.32 kB` JS (`247.43 kB` gzip) · `20.95 kB` CSS (`4.16 kB` gzip)

---

## Controls

| Input | Action |
| --- | --- |
| `WASD` / Arrow Keys | Pan camera smoothly |
| `Right-Drag` / `Q` `E` | Orbit camera yaw & pitch |
| `Scroll Wheel` | Zoom-to-cursor |
| `Click` (Inspect Mode) | Open 3D-anchored World Callout on structure or vehicle |
| `Drag` (Build Mode) | Draw L-shaped Roads/Avenues or rectangular Zones/Demolish |
| `Space` | Pause / Resume simulation |
| `1` / `2` / `3` | Set speed (`1x` / `2x` / `5x`) |
| `4`–`8` / `Tab` | Select dock tool / Switch `BUILD` & `INFRA` tabs |
| `R` / `X` / `0` / `Esc` | Rotate / Demolish / Inspect / Cancel or Close |
| `V` / `T` / `F` / `?` | Cycle Data Lens / Blueprint Mode / Reset Camera / Controls Help |
