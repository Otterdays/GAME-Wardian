import { Check, Compass, Eye, Home, Maximize2, Minimize2, Pause, Play, RotateCcw, Volume2, VolumeX, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ControlDock, formatTimeLabel, type DockTab } from './components/ControlDock';
import { ExplorationHud } from './components/ExplorationHud';
import { MainMenu } from './components/MainMenu';
import { DEFAULT_ATMOSPHERE, getPresetSpecimens, STARTER_SPECIMENS } from './three/presets';
import { TerrariumEngine } from './three/TerrariumEngine';
import {
  DEFAULT_VISUAL_SETTINGS,
  type AtmosphereState,
  type CameraPreset,
  type CameraTelemetry,
  type SpecimenData,
  type SpecimenType,
  type TerrariumPresetId,
  type ToolMode,
  type VisualSettings,
} from './types/terrarium';

const STORAGE_KEY = 'wardian_terrarium_studio_v3';

interface SavedStudio {
  specimens: SpecimenData[];
  atmosphere: AtmosphereState;
  visualSettings: VisualSettings;
  hasCustomSave: boolean;
}

function loadSavedState(): SavedStudio {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        specimens: STARTER_SPECIMENS,
        atmosphere: DEFAULT_ATMOSPHERE,
        visualSettings: DEFAULT_VISUAL_SETTINGS,
        hasCustomSave: false,
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedStudio>;
    if (Array.isArray(parsed.specimens) && parsed.atmosphere) {
      return {
        specimens: parsed.specimens,
        atmosphere: { ...DEFAULT_ATMOSPHERE, ...parsed.atmosphere, soundEnabled: false },
        visualSettings: { ...DEFAULT_VISUAL_SETTINGS, ...(parsed.visualSettings ?? {}) },
        hasCustomSave: true,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    specimens: STARTER_SPECIMENS,
    atmosphere: DEFAULT_ATMOSPHERE,
    visualSettings: DEFAULT_VISUAL_SETTINGS,
    hasCustomSave: false,
  };
}

export default function App() {
  const initial = useMemo(() => loadSavedState(), []);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TerrariumEngine | null>(null);
  const snapshotTimerRef = useRef<number | null>(null);

  const [inMenu, setInMenu] = useState<boolean>(true);
  const [specimens, setSpecimens] = useState<SpecimenData[]>(initial.specimens);
  const [history, setHistory] = useState<SpecimenData[][]>([]);
  const [atmosphere, setAtmosphere] = useState<AtmosphereState>(initial.atmosphere);
  const [visualSettings, setVisualSettings] = useState<VisualSettings>(initial.visualSettings);
  const [toolMode, setToolMode] = useState<ToolMode>('inspect');
  const [activeVariant, setActiveVariant] = useState<number>(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DockTab>('arrange');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('showcase');
  const [isInsideGlass, setIsInsideGlass] = useState<boolean>(false);
  const [glassVisible, setGlassVisible] = useState<boolean>(true);
  const [autoTour, setAutoTour] = useState<boolean>(false);
  const [zoomLevel, setZoomLevel] = useState<number>(0.29);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [snapshotSaved, setSnapshotSaved] = useState<boolean>(false);
  const [webglError, setWebglError] = useState<boolean>(false);
  const [photoMode, setPhotoMode] = useState<boolean>(false);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [telemetry, setTelemetry] = useState<CameraTelemetry>({
    region: 'Conservatory',
    headingDeg: 0,
    distance: 19.6,
    x: 12.8,
    z: 14.8,
  });

  const specimensRef = useRef(specimens);
  specimensRef.current = specimens;

  const pushHistory = useCallback((prev: SpecimenData[]) => {
    setHistory((h) => [...h.slice(-19), prev]);
  }, []);

  const handlePlaceSpecimen = useCallback(
    (type: SpecimenType, variant: number, x: number, z: number) => {
      const seed = Math.floor(Math.random() * 90000) + 100;
      const newSpecimen: SpecimenData = {
        id: `sp-${Date.now().toString(36)}-${Math.floor(Math.random() * 999)}`,
        type,
        variant,
        x,
        z,
        rotationY: Math.random() * Math.PI * 2,
        scale: 0.92 + Math.random() * 0.24,
        seed,
      };
      setSpecimens((prev) => {
        pushHistory(prev);
        return [...prev, newSpecimen];
      });
      setSelectedId(newSpecimen.id);
    },
    [pushHistory],
  );

  const dragSnapshotRef = useRef<SpecimenData[] | null>(null);

  const handleMoveSpecimen = useCallback(
    (id: string, x: number, z: number, commit: boolean) => {
      if (!dragSnapshotRef.current) {
        dragSnapshotRef.current = specimensRef.current;
      }
      if (commit) {
        if (dragSnapshotRef.current) {
          pushHistory(dragSnapshotRef.current);
          dragSnapshotRef.current = null;
        }
        setSpecimens((prev) => prev.map((item) => (item.id === id ? { ...item, x, z } : item)));
      }
    },
    [pushHistory],
  );

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    let engine: TerrariumEngine;
    try {
      engine = new TerrariumEngine(mount, {
        onSelectSpecimen: (id) => {
          setSelectedId(id);
        },
        onPlaceSpecimen: handlePlaceSpecimen,
        onMoveSpecimen: handleMoveSpecimen,
        onHoverTerrain: () => {},
        onInsideStateChange: (inside) => {
          setIsInsideGlass(inside);
        },
        onZoomChange: (normalized) => {
          setZoomLevel(normalized);
        },
        onTelemetryChange: (next) => {
          setTelemetry(next);
        },
        onTimeOfDayTick: (timeOfDay) => {
          setAtmosphere((prev) => ({ ...prev, timeOfDay }));
        },
      });
    } catch {
      setWebglError(true);
      return;
    }

    engineRef.current = engine;
    engine.syncSpecimens(specimensRef.current);
    engine.setAtmosphere(atmosphere);
    engine.setVisualSettings(visualSettings);
    engine.setToolMode(toolMode, activeVariant);
    engine.setGlassVisible(glassVisible);
    engine.setMenuMode(inMenu);

    return () => {
      if (snapshotTimerRef.current !== null) {
        window.clearTimeout(snapshotTimerRef.current);
      }
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.syncSpecimens(specimens);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ specimens, atmosphere, visualSettings }));
    } catch {
      // ignore quota errors
    }
  }, [specimens, atmosphere, visualSettings]);

  useEffect(() => {
    engineRef.current?.setAtmosphere(atmosphere);
  }, [atmosphere]);

  useEffect(() => {
    engineRef.current?.setVisualSettings(visualSettings);
  }, [visualSettings]);

  useEffect(() => {
    engineRef.current?.setToolMode(toolMode, activeVariant);
  }, [toolMode, activeVariant]);

  useEffect(() => {
    engineRef.current?.setSelectedSpecimen(selectedId);
  }, [selectedId]);

  useEffect(() => {
    engineRef.current?.setGlassVisible(glassVisible);
  }, [glassVisible]);

  useEffect(() => {
    engineRef.current?.setMenuMode(inMenu);
  }, [inMenu]);

  useEffect(() => {
    engineRef.current?.setAutoTour(autoTour);
  }, [autoTour]);

  useEffect(() => {
    const syncFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  const selectedSpecimen = useMemo(
    () => specimens.find((s) => s.id === selectedId) ?? null,
    [specimens, selectedId],
  );

  const handleToolModeChange = useCallback((mode: ToolMode) => {
    setToolMode(mode);
    setActiveVariant(0);
    if (mode !== 'inspect') {
      setSelectedId(null);
    }
  }, []);

  const handleRotateSelected = useCallback(
    (deltaRad: number) => {
      if (!selectedId) return;
      setSpecimens((prev) => {
        pushHistory(prev);
        return prev.map((s) => (s.id === selectedId ? { ...s, rotationY: s.rotationY + deltaRad } : s));
      });
    },
    [selectedId, pushHistory],
  );

  const handleScaleSelected = useCallback(
    (scale: number) => {
      if (!selectedId) return;
      setSpecimens((prev) => prev.map((s) => (s.id === selectedId ? { ...s, scale } : s)));
    },
    [selectedId],
  );

  const handleCycleSelectedVariant = useCallback(() => {
    if (!selectedId) return;
    setSpecimens((prev) => {
      pushHistory(prev);
      return prev.map((s) =>
        s.id === selectedId
          ? { ...s, variant: (s.variant + 1) % 3, seed: Math.floor(Math.random() * 90000) + 100 }
          : s,
      );
    });
  }, [selectedId, pushHistory]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedId) return;
    setSpecimens((prev) => {
      pushHistory(prev);
      return prev.filter((s) => s.id !== selectedId);
    });
    setSelectedId(null);
  }, [selectedId, pushHistory]);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setSpecimens(previous);
      setSelectedId(null);
      return h.slice(0, -1);
    });
  }, []);

  const handleLoadPreset = useCallback(
    (preset: TerrariumPresetId) => {
      setSpecimens((prev) => {
        pushHistory(prev);
        return getPresetSpecimens(preset);
      });
      setSelectedId(null);
      if (preset === 'empty') {
        setToolMode('fern');
      } else {
        setToolMode('inspect');
      }
    },
    [pushHistory],
  );

  const handleStartBiome = useCallback(
    (biome: TerrariumPresetId) => {
      handleLoadPreset(biome);
      setInMenu(false);
    },
    [handleLoadPreset],
  );

  const handleAtmosphereChange = useCallback((patch: Partial<AtmosphereState>) => {
    setAtmosphere((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleVisualSettingsChange = useCallback((patch: Partial<VisualSettings>) => {
    setVisualSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetVisualSettings = useCallback(() => {
    setVisualSettings(DEFAULT_VISUAL_SETTINGS);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Graceful fallback when fullscreen is blocked inside an iframe sandbox
      setDockCollapsed((c) => !c);
    }
  }, []);

  const handleSpritzMist = useCallback(() => {
    engineRef.current?.triggerMistBurst();
  }, []);

  const handleCameraPreset = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    engineRef.current?.goToCameraPreset(preset);
  }, []);

  const handleZoomIn = useCallback(() => {
    engineRef.current?.zoomBy(0.74);
  }, []);

  const handleZoomOut = useCallback(() => {
    engineRef.current?.zoomBy(1.34);
  }, []);

  const handleZoomChange = useCallback((normalized: number) => {
    setZoomLevel(normalized);
    engineRef.current?.setZoomNormalized(normalized);
  }, []);

  const handleSnapshot = useCallback(() => {
    const dataUrl = engineRef.current?.captureSnapshot();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.download = `wardian-terrarium-${Date.now()}.png`;
    link.href = dataUrl;
    link.click();

    setSnapshotSaved(true);
    if (snapshotTimerRef.current !== null) {
      window.clearTimeout(snapshotTimerRef.current);
    }
    snapshotTimerRef.current = window.setTimeout(() => {
      setSnapshotSaved(false);
      snapshotTimerRef.current = null;
    }, 2200);
  }, []);

  const insideView = isInsideGlass || cameraPreset === 'inside';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (inMenu) {
        if (e.key === 'Enter') setInMenu(false);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      } else if (e.key === 'f' || e.key === 'F') {
        void handleToggleFullscreen();
      } else if (e.key === 'v' || e.key === 'V') {
        const next: CameraPreset = isInsideGlass || cameraPreset === 'inside' ? 'showcase' : 'inside';
        setCameraPreset(next);
        engineRef.current?.goToCameraPreset(next);
      } else if (e.key === 't' || e.key === 'T') {
        setAutoTour((t) => !t);
      } else if (e.key === 'g' || e.key === 'G') {
        setGlassVisible((v) => !v);
      } else if (e.key === 'm' || e.key === 'M') {
        handleSpritzMist();
      } else if (e.key === 'p' || e.key === 'P') {
        setPhotoMode((p) => !p);
      } else if (e.key === '?') {
        setShowShortcuts((s) => !s);
      } else if (e.key === '1') {
        handleToolModeChange('inspect');
      } else if (e.key === '2') {
        handleToolModeChange('fern');
      } else if (e.key === '3') {
        handleToolModeChange('moss');
      } else if (e.key === '4') {
        handleToolModeChange('stone');
      } else if (e.key === '5') {
        handleToolModeChange('driftwood');
      } else if (e.key === '6') {
        handleToolModeChange('mushroom');
      } else if (e.key === '7') {
        handleToolModeChange('crystal');
      } else if (e.key === 'Escape') {
        if (showShortcuts) {
          setShowShortcuts(false);
        } else if (photoMode) {
          setPhotoMode(false);
        } else {
          setToolMode('inspect');
          setSelectedId(null);
        }
      } else if (e.key === '0') {
        handleCameraPreset('showcase');
      } else if ((e.key === 'Backspace' || e.key === 'Delete') && selectedId) {
        handleDeleteSelected();
      } else if ((e.key === 'r' || e.key === 'R') && selectedId) {
        handleRotateSelected(Math.PI / 8);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    inMenu,
    selectedId,
    isInsideGlass,
    cameraPreset,
    showShortcuts,
    photoMode,
    handleDeleteSelected,
    handleRotateSelected,
    handleToolModeChange,
    handleToggleFullscreen,
    handleSpritzMist,
    handleUndo,
    handleCameraPreset,
  ]);

  const humidityPercent = Math.round(32 + atmosphere.mist * 42 + atmosphere.rain * 24);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0e1210]">
      {/* Dedicated WebGL Mount Container */}
      <div ref={canvasMountRef} className="h-full w-full" />

      {/* Main Menu Overlay */}
      {!webglError && inMenu && (
        <MainMenu
          hasSavedTerrarium={initial.hasCustomSave}
          specimenCount={specimens.length}
          onContinue={() => setInMenu(false)}
          onStartBiome={handleStartBiome}
          atmosphere={atmosphere}
          onPreviewMood={handleAtmosphereChange}
        />
      )}

      {/* Subtle Top Scrim for HUD Legibility */}
      {!webglError && !inMenu && !photoMode && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-0 h-28 bg-gradient-to-b from-[#080b09]/65 via-[#080b09]/25 to-transparent"
        />
      )}

      {/* In-Game Top-Left Minimal Header + Top-Center Inside Cue + Top-Right Quick Viewing Bar */}
      {!webglError && !inMenu && !photoMode && (
        <>
          <header className="pointer-events-none fixed left-5 top-5 z-10 flex flex-col gap-1">
            <div className="flex items-center gap-3">
              <h1 className="font-display text-2xl font-semibold tracking-tight text-[#f4f2ea] drop-shadow-[0_1px_6px_rgba(0,0,0,0.55)]">
                Wardian
              </h1>
              <button
                type="button"
                onClick={() => setInMenu(true)}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-md border border-[#b59457]/25 bg-[#0e1310]/94 px-2.5 py-1 text-xs font-medium text-[#d8d7cb] transition-colors hover:border-[#c5a25d]/50 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d]"
              >
                <Home className="h-3 w-3 text-[#c9a867]" />
                <span>Menu</span>
              </button>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#cfd6cb] drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
              <span className="font-mono-tabular">{specimens.length} specimens</span>
              <span aria-hidden="true" className="text-[#c9a867]/70">·</span>
              <span className="font-mono-tabular">{formatTimeLabel(atmosphere.timeOfDay)}</span>
              <span aria-hidden="true" className="text-[#c9a867]/70">·</span>
              <span className="font-mono-tabular">{humidityPercent}% humidity</span>
            </div>
          </header>

          {/* Quiet Non-Blocking Inside-Vessel Cue */}
          <div
            className={`pointer-events-none fixed inset-x-0 top-5 z-10 hidden justify-center lg:flex transition-opacity duration-300 ${
              insideView ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <div className="px-3 py-1 text-xs text-[#e7dfca] drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)]">
              <span className="font-display italic text-[#dfc184]">Inside the Wardian Glen</span>
              <span aria-hidden="true" className="mx-2 text-[#c9a867]/70">·</span>
              <span>Drag to look around</span>
              <span aria-hidden="true" className="mx-2 text-[#c9a867]/70">·</span>
              <span>Double-click plant to inspect</span>
              <span aria-hidden="true" className="mx-2 text-[#c9a867]/70">·</span>
              <span>Press V to exit</span>
            </div>
          </div>

          <div className="pointer-events-auto fixed right-5 top-5 z-10 flex items-center gap-1 rounded-lg border border-[#b59457]/25 bg-[#0e1310]/94 p-1 shadow-xl">
            <button
              type="button"
              onClick={() => handleCameraPreset(insideView ? 'showcase' : 'inside')}
              title="Step inside the Wardian forest or return to the greenhouse bench (V)"
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d] ${
                insideView
                  ? 'bg-[#254935] text-[#e7f3ea]'
                  : 'bg-[#17261e] text-[#c7decb] hover:bg-[#20352a]'
              }`}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>{insideView ? 'Exit Glass' : 'Step Inside'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleCameraPreset('showcase')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d] ${
                !insideView && cameraPreset === 'showcase'
                  ? 'bg-[#232f26] text-[#f4f2ea]'
                  : 'text-[#a3b0a4] hover:text-white'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Conservatory</span>
            </button>
            <button
              type="button"
              onClick={() => handleCameraPreset('canopy')}
              className={`hidden md:inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d] ${
                !insideView && cameraPreset === 'canopy'
                  ? 'bg-[#232f26] text-[#f4f2ea]'
                  : 'text-[#a3b0a4] hover:text-white'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Canopy</span>
            </button>
            <button
              type="button"
              onClick={() => setAutoTour((t) => !t)}
              title="Toggle gentle orbit tour (T)"
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d] ${
                autoTour ? 'bg-[#254935] text-[#e7f3ea]' : 'text-[#a3b0a4] hover:text-white'
              }`}
            >
              {autoTour ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">Tour</span>
            </button>
            <button
              type="button"
              onClick={() => handleAtmosphereChange({ soundEnabled: !atmosphere.soundEnabled })}
              aria-label={atmosphere.soundEnabled ? 'Mute ambient rain sound' : 'Play ambient rain sound'}
              title={atmosphere.soundEnabled ? 'Mute ambient rain sound' : 'Play ambient rain sound'}
              className={`inline-flex items-center justify-center rounded-md px-2 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c5a25d] ${
                atmosphere.soundEnabled
                  ? 'bg-[#254935] text-[#e7f3ea]'
                  : 'text-[#a3b0a4] hover:text-white'
              }`}
            >
              {atmosphere.soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </>
      )}

      {/* Non-Blocking Snapshot Confirmation Toast */}
      {!webglError && !inMenu && (
        <div
          aria-live="polite"
          className={`pointer-events-none fixed inset-x-0 top-5 z-20 flex justify-center transition-all duration-200 ${
            snapshotSaved ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0'
          }`}
        >
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#c5a25d]/40 bg-[#0e1310]/96 px-3.5 py-1.5 text-xs font-medium text-[#f2eee4] shadow-xl">
            <Check className="h-3.5 w-3.5 text-[#7cc497]" />
            <span>PNG snapshot saved</span>
          </div>
        </div>
      )}

      {/* Compass Telemetry, Landmark Navigator, Photo Mode & Shortcuts Modal */}
      {!webglError && !inMenu && (
        <ExplorationHud
          telemetry={telemetry}
          activePreset={insideView ? 'inside' : cameraPreset}
          onSelectLandmark={handleCameraPreset}
          photoMode={photoMode}
          onTogglePhotoMode={() => setPhotoMode((p) => !p)}
          showShortcuts={showShortcuts}
          onToggleShortcuts={() => setShowShortcuts((s) => !s)}
        />
      )}

      {/* Graceful WebGL Fallback */}
      {webglError && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0e1310] p-6 text-center">
          <div className="max-w-md rounded-2xl border border-[#b59457]/25 bg-[#151b17] p-6">
            <h2 className="font-display text-xl font-semibold text-[#f4f2ea]">3D Studio Unavailable</h2>
            <p className="mt-2 text-sm text-[#a6b4a8]">
              WebGL rendering could not initialize in this browser. Enable hardware acceleration or open in a WebGL-capable browser to sculpt the glass terrarium.
            </p>
          </div>
        </div>
      )}

      {/* Centered Collapsible In-Game Bottom Control Dock */}
      {!webglError && !inMenu && !photoMode && (
        <ControlDock
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((c) => !c)}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          toolMode={toolMode}
          onToolModeChange={handleToolModeChange}
          activeVariant={activeVariant}
          onVariantChange={setActiveVariant}
          selectedSpecimen={selectedSpecimen}
          onRotateSelected={handleRotateSelected}
          onScaleSelected={handleScaleSelected}
          onCycleSelectedVariant={handleCycleSelectedVariant}
          onDeleteSelected={handleDeleteSelected}
          onUndo={handleUndo}
          canUndo={history.length > 0}
          onLoadPreset={handleLoadPreset}
          atmosphere={atmosphere}
          onAtmosphereChange={handleAtmosphereChange}
          visualSettings={visualSettings}
          onVisualSettingsChange={handleVisualSettingsChange}
          onResetVisualSettings={handleResetVisualSettings}
          onSpritzMist={handleSpritzMist}
          cameraPreset={insideView ? 'inside' : cameraPreset}
          onCameraPreset={handleCameraPreset}
          zoomLevel={zoomLevel}
          onZoomChange={handleZoomChange}
          glassVisible={glassVisible}
          onToggleGlass={() => setGlassVisible((v) => !v)}
          onSnapshot={handleSnapshot}
          specimenCount={specimens.length}
        />
      )}

      {/* Quick Bottom-Right Zoom & Reset Controls stacked cleanly above Fullscreen */}
      {!webglError && !inMenu && !photoMode && (
        <div className="fixed bottom-[72px] right-5 z-30 flex flex-col overflow-hidden rounded-xl border border-[#b59457]/30 bg-[#0e1310]/95 shadow-2xl">
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom In (+)"
            title="Zoom In (+)"
            className="flex h-9 w-11 items-center justify-center border-b border-white/8 text-[#e4e1d6] transition-colors hover:bg-[#1a241d] hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-[#c5a25d]"
          >
            <ZoomIn className="h-4 w-4 text-[#c9a867]" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom Out (-)"
            title="Zoom Out (-)"
            className="flex h-9 w-11 items-center justify-center border-b border-white/8 text-[#e4e1d6] transition-colors hover:bg-[#1a241d] hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-[#c5a25d]"
          >
            <ZoomOut className="h-4 w-4 text-[#c9a867]" />
          </button>
          <button
            type="button"
            onClick={() => handleCameraPreset('showcase')}
            aria-label="Reset Camera View (0)"
            title="Reset Camera View (0)"
            className="flex h-8 w-11 items-center justify-center text-[#b7c1b4] transition-colors hover:bg-[#1a241d] hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-[#c5a25d]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Persistent Bottom-Right Fullscreen Toggle (Click / Tap) */}
      {!webglError && !photoMode && (
        <button
          type="button"
          onClick={() => void handleToggleFullscreen()}
          aria-label={isFullscreen ? 'Exit Fullscreen (F)' : 'Enter Fullscreen (F)'}
          title={isFullscreen ? 'Exit Fullscreen (F)' : 'Enter Fullscreen (F)'}
          className="fixed bottom-5 right-5 z-30 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#b59457]/30 bg-[#0e1310]/95 text-[#e4e1d6] shadow-2xl transition-colors hover:border-[#c5a25d]/60 hover:bg-[#161e19] hover:text-white active:scale-95 md:h-auto md:w-auto md:gap-1.5 md:px-3 md:py-2.5 focus-visible:outline-2 focus-visible:outline-[#c5a25d] whitespace-nowrap shrink-0"
        >
          {isFullscreen ? (
            <Minimize2 className="h-4 w-4 text-[#dfba70]" />
          ) : (
            <Maximize2 className="h-4 w-4 text-[#c9a867]" />
          )}
          <span className="hidden text-xs font-medium md:inline">
            {isFullscreen ? 'Exit' : 'Fullscreen'}
          </span>
        </button>
      )}
    </div>
  );
}
