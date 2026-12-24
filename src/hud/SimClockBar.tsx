import { AlertTriangle, HelpCircle, Moon, Pause, Play, Sun, Volume2, VolumeX, X } from 'lucide-react';
import type { AlertItem, SimSpeed } from '../engine/types';

interface SimClockBarProps {
  speed: SimSpeed;
  day: number;
  clockMinutes: number;
  alertCount: number;
  firstAlert?: AlertItem;
  showHelp: boolean;
  muted: boolean;
  onToggleHelp: () => void;
  onToggleMute: () => void;
  onSetSpeed: (speed: SimSpeed) => void;
  onJumpToAlert: () => void;
}

function stopProp(e: React.SyntheticEvent): void {
  e.stopPropagation();
}

function formatClock12(minutes: number): { text: string; isDay: boolean } {
  const total = Math.floor(minutes) % 1440;
  const h24 = Math.floor(total / 60);
  const mm = String(total % 60).padStart(2, '0');
  const isDay = h24 >= 6 && h24 < 19;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { text: `${String(h12).padStart(2, '0')}:${mm} ${ampm}`, isDay };
}

export function SimClockBar({
  speed,
  day,
  clockMinutes,
  alertCount,
  firstAlert,
  showHelp,
  muted,
  onToggleHelp,
  onToggleMute,
  onSetSpeed,
  onJumpToAlert,
}: SimClockBarProps) {
  const { text, isDay } = formatClock12(clockMinutes);

  return (
    <div className="hud-top-right-stack" onClick={stopProp} onPointerDown={stopProp}>
      <div className="hud-panel hud-clock-bar" aria-label="Simulation Clock">
        <div className="clock-speed-group">
          <button
            className={`clock-btn ${speed === 0 ? 'active' : ''}`}
            onClick={() => onSetSpeed(speed === 0 ? 1 : 0)}
            title="Pause / Resume (Space)"
            aria-label="Pause or Resume"
          >
            {speed === 0 ? <Play size={12} /> : <Pause size={12} />}
          </button>
          {([1, 2, 5] as const).map((mult, idx) => (
            <button
              key={mult}
              className={`clock-btn ${speed === mult ? 'active' : ''}`}
              onClick={() => onSetSpeed(mult)}
              title={`Simulation Speed ${mult}x (key ${idx + 1})`}
            >
              {mult}x
            </button>
          ))}
        </div>

        <div className="clock-sep" />

        <div className="clock-time mono">
          {isDay
            ? <Sun size={13} className="c-power" aria-hidden="true" />
            : <Moon size={13} className="c-flow" aria-hidden="true" />}
          <span>D{String(day).padStart(2, '0')} - {text}</span>
        </div>

        <button
          className={`clock-help-btn ${muted ? '' : 'active-sound'}`}
          onClick={onToggleMute}
          title={muted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
          aria-label={muted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
        >
          {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
        </button>

        <button
          className={`clock-help-btn ${showHelp ? 'active' : ''}`}
          onClick={onToggleHelp}
          title="Keyboard & Camera Controls (?)"
          aria-label="Toggle Controls Help"
        >
          <HelpCircle size={13} />
        </button>
      </div>

      {showHelp && (
        <div className="hud-panel controls-help-card" role="dialog" aria-label="Controls Help">
          <div className="help-head">
            <span>CONTROLS</span>
            <button className="callout-close" onClick={onToggleHelp}>
              <X size={12} />
            </button>
          </div>
          <div className="help-list">
            <div><span className="mono help-key">WASD / Arrows</span><span>Pan Camera</span></div>
            <div><span className="mono help-key">Right-Drag</span><span>Orbit View</span></div>
            <div><span className="mono help-key">Scroll</span><span>Zoom Cursor</span></div>
            <div><span className="mono help-key">Q / E</span><span>Yaw Rotate</span></div>
            <div><span className="mono help-key">Click</span><span>Inspect Tile</span></div>
            <div><span className="mono help-key">4–8 / Tab</span><span>Tools / Infra</span></div>
            <div><span className="mono help-key">R / X</span><span>Rotate / Demo</span></div>
            <div><span className="mono help-key">Space / 1–3</span><span>Pause / Speed</span></div>
            <div><span className="mono help-key">V / F</span><span>Lens / Reset Cam</span></div>
          </div>
        </div>
      )}

      {alertCount > 0 && (
        <button
          className="hud-alert-pill"
          onClick={onJumpToAlert}
          title={firstAlert?.label ?? 'Click to focus alert'}
        >
          <AlertTriangle size={12} />
          <span className="mono">{alertCount}</span>
          <span>{alertCount === 1 ? 'Alert' : 'Alerts'}</span>
        </button>
      )}
    </div>
  );
}
