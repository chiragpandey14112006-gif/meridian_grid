import { TOOL_SPECS } from '../engine/catalog';
import type { Direction, DockTab, ToolId } from '../engine/types';

interface BuildDockProps {
  activeTab: DockTab;
  activeTool: ToolId;
  rotation: Direction;
  funds: number;
  onSelectTab: (tab: DockTab) => void;
  onSelectTool: (tool: ToolId) => void;
  onRotate: () => void;
  onHoverTool: (tool: ToolId | null) => void;
}

function stopProp(e: React.SyntheticEvent): void {
  e.stopPropagation();
}

function ToolGlyph({ tool }: { tool: ToolId }) {
  switch (tool) {
    case 'select':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M3.5 2.5L12.5 7.5L8.2 8.9L6.8 13.2L3.5 2.5Z" stroke="#94A3B8" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    case 'road':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M4.5 2.5L2.5 13.5M11.5 2.5L13.5 13.5" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M8 3V5.5M8 7.5V10M8 12V13.5" stroke="#FBBF24" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'avenue':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M3 2.5V13.5M13 2.5V13.5" stroke="#38BDF8" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M7.1 3V13M8.9 3V13" stroke="#FBBF24" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );
    case 'residential':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M2.5 7.5L8 3L13.5 7.5V13.5H2.5V7.5Z" stroke="#F59E0B" strokeWidth="1.5" strokeLinejoin="round" />
          <rect x="6.5" y="9.5" width="3" height="4" stroke="#F1F5F9" strokeWidth="1.2" />
        </svg>
      );
    case 'commercial':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="3" y="4.5" width="4.5" height="9" stroke="#38BDF8" strokeWidth="1.4" />
          <rect x="7.5" y="2" width="5.5" height="11.5" stroke="#38BDF8" strokeWidth="1.4" />
          <path d="M9.5 5H11M9.5 7.5H11M9.5 10H11" stroke="#F1F5F9" strokeWidth="1.2" />
        </svg>
      );
    case 'industrial':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M2.5 13.5V7L6.5 9V7L10.5 9V4H13.5V13.5H2.5Z" stroke="#FBBF24" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M11.5 2.5H13" stroke="#94A3B8" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'park':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="6.2" r="3.6" stroke="#34D399" strokeWidth="1.5" />
          <path d="M8 9.8V13.5M5.5 13.5H10.5" stroke="#34D399" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'power_gas':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M9 2L4.5 9H8L7 14L11.5 7H8L9 2Z" stroke="#FBBF24" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );
    case 'power_solar':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <polygon points="3.5,5.5 13.5,5.5 12,11.5 2,11.5" stroke="#38BDF8" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M6.5 11.5V13.5M9.5 11.5V13.5" stroke="#94A3B8" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'substation':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M4.5 13.5L6.5 3H9.5L11.5 13.5M3.5 6.5H12.5M4.5 9.5H11.5" stroke="#FBBF24" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'transit_hub':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="3" y="3" width="10" height="8.5" rx="1.8" stroke="#38BDF8" strokeWidth="1.4" />
          <path d="M3.5 7.5H12.5M5.5 13V11.5M10.5 13V11.5" stroke="#F1F5F9" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'bulldoze':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5" stroke="#F87171" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
  }
}

const BUILD_TOOLS: ToolId[] = ['road', 'residential', 'commercial', 'industrial', 'park'];
const INFRA_TOOLS: ToolId[] = ['avenue', 'power_gas', 'power_solar', 'substation', 'transit_hub'];

export function BuildDock({
  activeTab,
  activeTool,
  rotation,
  funds,
  onSelectTab,
  onSelectTool,
  onRotate,
  onHoverTool,
}: BuildDockProps) {
  const tools = activeTab === 'build' ? BUILD_TOOLS : INFRA_TOOLS;
  const demoCost = TOOL_SPECS.bulldoze.cost;
  const canAffordDemo = funds >= demoCost;

  return (
    <nav
      className="hud-panel hud-build-dock"
      aria-label="Build Dock"
      onClick={stopProp}
      onPointerDown={stopProp}
      onMouseLeave={() => onHoverTool(null)}
    >
      <div className="dock-cat-col">
        <button
          className={`dock-cat-pill ${activeTab === 'build' ? 'active' : ''}`}
          onClick={() => onSelectTab('build')}
          title="Zoning & Streets (Tab)"
        >
          BUILD
        </button>
        <button
          className={`dock-cat-pill ${activeTab === 'infra' ? 'active' : ''}`}
          onClick={() => onSelectTab('infra')}
          title="Power & Transit Infrastructure (Tab)"
        >
          INFRA
        </button>
      </div>

      <button
        className={`tool-btn ${activeTool === 'select' ? 'active' : ''}`}
        onClick={() => onSelectTool('select')}
        onMouseEnter={() => onHoverTool('select')}
        title="Select & Inspect Structures or Vehicles (0 / Esc)"
      >
        <span className="tool-key-pill">0</span>
        <ToolGlyph tool="select" />
        <span className="tool-name">SELECT</span>
        <span className="tool-price muted">FREE</span>
      </button>

      <div className="dock-v-sep" />

      {tools.map((toolId, idx) => {
        const spec = TOOL_SPECS[toolId];
        const active = activeTool === toolId;
        const affordable = funds >= spec.cost;
        return (
          <button
            key={toolId}
            className={`tool-btn ${active ? 'active' : ''} ${!affordable ? 'unaffordable' : ''}`}
            onClick={() => onSelectTool(active ? 'select' : toolId)}
            onMouseEnter={() => onHoverTool(toolId)}
            title={`${spec.label} ($${spec.cost}) — ${spec.description}`}
          >
            <span className="tool-key-pill">{idx + 4}</span>
            <ToolGlyph tool={toolId} />
            <span className="tool-name">{spec.shortLabel.toUpperCase()}</span>
            <span className={`tool-price mono ${!affordable ? 'c-alert' : ''}`}>${spec.cost}</span>
            <span className="tool-accent" style={{ background: spec.accentHex }} />
          </button>
        );
      })}

      <div className="dock-v-sep" />

      <button
        className="tool-btn"
        onClick={onRotate}
        onMouseEnter={() => onHoverTool(activeTool !== 'select' ? activeTool : null)}
        title="Rotate Building Preview 90° (R)"
      >
        <span className="tool-key-pill">R</span>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M12.5 7.5A4.5 4.5 0 1 1 8 3.5C9.7 3.5 11.1 4.4 11.9 5.7" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M12.5 3V6H9.5" stroke="#FBBF24" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="tool-name">ROTATE</span>
        <span className="tool-price mono muted">{rotation * 90}°</span>
      </button>

      <button
        className={`tool-btn danger ${activeTool === 'bulldoze' ? 'active' : ''} ${!canAffordDemo ? 'unaffordable' : ''}`}
        onClick={() => onSelectTool(activeTool === 'bulldoze' ? 'select' : 'bulldoze')}
        onMouseEnter={() => onHoverTool('bulldoze')}
        title={`Demolish Tile ($${demoCost}) — X`}
      >
        <span className="tool-key-pill">X</span>
        <ToolGlyph tool="bulldoze" />
        <span className="tool-name">DEMO</span>
        <span className={`tool-price mono ${!canAffordDemo ? 'c-alert' : ''}`}>${demoCost}</span>
      </button>
    </nav>
  );
}
