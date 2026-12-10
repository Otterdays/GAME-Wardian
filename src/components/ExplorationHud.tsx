import React from 'react';
import { Camera, Compass, Keyboard, Navigation, SkipForward, X } from 'lucide-react';
import type { CameraPreset, CameraTelemetry } from '../types/terrarium';

export interface ExplorationHudProps {
  telemetry: CameraTelemetry;
  activePreset: CameraPreset;
  onSelectLandmark: (preset: CameraPreset) => void;
  photoMode: boolean;
  onTogglePhotoMode: () => void;
  showShortcuts: boolean;
  onToggleShortcuts: () => void;
}

const LANDMARKS: CameraPreset[] = ['showcase', 'inside', 'plaza', 'tarn', 'overlook', 'tower', 'grounds'];

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: '1–7', action: 'Choose tool' },
  { keys: 'V', action: 'Step inside' },
  { keys: 'G', action: 'Toggle glass' },
  { keys: 'M', action: 'Spritz mist' },
  { keys: 'T', action: 'Auto tour' },
  { keys: 'P', action: 'Photo mode' },
  { keys: 'H', action: 'Hide dock' },
  { keys: 'F', action: 'Fullscreen' },
  { keys: 'WASD / Arrows', action: 'Pan' },
  { keys: '+ / -', action: 'Zoom' },
  { keys: '0', action: 'Reset view' },
  { keys: 'R', action: 'Rotate specimen' },
  { keys: 'Del', action: 'Remove specimen' },
  { keys: 'Ctrl+Z', action: 'Undo' },
  { keys: '?', action: 'Shortcuts' },
];

const PILL_BUTTON =
  'pointer-events-auto inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-[#c4cec4] transition-colors hover:bg-white/8 hover:text-white focus-visible:outline-2 focus-visible:outline-[#c5a25d]';

export const ExplorationHud: React.FC<ExplorationHudProps> = ({
  telemetry,
  activePreset,
  onSelectLandmark,
  photoMode,
  onTogglePhotoMode,
  showShortcuts,
  onToggleShortcuts,
}) => {
  const heading = ((Math.round(telemetry.headingDeg) % 360) + 360) % 360;
  const cardinal = CARDINALS[Math.round(heading / 45) % 8];

  // Presets outside the landmark loop (canopy, macro, side) restart it at the conservatory.
  const handleNextVista = () => {
    onSelectLandmark(LANDMARKS[(LANDMARKS.indexOf(activePreset) + 1) % LANDMARKS.length]);
  };

  return (
    <>
      {!photoMode && (
        // Sits below the top header row so it never collides with the title or quick bar.
        <div className="pointer-events-none fixed inset-x-0 top-[84px] z-10 flex justify-center px-4">
          <div className="flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl border border-[#b59457]/25 bg-[#0e1310]/90 px-3 py-1 text-xs text-[#d8d7cb] shadow-xl">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Navigation
                aria-hidden="true"
                className="h-3.5 w-3.5 text-[#c9a867]"
                // Lucide's arrow points north-east at rest.
                style={{ transform: `rotate(${heading - 45}deg)` }}
              />
              <span className="font-mono-tabular w-[4.5rem] text-[#f0dca8]">
                {cardinal} {heading}°
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Compass aria-hidden="true" className="h-3.5 w-3.5 text-[#7cc497]" />
              <span className="font-display italic text-[#f4f2ea]">{telemetry.region}</span>
            </span>
            <span className="font-mono-tabular whitespace-nowrap text-[11px] text-[#9ca797]">
              {telemetry.distance.toFixed(1)}m
            </span>
            <span className="flex items-center gap-0.5 border-l border-[#b59457]/20 pl-2">
              <button type="button" onClick={handleNextVista} title="Travel to the next landmark" className={PILL_BUTTON}>
                <SkipForward className="h-3.5 w-3.5 text-[#c9a867]" />
                <span>Next Vista</span>
              </button>
              <button type="button" onClick={onTogglePhotoMode} title="Cinematic photo mode (P)" className={PILL_BUTTON}>
                <Camera className="h-3.5 w-3.5" />
                <span>Photo (P)</span>
              </button>
              <button type="button" onClick={onToggleShortcuts} title="Keyboard shortcuts (?)" className={PILL_BUTTON}>
                <Keyboard className="h-3.5 w-3.5" />
                <span>Keys (?)</span>
              </button>
            </span>
          </div>
        </div>
      )}

      {photoMode && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
          <button
            type="button"
            onClick={onTogglePhotoMode}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#b59457]/30 bg-[#0e1310]/90 px-3.5 py-1.5 text-xs text-[#e4e1d6] opacity-35 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[#c5a25d]"
          >
            <Camera aria-hidden="true" className="h-3.5 w-3.5 text-[#c9a867]" />
            <span>Photo Mode · Press P or Esc to restore UI</span>
          </button>
        </div>
      )}

      {showShortcuts && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#050705]/70 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) onToggleShortcuts();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="shortcuts-title"
            className="studio-modal-in studio-scroll max-h-[calc(100vh-2rem)] w-full max-w-[520px] overflow-y-auto rounded-2xl border border-[#b59457]/45 bg-[#0e1310]/98 p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#b59457]/20 pb-3">
              <div>
                <span className="font-display text-[13px] italic text-[#c9a867]">Field Guide</span>
                <h2 id="shortcuts-title" className="font-display text-xl font-semibold text-[#f4f2ea]">
                  Keyboard Shortcuts
                </h2>
              </div>
              <button
                type="button"
                autoFocus
                onClick={onToggleShortcuts}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/10 bg-[#151b17] px-2.5 py-1.5 text-xs font-medium text-[#d2dbd3] transition-colors hover:border-[#b59457]/40 hover:text-white focus-visible:outline-2 focus-visible:outline-[#c5a25d]"
              >
                <X className="h-3.5 w-3.5" />
                <span>Close</span>
              </button>
            </div>
            <dl className="grid grid-cols-1 gap-x-6 pt-2 sm:grid-cols-2">
              {SHORTCUTS.map(({ keys, action }) => (
                <div key={action} className="flex items-center justify-between gap-3 border-b border-white/5 py-1.5">
                  <dt className="text-xs text-[#b2bdb1]">{action}</dt>
                  <dd className="m-0">
                    <kbd className="font-mono-tabular whitespace-nowrap rounded border border-[#b59457]/30 bg-[#17180f] px-1.5 py-0.5 text-[11px] text-[#f0dca8]">
                      {keys}
                    </kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </>
  );
};
