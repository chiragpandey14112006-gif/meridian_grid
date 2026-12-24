import { AlertTriangle, Moon, Pause, Play, Sun } from 'lucide-react';
import type { AlertItem, SimSpeed } from '../engine/types';

interface SimClockBarProps {
  speed: SimSpeed;
  day: number;
  clockMinutes: number;
  alertCount: number;
  firstAlert?: AlertItem;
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
      </div>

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
