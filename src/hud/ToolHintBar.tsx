import type { ToolId } from '../engine/types';

const TOOL_BEGINNER_HINTS: Record<ToolId, string> = {
  select: 'Inspect Tool: Click any building, road intersection, or vehicle to view live data and controls.',
  road: 'Street Road: Connects neighborhoods and automatically bridges river channels. Drag across tiles to draw.',
  avenue: 'Arterial Avenue: High-capacity 2-lane corridor with overtaking lanes and signalized intersections.',
  residential: 'Residential Zone: Houses citizens and generates tax revenue. Requires Road access and Power.',
  commercial: 'Commercial Zone: Retail shops and glass office towers creating jobs and high tax yield. Requires Road & Power.',
  industrial: 'Industrial Zone: Heavy manufacturing and freight jobs. Raises nearby heat—place near roads or east bank.',
  park: 'Civic Park: Cools nearby thermal hotspots, lifts neighborhood land value, and accelerates housing growth.',
  power_gas: 'Gas Turbine Plant: Supplies +240 MW reliable dispatchable power. Generates high heat—site along outer riverbanks.',
  power_solar: 'Solar Array: Generates +95 MW clean zero-heat energy. Pair with Substations for neighborhood reach.',
  substation: 'Grid Substation: Distributes stable voltage across a 6-tile neighborhood radius to keep buildings powered.',
  transit_hub: 'Transit Hub: Dispatches commuter buses across avenues, cutting local road congestion and boosting stability.',
  bulldoze: 'Demolish: Clears existing structures or reverts widened roads cleanly ($25 per tile).',
};

export function ToolHintBar({ hoveredTool }: { hoveredTool: ToolId | null }) {
  if (!hoveredTool) return null;
  return (
    <div className="hud-panel tool-hint-bar" role="status" aria-live="polite">
      <span className="hint-dot" />
      <span>{TOOL_BEGINNER_HINTS[hoveredTool]}</span>
    </div>
  );
}
