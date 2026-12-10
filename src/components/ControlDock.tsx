import React from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  CloudFog,
  CloudRain,
  Droplets,
  Eye,
  EyeOff,
  Flower2,
  Gem,
  Orbit,
  Pause,
  MousePointer2,
  Mountain,
  RotateCcw,
  RotateCw,
  Shuffle,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Sprout,
  Sun,
  Trash2,
  Trees,
  Undo2,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import {
  SPECIMEN_LABELS,
  VARIANT_NAMES,
  type AtmosphereState,
  type CameraPreset,
  type RenderQuality,
  type SpecimenData,
  type SpecimenType,
  type TerrariumPresetId,
  type ToolMode,
  type VisualSettings,
} from '../types/terrarium';

export type DockTab = 'arrange' | 'atmosphere' | 'view' | 'visual';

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
  onLoadPreset: (preset: TerrariumPresetId) => void;
  atmosphere: AtmosphereState;
  onAtmosphereChange: (patch: Partial<AtmosphereState>) => void;
  visualSettings: VisualSettings;
  onVisualSettingsChange: (patch: Partial<VisualSettings>) => void;
  onResetVisualSettings: () => void;
  onSpritzMist: () => void;
  cameraPreset: CameraPreset;
  onCameraPreset: (preset: CameraPreset) => void;
  zoomLevel: number;
  onZoomChange: (normalizedZoom: number) => void;
  glassVisible: boolean;
  onToggleGlass: () => void;
  onSnapshot: () => void;
  specimenCount: number;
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

// Lucide has no mushroom glyph; this follows its 24px stroke conventions.
const MushroomIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <path d="M3 11a9 8 0 0 1 18 0 1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z" />
    <path d="M10 12c0 3-1 5-1 7a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2c0-2-1-4-1-7" />
  </svg>
);

const TOOL_ITEMS: {
  id: ToolMode;
  label: string;
  hotkey: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'inspect', label: 'Select', hotkey: '1', icon: MousePointer2 },
  { id: 'fern', label: 'Fern', hotkey: '2', icon: Flower2 },
  { id: 'moss', label: 'Moss', hotkey: '3', icon: Sprout },
  { id: 'stone', label: 'Stone', hotkey: '4', icon: Mountain },
  { id: 'driftwood', label: 'Driftwood', hotkey: '5', icon: Trees },
  { id: 'mushroom', label: 'Mushroom', hotkey: '6', icon: MushroomIcon },
  { id: 'crystal', label: 'Crystal', hotkey: '7', icon: Gem },
];

const PRESET_BUTTONS: { id: TerrariumPresetId; label: string }[] = [
  { id: 'starter', label: 'Woodland' },
  { id: 'zen', label: 'Moss & Slate' },
  { id: 'midnight', label: 'Midnight Grotto' },
  { id: 'crystal', label: 'Crystal' },
  { id: 'empty', label: 'Clear' },
];

const CAMERA_ROWS: { title: string; items: { id: CameraPreset; label: string }[] }[] = [
  {
    title: 'Vessel & Studio',
    items: [
      { id: 'showcase', label: 'Conservatory' },
      { id: 'inside', label: 'Step Inside' },
      { id: 'canopy', label: 'Top Canopy' },
      { id: 'macro', label: 'Macro Close' },
      { id: 'side', label: 'Profile' },
    ],
  },
  {
    title: 'Sanctuary & Mountains',
    items: [
      { id: 'grounds', label: 'Valley Grounds' },
      { id: 'plaza', label: 'Crossroads Plaza' },
      { id: 'tarn', label: 'Moonlit Tarn' },
      { id: 'overlook', label: 'North Overlook' },
      { id: 'tower', label: 'Watchtower' },
    ],
  },
];

const SUNLIGHT_PRESETS = [
  { label: 'Dawn', h: 6.5, match: (h: number) => h >= 5.5 && h < 8.5 },
  { label: 'Noon', h: 12.5, match: (h: number) => h >= 8.5 && h < 15.5 },
  { label: 'Golden', h: 17.25, match: (h: number) => h >= 15.5 && h < 19.5 },
  { label: 'Night', h: 22.5, match: (h: number) => h >= 19.5 || h < 5.5 },
];

const QUALITY_OPTIONS: { id: RenderQuality; label: string }[] = [
  { id: 'balanced', label: 'Balanced' },
  { id: 'auto', label: 'Auto' },
  { id: 'crisp', label: 'Crisp' },
];

function toggleClass(on: boolean): string {
  return `rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d] ${
    on ? 'bg-[#1f3b2c] text-[#cce6d4]' : 'bg-[#151b17] text-[#849285] hover:text-white'
  }`;
}

function formatSnowLabel(v: number): string {
  if (v <= 0.02) return 'Off';
  if (v < 0.55) return 'Dusting';
  if (v < 1.0) return 'Light';
  return 'Flurry';
}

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
  visualSettings,
  onVisualSettingsChange,
  onResetVisualSettings,
  onSpritzMist,
  cameraPreset,
  onCameraPreset,
  zoomLevel,
  onZoomChange,
  glassVisible,
  onToggleGlass,
  onSnapshot,
  specimenCount,
}) => {
  const activePlacementType: SpecimenType | null = toolMode !== 'inspect' ? toolMode : null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex flex-col items-center px-16 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] sm:px-20"
      style={{
        transform: collapsed ? 'translateY(calc(100% + 22px))' : 'translateY(0px)',
      }}
    >
      {/* Collapse / Expand Handle centered cleanly above dock */}
      <div className="mb-1.5 flex justify-center">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Show Studio Controls (H)' : 'Hide Controls (H)'}
          title={collapsed ? 'Show Studio Controls (H)' : 'Hide Controls (H)'}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-md border border-[#b59457]/30 bg-[#0e1310]/96 px-3 py-1 text-xs font-medium text-[#e4e1d6] shadow-lg transition-colors hover:border-[#c5a25d]/55 hover:text-white focus-visible:outline-2 focus-visible:outline-[#c5a25d] whitespace-nowrap shrink-0"
          style={{
            transform: collapsed ? 'translateY(-40px)' : 'translateY(0px)',
          }}
        >
          {collapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5 text-[#c9a867]" />
              <span>Show Studio</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5 text-[#a9a594]" />
              <span>Hide Controls</span>
            </>
          )}
        </button>
      </div>

      {/* Main Dock Container — strictly centered via flex parent, zero transform clipping */}
      <div className="pointer-events-auto w-full max-w-[880px] rounded-xl border border-[#b59457]/25 bg-[#0e1310]/95 px-4 py-3 shadow-2xl">
        {/* Top Row: Segmented Tabs + Quick Studio Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#b59457]/15 pb-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/6 bg-[#090c0a] p-1">
            {(
              [
                { id: 'arrange', label: 'Arrange' },
                { id: 'atmosphere', label: 'Atmosphere' },
                { id: 'view', label: 'Camera & Case' },
                { id: 'visual', label: 'Visuals' },
              ] as { id: DockTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d] ${
                  activeTab === tab.id
                    ? 'bg-[#23382b] text-[#f4f2ea]'
                    : 'text-[#9aa89b] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onSpritzMist}
              title="Spritz refreshing mist inside the glass (M)"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#6db78b]/30 bg-[#15241c] px-2.5 py-1.5 text-xs font-medium text-[#cbead7] transition-colors hover:border-[#7cc497]/55 hover:bg-[#1c3025] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d]"
            >
              <Droplets className="h-3.5 w-3.5 text-[#7cc497]" />
              <span>Spritz Mist</span>
            </button>
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo last placement or edit (Ctrl+Z)"
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#151b17] px-2.5 py-1.5 text-xs font-medium text-[#d2dbd3] transition-colors hover:border-[#b59457]/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d]"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={onToggleGlass}
              title="Toggle upper glass dome for unobstructed planting (G)"
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d] ${
                glassVisible
                  ? 'border-white/10 bg-[#151b17] text-[#d2dbd3] hover:border-[#b59457]/40 hover:text-white'
                  : 'border-[#c5a25d]/45 bg-[#272217] text-[#f0dfba]'
              }`}
            >
              {glassVisible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-[#dfba70]" />}
              <span>{glassVisible ? 'Glass Closed' : 'Glass Open'}</span>
            </button>
            <button
              type="button"
              onClick={onSnapshot}
              title="Save PNG snapshot"
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#151b17] px-2.5 py-1.5 text-xs font-medium text-[#d2dbd3] transition-colors hover:border-[#b59457]/40 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d]"
            >
              <Camera className="h-3.5 w-3.5 text-[#c9a867]" />
              <span className="hidden sm:inline">Snapshot</span>
            </button>
          </div>
        </div>

        {/* Tab Body */}
        <div className="studio-scroll max-h-[46vh] overflow-y-auto pt-3">
          {activeTab === 'arrange' && (
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {TOOL_ITEMS.map(({ id, label, hotkey, icon: Icon }) => {
                    const active = toolMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onToolModeChange(id)}
                        title={`${label} (${hotkey})`}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d] ${
                          active
                            ? 'border-[#6db78b]/50 bg-[#1f3628] text-[#f4f2ea]'
                            : 'border-white/10 bg-[#151b17] text-[#b4c0b5] hover:border-[#b59457]/35 hover:text-white'
                        }`}
                      >
                        <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#87d4a3]' : ''}`} />
                        <span>{label}</span>
                        <span className="font-mono-tabular hidden text-[10px] opacity-50 sm:inline">
                          {hotkey}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1 text-xs">
                  <span className="mr-1 text-xs text-[#9ca797]">Presets:</span>
                  {PRESET_BUTTONS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onLoadPreset(preset.id)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d] ${
                        preset.id === 'empty'
                          ? 'text-[#c09898] hover:bg-red-950/40 hover:text-red-200'
                          : 'text-[#a9b6aa] hover:bg-white/6 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {activePlacementType ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/6 bg-[#090c0a] px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-xs text-[#9ca797]">
                      {SPECIMEN_LABELS[activePlacementType]} style:
                    </span>
                    {VARIANT_NAMES[activePlacementType].map((vName, idx) => (
                      <button
                        key={vName}
                        type="button"
                        onClick={() => onVariantChange(idx)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d] ${
                          activeVariant === idx
                            ? 'bg-[#253c2e] text-[#f4f2ea]'
                            : 'text-[#9aa89b] hover:text-white'
                        }`}
                      >
                        {vName}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs text-[#839184]">
                    Click soil inside vessel to plant · Esc to cancel
                  </span>
                </div>
              ) : selectedSpecimen ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#b59457]/20 bg-[#090c0a] px-3 py-2">
                  <div className="flex items-center gap-2 text-xs text-[#d6dfd7]">
                    <span className="font-medium text-[#f2e8cf]">
                      {VARIANT_NAMES[selectedSpecimen.type][selectedSpecimen.variant]}
                    </span>
                    <span aria-hidden="true" className="text-[#b59457]/45">
                      ·
                    </span>
                    <span className="text-[#8d9b8e]">Drag on soil to reposition</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onCycleSelectedVariant}
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#151b17] px-2.5 py-1 text-xs font-medium text-[#d2dbd3] hover:border-[#b59457]/40 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d]"
                    >
                      <Shuffle className="h-3 w-3 text-[#c9a867]" />
                      <span>Variant</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRotateSelected(-Math.PI / 8)}
                      aria-label="Rotate Left"
                      title="Rotate left"
                      className="inline-flex items-center rounded-md border border-white/10 bg-[#151b17] p-1.5 text-[#d2dbd3] hover:border-[#b59457]/40 hover:text-white focus-visible:outline-2 focus-visible:outline-[#c5a25d]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRotateSelected(Math.PI / 8)}
                      aria-label="Rotate Right (R)"
                      title="Rotate right (R)"
                      className="inline-flex items-center rounded-md border border-white/10 bg-[#151b17] p-1.5 text-[#d2dbd3] hover:border-[#b59457]/40 hover:text-white focus-visible:outline-2 focus-visible:outline-[#c5a25d]"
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
                      <span className="font-mono-tabular w-9 text-right text-[#efeede]">
                        {selectedSpecimen.scale.toFixed(2)}x
                      </span>
                    </label>

                    <button
                      type="button"
                      onClick={onDeleteSelected}
                      title="Remove specimen (Del)"
                      className="inline-flex items-center gap-1 rounded-md border border-red-500/25 bg-red-950/40 px-2.5 py-1 text-xs font-medium text-red-200 hover:border-red-400/50 hover:bg-red-900/50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d]"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/6 bg-[#090c0a] px-3 py-2 text-xs text-[#8d9b8e]">
                  <span>
                    <span className="font-mono-tabular text-[#cfd8cf]">{specimenCount} planted</span>
                    <span aria-hidden="true" className="mx-2 text-[#b59457]/45">·</span>
                    Click any specimen to move, rotate, or resize.
                  </span>
                  <span className="hidden text-[#748275] sm:inline">
                    Double-click plant to focus · Scroll to zoom out to woods
                  </span>
                </div>
              )}
            </div>
          )}

          {activeTab === 'atmosphere' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5 rounded-lg border border-white/6 bg-[#090c0a] px-3 py-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#efeede]">
                    <Sun className="h-3.5 w-3.5 text-[#dfba70]" />
                    <span>Sunlight</span>
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#a9b3a2]">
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
                <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5">
                  {SUNLIGHT_PRESETS.map((p) => {
                    const active = p.match(atmosphere.timeOfDay);
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => onAtmosphereChange({ timeOfDay: p.h })}
                        className={`rounded px-1.5 py-0.5 text-[11px] transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#262015] text-[#f0dca8]'
                            : 'text-[#93a394] hover:bg-white/8 hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => onAtmosphereChange({ autoCycleTime: !atmosphere.autoCycleTime })}
                    aria-pressed={Boolean(atmosphere.autoCycleTime)}
                    title={atmosphere.autoCycleTime ? 'Pause time-lapse cycle' : 'Start time-lapse day cycle'}
                    className={`inline-flex items-center gap-1 ${toggleClass(Boolean(atmosphere.autoCycleTime))}`}
                  >
                    {atmosphere.autoCycleTime ? <Pause className="h-3 w-3" /> : <Orbit className="h-3 w-3" />}
                    <span>{atmosphere.autoCycleTime ? 'Cycling' : 'Cycle'}</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 rounded-lg border border-white/6 bg-[#090c0a] px-3 py-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#efeede]">
                    <CloudFog className="h-3.5 w-3.5 text-[#7cc497]" />
                    <span>Internal Mist</span>
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#a9b3a2]">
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

              <div className="flex flex-col gap-1.5 rounded-lg border border-white/6 bg-[#090c0a] px-3 py-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#efeede]">
                    <CloudRain className="h-3.5 w-3.5 text-sky-300" />
                    <span>Gentle Rain</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-[11px] text-[#a9b3a2]">
                      {Math.round(atmosphere.rain * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => onAtmosphereChange({ soundEnabled: !atmosphere.soundEnabled })}
                      aria-label={atmosphere.soundEnabled ? 'Mute rain audio' : 'Play rain audio'}
                      title={atmosphere.soundEnabled ? 'Mute rain audio' : 'Play ambient rain sound'}
                      className={`rounded p-1 transition-colors focus-visible:outline-2 focus-visible:outline-[#c5a25d] ${
                        atmosphere.soundEnabled
                          ? 'bg-[#1f3b2c] text-[#cce6d4]'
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
                  <span>Showers &amp; wet sheen</span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'view' && (
            <div className="flex flex-col gap-2.5 rounded-lg border border-white/6 bg-[#090c0a] px-3 py-2.5">
              <div className="flex flex-col gap-1.5">
                {CAMERA_ROWS.map((row) => (
                  <div key={row.title} className="flex flex-wrap items-center gap-1.5">
                    <span className="w-full text-[11px] font-medium text-[#9ca797] md:w-36">{row.title}</span>
                    {row.items.map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => onCameraPreset(cam.id)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d] ${
                          cameraPreset === cam.id
                            ? 'bg-[#23382b] text-[#f4f2ea]'
                            : 'bg-[#151b17] text-[#9aa89b] hover:text-white'
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}
                  </div>
                ))}
                <span className="text-[11px] text-[#7e8c7f]">
                  Drag orbit · Right-drag or WASD pan · Scroll or +/- zoom · 0 reset
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 border-t border-white/6 pt-2 text-xs">
                <span className="text-[11px] font-medium text-[#9ca797]">Zoom Distance</span>
                <span className="text-[11px] text-[#7c8a7d]">Wide Valley</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={zoomLevel}
                  onChange={(e) => onZoomChange(parseFloat(e.target.value))}
                  aria-label="Camera Zoom Level"
                  className="studio-slider min-w-[140px] flex-1"
                />
                <span className="text-[11px] text-[#7c8a7d]">Ultra Macro</span>
                <span className="font-mono-tabular w-12 text-right text-[11px] text-[#d8caa4]">
                  {zoomLevel > 0.72 ? 'Macro' : zoomLevel > 0.44 ? 'Inside' : zoomLevel > 0.16 ? 'Studio' : 'Valley'}
                </span>
              </div>
            </div>
          )}

          {activeTab === 'visual' && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {/* Column 1: Render Quality, Shadows & Exposure */}
              <div className="flex flex-col gap-2 min-w-0 rounded-lg border border-white/6 bg-[#090c0a] px-3 py-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#efeede]">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[#c9a867]" />
                    <span>Render Detail</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onVisualSettingsChange({ shadows: !visualSettings.shadows })}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      visualSettings.shadows
                        ? 'bg-[#1f3b2c] text-[#cce6d4]'
                        : 'bg-[#151b17] text-[#849285] hover:text-white'
                    }`}
                  >
                    {visualSettings.shadows ? 'Shadows On' : 'Shadows Off'}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1 rounded-md border border-white/6 bg-[#0e1310] p-0.5">
                  {QUALITY_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onVisualSettingsChange({ renderScale: opt.id })}
                      className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        visualSettings.renderScale === opt.id
                          ? 'bg-[#23382b] text-[#f4f2ea]'
                          : 'text-[#8d9b8e] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 pt-0.5 text-xs">
                  <span className="text-[11px] text-[#9ca797]">Exposure</span>
                  <input
                    type="range"
                    min={0.75}
                    max={1.45}
                    step={0.02}
                    value={visualSettings.exposure}
                    onChange={(e) => onVisualSettingsChange({ exposure: parseFloat(e.target.value) })}
                    className="studio-slider min-w-0 flex-1"
                  />
                  <span className="font-mono-tabular w-9 text-right text-[11px] text-[#efeede]">
                    {visualSettings.exposure.toFixed(2)}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onVisualSettingsChange({ bloom: !visualSettings.bloom })}
                    aria-pressed={visualSettings.bloom}
                    className={toggleClass(visualSettings.bloom)}
                  >
                    {visualSettings.bloom ? 'Bloom On' : 'Bloom Off'}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={visualSettings.bloomStrength}
                    disabled={!visualSettings.bloom}
                    onChange={(e) => onVisualSettingsChange({ bloomStrength: parseFloat(e.target.value) })}
                    aria-label="Bloom intensity"
                    className="studio-slider min-w-0 flex-1 disabled:opacity-40"
                  />
                  <span className="font-mono-tabular w-9 text-right text-[11px] text-[#efeede]">
                    {visualSettings.bloomStrength.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Column 2: Outer Snow, Stars & Fireflies */}
              <div className="flex flex-col gap-2 min-w-0 rounded-lg border border-white/6 bg-[#090c0a] px-3 py-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#efeede]">
                    <Snowflake className="h-3.5 w-3.5 text-sky-200" />
                    <span>Outer Snow</span>
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#a9b3a2]">
                    {formatSnowLabel(visualSettings.snowIntensity)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={visualSettings.snowIntensity}
                  onChange={(e) => onVisualSettingsChange({ snowIntensity: parseFloat(e.target.value) })}
                  className="studio-slider w-full"
                />

                <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#9ca797]">
                    <Sparkles className="h-3 w-3 text-[#dfba70]" />
                    <span>Stars</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.05}
                    value={visualSettings.starBrightness}
                    onChange={(e) => onVisualSettingsChange({ starBrightness: parseFloat(e.target.value) })}
                    className="studio-slider min-w-0 flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => onVisualSettingsChange({ fireflies: !visualSettings.fireflies })}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      visualSettings.fireflies
                        ? 'bg-[#262015] text-[#f0dca8]'
                        : 'bg-[#151b17] text-[#849285] hover:text-white'
                    }`}
                  >
                    {visualSettings.fireflies ? 'Fireflies' : 'No Spores'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onVisualSettingsChange({ aurora: !visualSettings.aurora })}
                    aria-pressed={visualSettings.aurora}
                    className={toggleClass(visualSettings.aurora)}
                  >
                    {visualSettings.aurora ? 'Aurora On' : 'Aurora Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onVisualSettingsChange({ wildlife: !visualSettings.wildlife })}
                    aria-pressed={visualSettings.wildlife}
                    className={toggleClass(visualSettings.wildlife)}
                  >
                    {visualSettings.wildlife ? 'Wildlife On' : 'Wildlife Off'}
                  </button>
                </div>
              </div>

              {/* Column 3: Breeze Sway, Glass Sheen & Reset */}
              <div className="flex flex-col gap-2 min-w-0 rounded-lg border border-white/6 bg-[#090c0a] px-3 py-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#efeede]">
                    <Wind className="h-3.5 w-3.5 text-[#7cc497]" />
                    <span>Breeze Sway</span>
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#a9b3a2]">
                    {visualSettings.windSway <= 0.02 ? 'Calm' : `${Math.round(visualSettings.windSway * 100)}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={visualSettings.windSway}
                  onChange={(e) => onVisualSettingsChange({ windSway: parseFloat(e.target.value) })}
                  className="studio-slider w-full"
                />

                <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
                  <span className="text-[11px] text-[#9ca797] whitespace-nowrap">Glass</span>
                  <input
                    type="range"
                    min={0.3}
                    max={1.5}
                    step={0.05}
                    value={visualSettings.glassSheen}
                    onChange={(e) => onVisualSettingsChange({ glassSheen: parseFloat(e.target.value) })}
                    className="studio-slider min-w-0 flex-1"
                  />
                  <button
                    type="button"
                    onClick={onResetVisualSettings}
                    className="rounded px-2 py-0.5 text-[11px] font-medium text-[#a9b6aa] transition-colors hover:bg-white/8 hover:text-white whitespace-nowrap shrink-0"
                  >
                    Reset
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[11px] text-[#9ca797] whitespace-nowrap">Valley Fog</span>
                  <input
                    type="range"
                    min={0.2}
                    max={2}
                    step={0.05}
                    value={visualSettings.fogDensity}
                    onChange={(e) => onVisualSettingsChange({ fogDensity: parseFloat(e.target.value) })}
                    aria-label="Valley fog density"
                    className="studio-slider min-w-0 flex-1"
                  />
                  <span className="font-mono-tabular w-9 text-right text-[11px] text-[#efeede]">
                    {visualSettings.fogDensity.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
