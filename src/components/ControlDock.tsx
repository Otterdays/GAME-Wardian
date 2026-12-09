import React from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  CloudFog,
  CloudRain,
  Eye,
  EyeOff,
  Flower2,
  MousePointer2,
  Mountain,
  RotateCcw,
  RotateCw,
  Shuffle,
  Sprout,
  Sun,
  Trash2,
  Trees,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  SPECIMEN_LABELS,
  VARIANT_NAMES,
  type AtmosphereState,
  type CameraPreset,
  type SpecimenData,
  type SpecimenType,
  type ToolMode,
} from '../types/terrarium';

export type DockTab = 'arrange' | 'atmosphere' | 'view';

interface ControlDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeTab: DockTab;
  onTabChange: (tab: DockTab) => void;
  toolMode: ToolMode;
  onToolModeChange: (mode: ToolMode) => void;
  activeVariant: number;
  onVariantChange: (v: number) => void;
  selectedSpecimen: SpecimenData | null;
  onRotateSelected: (deltaRad: number) => void;
  onScaleSelected: (scale: number) => void;
  onCycleSelectedVariant: () => void;
  onDeleteSelected: () => void;
  onUndo: () => void;
  canUndo: boolean;
  onLoadPreset: (preset: 'starter' | 'zen' | 'empty') => void;
  atmosphere: AtmosphereState;
  onAtmosphereChange: (patch: Partial<AtmosphereState>) => void;
  cameraPreset: CameraPreset;
  onCameraPreset: (preset: CameraPreset) => void;
  glassVisible: boolean;
  onToggleGlass: () => void;
  onSnapshot: () => void;
}

export function formatTimeLabel(hours: number): string {
  const h = ((hours % 24) + 24) % 24;
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  const period =
    h < 5.5
      ? 'Night'
      : h < 7.8
        ? 'Dawn'
        : h < 11.5
          ? 'Morning'
          : h < 15.5
            ? 'Daylight'
            : h < 18.8
              ? 'Golden Hour'
              : h < 21.0
                ? 'Twilight'
                : 'Night';
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · ${period}`;
}

const TOOL_ITEMS: { id: ToolMode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'inspect', label: 'Select', icon: MousePointer2 },
  { id: 'fern', label: 'Fern', icon: Flower2 },
  { id: 'moss', label: 'Moss', icon: Sprout },
  { id: 'stone', label: 'Stone', icon: Mountain },
  { id: 'driftwood', label: 'Driftwood', icon: Trees },
];

export const ControlDock: React.FC<ControlDockProps> = ({
  collapsed,
  onToggleCollapse,
  activeTab,
  onTabChange,
  toolMode,
  onToolModeChange,
  activeVariant,
  onVariantChange,
  selectedSpecimen,
  onRotateSelected,
  onScaleSelected,
  onCycleSelectedVariant,
  onDeleteSelected,
  onUndo,
  canUndo,
  onLoadPreset,
  atmosphere,
  onAtmosphereChange,
  cameraPreset,
  onCameraPreset,
  glassVisible,
  onToggleGlass,
  onSnapshot,
}) => {
  const activePlacementType: SpecimenType | null = toolMode !== 'inspect' ? toolMode : null;

  return (
    <div
      className="pointer-events-none fixed bottom-5 left-1/2 z-20 w-[min(860px,94vw)] -translate-x-1/2 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
      style={{
        transform: collapsed ? 'translate(-50%, calc(100% + 22px))' : 'translate(-50%, 0)',
      }}
    >
      {/* Collapse / Expand Handle attached cleanly to top edge */}
      <div className="mb-1.5 flex justify-center">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Show Controls' : 'Hide Controls'}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-[#131714]/95 px-3 py-1 text-xs font-medium text-[#d8e0d8] transition-colors hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400 whitespace-nowrap"
          style={{
            transform: collapsed ? 'translateY(-38px)' : 'translateY(0)',
          }}
        >
          {collapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5 text-emerald-400" />
              <span>Show Studio</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5 text-[#9aa89b]" />
              <span>Hide Controls</span>
            </>
          )}
        </button>
      </div>

      {/* Main Dock Container (solid/rgba dark botanical slate, no backdrop-filter over WebGL) */}
      <div className="pointer-events-auto rounded-xl border border-white/12 bg-[#131714]/94 px-4 py-3 shadow-2xl">
        {/* Top Row: Segmented Tabs + Quick Undo/Glass/Snapshot */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-2.5">
          <div className="flex items-center gap-1 rounded-lg bg-[#0c0f0d] p-1">
            {(
              [
                { id: 'arrange', label: 'Arrange' },
                { id: 'atmosphere', label: 'Atmosphere' },
                { id: 'view', label: 'Camera & Case' },
              ] as { id: DockTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                  activeTab === tab.id
                    ? 'bg-[#263329] text-[#f2f6f2]'
                    : 'text-[#9aa89b] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo last placement or edit"
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#1a201c] px-2.5 py-1.5 text-xs font-medium text-[#d2dbd3] transition-colors hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={onToggleGlass}
              title="Toggle upper glass dome for unobstructed planting"
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                glassVisible
                  ? 'border-white/10 bg-[#1a201c] text-[#d2dbd3] hover:border-white/25 hover:text-white'
                  : 'border-emerald-500/40 bg-emerald-950/70 text-emerald-200'
              }`}
            >
              {glassVisible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span>{glassVisible ? 'Glass Closed' : 'Glass Open'}</span>
            </button>
            <button
              type="button"
              onClick={onSnapshot}
              title="Save PNG snapshot"
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#1a201c] px-2.5 py-1.5 text-xs font-medium text-[#d2dbd3] transition-colors hover:border-white/25 hover:text-white whitespace-nowrap shrink-0"
            >
              <Camera className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Snapshot</span>
            </button>
          </div>
        </div>

        {/* Tab Body */}
        <div className="pt-3">
          {activeTab === 'arrange' && (
            <div className="flex flex-col gap-2.5">
              {/* Tool Palette */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {TOOL_ITEMS.map(({ id, label, icon: Icon }) => {
                    const active = toolMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onToolModeChange(id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                          active
                            ? 'border-emerald-500/50 bg-[#233829] text-[#eff7f0]'
                            : 'border-white/10 bg-[#191e1a] text-[#b4c0b5] hover:border-white/20 hover:text-white'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Preset Actions */}
                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => onLoadPreset('starter')}
                    className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[#a9b6aa] transition-colors hover:bg-white/6 hover:text-white whitespace-nowrap shrink-0"
                  >
                    Woodland Preset
                  </button>
                  <button
                    type="button"
                    onClick={() => onLoadPreset('zen')}
                    className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[#a9b6aa] transition-colors hover:bg-white/6 hover:text-white whitespace-nowrap shrink-0"
                  >
                    Moss & Slate
                  </button>
                  <button
                    type="button"
                    onClick={() => onLoadPreset('empty')}
                    className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[#b99595] transition-colors hover:bg-red-950/40 hover:text-red-200 whitespace-nowrap shrink-0"
                  >
                    Clear Soil
                  </button>
                </div>
              </div>

              {/* Contextual Sub-Bar: Variant Picker OR Selected Specimen Editor */}
              {activePlacementType ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0d100e] px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <span className="mr-1 text-xs text-[#8f9d90]">
                      {SPECIMEN_LABELS[activePlacementType]} style:
                    </span>
                    {VARIANT_NAMES[activePlacementType].map((vName, idx) => (
                      <button
                        key={vName}
                        type="button"
                        onClick={() => onVariantChange(idx)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          activeVariant === idx
                            ? 'bg-[#2a3f30] text-white'
                            : 'text-[#9aa89b] hover:text-white'
                        }`}
                      >
                        {vName}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs text-[#7f8d80]">
                    Click soil inside vessel to place
                  </span>
                </div>
              ) : selectedSpecimen ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#0d100e] px-3 py-2">
                  <div className="flex items-center gap-2 text-xs text-[#d6dfd7]">
                    <span className="font-medium text-white">
                      {VARIANT_NAMES[selectedSpecimen.type][selectedSpecimen.variant]}
                    </span>
                    <span aria-hidden="true" className="text-white/25">
                      ·
                    </span>
                    <span className="text-[#8d9b8e]">Drag on soil to reposition</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onCycleSelectedVariant}
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#191f1b] px-2.5 py-1 text-xs font-medium text-[#d2dbd3] hover:border-white/25 hover:text-white whitespace-nowrap"
                    >
                      <Shuffle className="h-3 w-3" />
                      <span>Variant</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRotateSelected(-Math.PI / 8)}
                      aria-label="Rotate Left"
                      className="inline-flex items-center rounded-md border border-white/10 bg-[#191f1b] p-1.5 text-[#d2dbd3] hover:border-white/25 hover:text-white"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRotateSelected(Math.PI / 8)}
                      aria-label="Rotate Right"
                      className="inline-flex items-center rounded-md border border-white/10 bg-[#191f1b] p-1.5 text-[#d2dbd3] hover:border-white/25 hover:text-white"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>

                    <label className="flex items-center gap-2 text-xs text-[#a9b6aa]">
                      <span>Scale</span>
                      <input
                        type="range"
                        min={0.65}
                        max={1.65}
                        step={0.05}
                        value={selectedSpecimen.scale}
                        onChange={(e) => onScaleSelected(parseFloat(e.target.value))}
                        className="studio-slider w-20"
                      />
                      <span className="font-mono-tabular w-9 text-right text-[#d8e0d8]">
                        {selectedSpecimen.scale.toFixed(2)}x
                      </span>
                    </label>

                    <button
                      type="button"
                      onClick={onDeleteSelected}
                      className="inline-flex items-center gap-1 rounded-md border border-red-500/25 bg-red-950/40 px-2.5 py-1 text-xs font-medium text-red-200 hover:border-red-400/50 hover:bg-red-900/50 whitespace-nowrap"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between rounded-lg bg-[#0d100e] px-3 py-2 text-xs text-[#8c9a8d]">
                  <span>Click any fern, moss, stone, or driftwood to move, rotate, or resize.</span>
                  <span className="hidden sm:inline text-[#728073]">Drag background to orbit · Scroll to zoom</span>
                </div>
              )}
            </div>
          )}

          {activeTab === 'atmosphere' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {/* Time-of-Day Sunlight */}
              <div className="flex flex-col gap-1.5 rounded-lg bg-[#0d100e] px-3 py-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#e4ebe4]">
                    <Sun className="h-3.5 w-3.5 text-amber-300" />
                    <span>Sunlight</span>
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#9fb0a0]">
                    {formatTimeLabel(atmosphere.timeOfDay)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={24}
                  step={0.1}
                  value={atmosphere.timeOfDay}
                  onChange={(e) => onAtmosphereChange({ timeOfDay: parseFloat(e.target.value) })}
                  className="studio-slider w-full"
                />
                <div className="flex items-center justify-between gap-1 pt-0.5">
                  {[
                    { label: 'Dawn', h: 6.5 },
                    { label: 'Noon', h: 12.5 },
                    { label: 'Golden', h: 17.25 },
                    { label: 'Night', h: 22.5 },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => onAtmosphereChange({ timeOfDay: p.h })}
                      className="rounded px-1.5 py-0.5 text-[11px] text-[#93a394] transition-colors hover:bg-white/8 hover:text-white"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Internal Mist */}
              <div className="flex flex-col gap-1.5 rounded-lg bg-[#0d100e] px-3 py-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#e4ebe4]">
                    <CloudFog className="h-3.5 w-3.5 text-emerald-300" />
                    <span>Internal Mist</span>
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#9fb0a0]">
                    {Math.round(atmosphere.mist * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={atmosphere.mist}
                  onChange={(e) => onAtmosphereChange({ mist: parseFloat(e.target.value) })}
                  className="studio-slider w-full"
                />
                <div className="flex items-center justify-between text-[11px] text-[#7c8a7d]">
                  <span>Clear glass</span>
                  <span>Dense vapor</span>
                </div>
              </div>

              {/* Gentle Rain & Audio */}
              <div className="flex flex-col gap-1.5 rounded-lg bg-[#0d100e] px-3 py-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#e4ebe4]">
                    <CloudRain className="h-3.5 w-3.5 text-sky-300" />
                    <span>Gentle Rain</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-[11px] text-[#9fb0a0]">
                      {Math.round(atmosphere.rain * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => onAtmosphereChange({ soundEnabled: !atmosphere.soundEnabled })}
                      aria-label={atmosphere.soundEnabled ? 'Mute rain audio' : 'Play rain audio'}
                      title={atmosphere.soundEnabled ? 'Mute rain audio' : 'Play ambient rain sound'}
                      className={`rounded p-1 transition-colors ${
                        atmosphere.soundEnabled
                          ? 'bg-emerald-900/70 text-emerald-200'
                          : 'text-[#849285] hover:text-white'
                      }`}
                    >
                      {atmosphere.soundEnabled ? (
                        <Volume2 className="h-3.5 w-3.5" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={atmosphere.rain}
                  onChange={(e) => onAtmosphereChange({ rain: parseFloat(e.target.value) })}
                  className="studio-slider w-full"
                />
                <div className="flex items-center justify-between text-[11px] text-[#7c8a7d]">
                  <span>Dry</span>
                  <span>Showers & wet sheen</span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'view' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#0d100e] px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1.5 text-xs text-[#8f9d90]">Camera Angle:</span>
                {(
                  [
                    { id: 'showcase', label: 'Showcase' },
                    { id: 'canopy', label: 'Top Canopy' },
                    { id: 'macro', label: 'Macro Close' },
                    { id: 'side', label: 'Profile' },
                  ] as { id: CameraPreset; label: string }[]
                ).map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => onCameraPreset(cam.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      cameraPreset === cam.id
                        ? 'bg-[#2a3f30] text-white'
                        : 'bg-[#171c18] text-[#9aa89b] hover:text-white'
                    }`}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>
              <span className="text-xs text-[#7e8c7f]">
                Press H to toggle controls · R to rotate selected
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
