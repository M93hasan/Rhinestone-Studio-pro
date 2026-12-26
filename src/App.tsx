import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HeaderBar } from './components/HeaderBar';
import { LeftSidebar } from './components/LeftSidebar';
import { PreviewCanvas } from './components/PreviewCanvas';
import { RightInspector } from './components/RightInspector';
import { LAYOUT_MODES, SHAPE_PRESETS, STONE_SIZE_CATALOG } from './data/presets';
import { PlacementAdapter } from './services/placementAdapter';
import type {
  LayoutModeId,
  PlacementResult,
  PlacementSettings,
  Point2D,
  PreviewDisplayMode,
  WorkerStatus,
} from './types/studio';

const INITIAL_SETTINGS: PlacementSettings = {
  shapeId: 'heart',
  selectedSizeIds: ['ss16', 'ss10', 'ss6'],
  layoutMode: 'natural-mixed',
  lineSizeId: 'ss16',
  gap: 0.4,
  edgeGap: 0.8,
  gapBasis: 'stone',
  step: 1.5,
  seed: 1,
};

export function App() {
  const [settings, setSettings] = useState<PlacementSettings>(INITIAL_SETTINGS);
  const [displayMode, setDisplayMode] = useState<PreviewDisplayMode>('stones');
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<Point2D>({ x: 0, y: 0 });
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [status, setStatus] = useState<WorkerStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string>('');
  const [runCounter, setRunCounter] = useState<number>(0);

  const adapterRef = useRef<PlacementAdapter | null>(null);
  if (!adapterRef.current) {
    adapterRef.current = new PlacementAdapter();
  }

  useEffect(() => {
    return () => {
      adapterRef.current?.dispose();
    };
  }, []);

  const activeShape = useMemo(
    () => SHAPE_PRESETS.find((s) => s.id === settings.shapeId) ?? SHAPE_PRESETS.find(s => s.id === 'heart')!,
    [settings.shapeId],
  );

  const selectedSizes = useMemo(
    () => STONE_SIZE_CATALOG.filter((s) => settings.selectedSizeIds.includes(s.id)),
    [settings.selectedSizeIds],
  );

  useEffect(() => {
    let cancelled = false;
    setStatus('running');
    setErrorMessage(null);

    adapterRef.current
      ?.runPreview(activeShape, selectedSizes, settings)
      .then((nextResult) => {
        if (cancelled) return;
        setResult(nextResult);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setResult(null);
        setStatus('error');
        setErrorMessage(err instanceof Error ? err.message : 'Yerleşim hesaplanamadı.');
      });

    return () => {
      cancelled = true;
    };
  }, [activeShape, selectedSizes, settings, runCounter]);

  const handleSelectShape = useCallback((shapeId: string) => {
    setSettings((prev) => ({ ...prev, shapeId, layoutMode: shapeId === 'open-line' ? 'line' : prev.layoutMode }));
    setZoom(1);
    setPan({ x: 0, y: 0 });
    const found = SHAPE_PRESETS.find((s) => s.id === shapeId);
    if (found) setAnnouncement(`Şekil seçildi: ${found.name}`);
  }, []);

  const handleToggleSize = useCallback((sizeId: string) => {
    setSettings((prev) => {
      const exists = prev.selectedSizeIds.includes(sizeId);
      const nextIds = exists
        ? prev.selectedSizeIds.filter((id) => id !== sizeId)
        : [...prev.selectedSizeIds, sizeId];
      return { ...prev, selectedSizeIds: nextIds };
    });
  }, []);

  const handleSelectLayoutMode = useCallback((layoutMode: LayoutModeId) => {
    setSettings((prev) => ({ ...prev, layoutMode, shapeId: layoutMode !== 'line' && prev.shapeId === 'open-line' ? 'heart' : prev.shapeId }));
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<PlacementSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleChangeDisplayMode = useCallback((mode: PreviewDisplayMode) => {
    setDisplayMode(mode);
    const labelMap: Record<PreviewDisplayMode, string> = {
      stones: 'Taşlar',
      holes: 'Delikler',
      both: 'İkisi birlikte',
    };
    setAnnouncement(`Görünüm modu: ${labelMap[mode]}`);
  }, []);

  const handleZoomIn = useCallback(() => {
    setZoom((z) => Math.min(6, Number((z * 1.2).toFixed(2))));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom((z) => Math.max(0.4, Number((z / 1.2).toFixed(2))));
  }, []);

  const handleFitView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setAnnouncement('Tuval ekrana sığdırıldı.');
  }, []);

  const handleRerun = useCallback(() => {
    setRunCounter((c) => c + 1);
    setAnnouncement('Yerleşim yeniden hesaplandı.');
  }, []);

  const handleRerunWithNewSeed = useCallback(() => {
    setSettings((prev) => ({ ...prev, seed: prev.seed + 1 }));
    setAnnouncement('Yeni yerleşim varyasyonu üretildi.');
  }, []);

  return (
    <div className="studio-shell">
      <a href="#onizleme-alani" className="visually-hidden px-3 py-2 bg-white text-sm font-semibold">
        Önizleme alanına atla
      </a>

      <HeaderBar
        shapeName={activeShape.name}
        displayMode={displayMode}
        onChangeDisplayMode={handleChangeDisplayMode}
        zoomPercent={Math.round(zoom * 100)}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onFitView={handleFitView}
        onRerun={handleRerun}
        status={status}
        announcement={announcement}
      />

      <div className="studio-workspace">
        <LeftSidebar
          shapes={SHAPE_PRESETS}
          selectedShapeId={settings.shapeId}
          onSelectShape={handleSelectShape}
          stoneCatalog={STONE_SIZE_CATALOG}
          selectedSizeIds={settings.selectedSizeIds}
          onToggleSize={handleToggleSize}
          layoutModes={LAYOUT_MODES}
          selectedLayoutMode={settings.layoutMode}
          onSelectLayoutMode={handleSelectLayoutMode}
        />

        <PreviewCanvas
          shape={activeShape}
          result={result}
          status={status}
          errorMessage={errorMessage}
          displayMode={displayMode}
          zoom={zoom}
          onChangeZoom={setZoom}
          pan={pan}
          onChangePan={setPan}
        />

        <RightInspector
          shape={activeShape}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onRerunWithNewSeed={handleRerunWithNewSeed}
          selectedSizes={selectedSizes}
          result={result}
        />
      </div>
    </div>
  );
}

export default App;

