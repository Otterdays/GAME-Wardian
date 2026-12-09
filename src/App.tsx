import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ControlDock, formatTimeLabel, type DockTab } from './components/ControlDock';
import { DEFAULT_ATMOSPHERE, STARTER_SPECIMENS, ZEN_MOSS_GARDEN } from './three/presets';
import { TerrariumEngine } from './three/TerrariumEngine';
import type { AtmosphereState, CameraPreset, SpecimenData, SpecimenType, ToolMode } from './types/terrarium';

const STORAGE_KEY = 'wardian_terrarium_studio_v1';

interface SavedStudio {
  specimens: SpecimenData[];
  atmosphere: AtmosphereState;
}

function loadSavedState(): SavedStudio {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { specimens: STARTER_SPECIMENS, atmosphere: DEFAULT_ATMOSPHERE };
    const parsed = JSON.parse(raw) as Partial<SavedStudio>;
    if (Array.isArray(parsed.specimens) && parsed.atmosphere) {
      return {
        specimens: parsed.specimens,
        atmosphere: { ...DEFAULT_ATMOSPHERE, ...parsed.atmosphere, soundEnabled: false },
      };
    }
  } catch {
    // ignore storage errors
  }
  return { specimens: STARTER_SPECIMENS, atmosphere: DEFAULT_ATMOSPHERE };
}

export default function App() {
  const initial = useMemo(() => loadSavedState(), []);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TerrariumEngine | null>(null);

  const [specimens, setSpecimens] = useState<SpecimenData[]>(initial.specimens);
  const [history, setHistory] = useState<SpecimenData[][]>([]);
  const [atmosphere, setAtmosphere] = useState<AtmosphereState>(initial.atmosphere);
  const [toolMode, setToolMode] = useState<ToolMode>('inspect');
  const [activeVariant, setActiveVariant] = useState<number>(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DockTab>('arrange');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('showcase');
  const [glassVisible, setGlassVisible] = useState<boolean>(true);
  const [webglError, setWebglError] = useState<boolean>(false);

  // Refs for latest callbacks inside stable WebGL mount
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

  // Mount Three.js engine once in an isolated ref container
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
      });
    } catch {
      setWebglError(true);
      return;
    }

    engineRef.current = engine;
    engine.syncSpecimens(specimensRef.current);
    engine.setAtmosphere(atmosphere);
    engine.setToolMode(toolMode, activeVariant);
    engine.setGlassVisible(glassVisible);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync React state -> Three.js engine & localStorage
  useEffect(() => {
    engineRef.current?.syncSpecimens(specimens);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ specimens, atmosphere }));
    } catch {
      // ignore quota errors
    }
  }, [specimens, atmosphere]);

  useEffect(() => {
    engineRef.current?.setAtmosphere(atmosphere);
  }, [atmosphere]);

  useEffect(() => {
    engineRef.current?.setToolMode(toolMode, activeVariant);
  }, [toolMode, activeVariant]);

  useEffect(() => {
    engineRef.current?.setSelectedSpecimen(selectedId);
  }, [selectedId]);

  useEffect(() => {
    engineRef.current?.setGlassVisible(glassVisible);
  }, [glassVisible]);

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
    (preset: 'starter' | 'zen' | 'empty') => {
      setSpecimens((prev) => {
        pushHistory(prev);
        if (preset === 'starter') return STARTER_SPECIMENS;
        if (preset === 'zen') return ZEN_MOSS_GARDEN;
        return [];
      });
      setSelectedId(null);
      if (preset === 'empty') {
        setToolMode('fern');
      }
    },
    [pushHistory],
  );

  const handleAtmosphereChange = useCallback((patch: Partial<AtmosphereState>) => {
    setAtmosphere((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleCameraPreset = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    engineRef.current?.goToCameraPreset(preset);
  }, []);

  const handleSnapshot = useCallback(() => {
    const dataUrl = engineRef.current?.captureSnapshot();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.download = `wardian-terrarium-${Date.now()}.png`;
    link.href = dataUrl;
    link.click();
  }, []);

  // Keyboard shortcuts: H toggles dock, R rotates, Delete removes, Escape returns to Inspect
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      } else if (e.key === 'Escape') {
        setToolMode('inspect');
        setSelectedId(null);
      } else if ((e.key === 'Backspace' || e.key === 'Delete') && selectedId) {
        handleDeleteSelected();
      } else if ((e.key === 'r' || e.key === 'R') && selectedId) {
        handleRotateSelected(Math.PI / 8);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId, handleDeleteSelected, handleRotateSelected]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0e1210]">
      {/* Dedicated WebGL Mount Container (isolated from React re-renders) */}
      <div ref={canvasMountRef} className="h-full w-full" />

      {/* Minimal Top-Left Brand & Quiet Metadata (Zero Pills, Zero Pulsing Dots) */}
      <header className="pointer-events-none fixed left-5 top-5 z-10 flex flex-col gap-0.5">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#f4f7f3] drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)]">
          Wardian
        </h1>
        <div className="flex items-center gap-2 text-xs text-[#cbd6cc] drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)]">
          <span className="font-mono-tabular">{specimens.length} specimens</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">{formatTimeLabel(atmosphere.timeOfDay)}</span>
        </div>
      </header>

      {/* Graceful WebGL Fallback */}
      {webglError && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#121614] p-6 text-center">
          <div className="max-w-md rounded-xl border border-white/10 bg-[#1a201c] p-6">
            <h2 className="font-display text-xl font-semibold text-white">3D Studio Unavailable</h2>
            <p className="mt-2 text-sm text-[#a6b4a8]">
              WebGL rendering could not initialize in this browser. Enable hardware acceleration or open in a WebGL-capable browser to sculpt the glass terrarium.
            </p>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      {!webglError && (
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
          cameraPreset={cameraPreset}
          onCameraPreset={handleCameraPreset}
          glassVisible={glassVisible}
          onToggleGlass={() => setGlassVisible((v) => !v)}
          onSnapshot={handleSnapshot}
        />
      )}
    </div>
  );
}
