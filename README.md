# Meridian Grid

A standalone 3D City, Traffic, and Infrastructure Grid simulation built with **React 19**, **TypeScript**, **Vite**, and **Three.js**.

The live 3D simulation occupies `100vw × 100vh` while a frosted translucent HUD stays pinned to the 5 perimeter zones (~10% of the viewport at rest), inspired by modern architectural simulation games.

## Features

- **Decoupled Simulation Loop (`30 Hz` fixed timestep):** Pure TypeScript engine (`src/engine/SimEngine.ts`) interpolated smoothly at `60–144 FPS`, supporting Pause and `1x / 2x / 5x` speeds without breaking traffic or rendering.
- **Multi-Lane Traffic & Signal Control:** A* congestion-weighted routing, car-following, lane-changing on 2-lane arterial avenues, auto-bridging over the river channel, perpendicular intersection yielding, and live configurable `N-S / E-W` signal phases (`Green Split`, `Cycle Duration`, and `Adaptive Queue Timing`).
- **Live Infrastructure & Economy:** Power grid BFS propagation (`Gas Turbine`, `Solar Array`, `Substation` radius coverage), thermal/emissions diffusion cooled by parks and river water, building density progression (`L1 → L3`), and live treasury cashflow.
- **5 Instant Data Lenses (`V`):** Instantly desaturate terrain, buildings, and outer trees to neutral greyscale while mapping live telemetry directly onto 3D geometry: `Off`, `Flow`, `Heat`, `Power` (with 3D trunk arcs & coverage rings), and `Path` (curved OD trajectory tubes).
- **Daylight & Blueprint Themes (`T`):** Crisp architectural daylight maquette with `PCFSoftShadowMap` shadows and horizon mountains, or dark blueprint drafting mode.
- **Contextual Inspector:** Hidden at rest; click any building, signalized junction, power plant, road, or moving vehicle to inspect live I/O and tune parameters (`Esc` or empty click closes).

## Getting Started

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

## Controls

| Key | Action |
| --- | --- |
| `Space` | Pause / Resume |
| `1` / `2` / `3` | Set speed (`1x` / `2x` / `5x`) |
| `0` / `Esc` | Select tool / Close inspector |
| `4`–`8` | Select active dock tool (`Tab` toggles `Build` / `Infra`) |
| `R` | Rotate placement preview or selected building |
| `X` | Toggle Bulldoze (`$25`) |
| `V` | Cycle Data Lens (`Off → Flow → Heat → Power → Path`) |
| `T` | Toggle Daylight / Blueprint mode |
| `WASD` / Arrows / Right-drag / Scroll | Pan, Orbit, Zoom-to-cursor (`F` resets camera) |
