import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HeaderBar } from './components/HeaderBar';
import { LeftSidebar } from './components/LeftSidebar';
import { PreviewCanvas } from './components/PreviewCanvas';
import { RightInspector } from './components/RightInspector';
import { LAYOUT_MODES, SHAPE_PRESETS, STONE_SIZE_CATALOG } from './data/presets';
import { PlacementAdapter } from './services/placementAdapter';
import { buildCutSvgExport } from './services/svgExport';
import { importSvgShape, scaleShapePreset } from './services/svgImport';
import type {
  LayoutModeId,
  PlacementResult,
  PlacementSettings,
  Point2D,
  PreviewDisplayMode,
  ShapePreset,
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
  const [customShape, setCustomShape] = useState<ShapePreset | null>(null);
  const [svgImportError, setSvgImportError] = useState<string | null>(null);
  const [displayMode, setDisplayMode] = useState<PreviewDisplayMode>('stones');
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<Point2D>({ x: 0, y: 0 });
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [status, setStatus] = useState<WorkerStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string>('');
  const [runCounter, setRunCounter] = useState<number>(0);
  const completedKey = useRef<string | null>(null);

  const adapterRef = useRef<PlacementAdapter | null>(null);
  if (!adapterRef.current) {
    adapterRef.current = new PlacementAdapter();
  }

  useEffect(() => {
    return () => {
      adapterRef.current?.dispose();
    };
  }, []);

  const allShapes = useMemo(
    () => (customShape ? [customShape, ...SHAPE_PRESETS] : SHAPE_PRESETS),
    [customShape],
  );

  const activeShape = useMemo(
    () => allShapes.find((s) => s.id === settings.shapeId) ?? allShapes[0],
    [allShapes, settings.shapeId],
  );

  const selectedSizes = useMemo(
    () => STONE_SIZE_CATALOG.filter((s) => settings.selectedSizeIds.includes(s.id)),
    [settings.selectedSizeIds],
  );
  const requestKey = JSON.stringify([activeShape, settings, runCounter]);

  useEffect(() => {
    let cancelled = false;
    setStatus('running');
    setErrorMessage(null);

    adapterRef.current
      ?.runPreview(activeShape, selectedSizes, settings)
      .then((nextResult) => {
        if (cancelled) return;
        completedKey.current = requestKey;
        setResult(nextResult);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return;
        setResult(null);
        setStatus('error');
        setErrorMessage(err instanceof Error ? err.message : 'Yerleşim hesaplanamadı.');
      });

    return () => {
      cancelled = true;
    };
  }, [activeShape, selectedSizes, settings, runCounter, requestKey]);

  const handleSelectShape = useCallback(
    (shapeId: string) => {
      const found = allShapes.find((s) => s.id === shapeId);
      setSettings((prev) => ({
        ...prev,
        shapeId,
        layoutMode: found?.isOpen ? 'line' : prev.layoutMode,
      }));
      setZoom(1);
      setPan({ x: 0, y: 0 });
      if (found) setAnnouncement(`Şekil seçildi: ${found.name}`);
    },
    [allShapes],
  );

  const handleUploadSvgFile = useCallback(async (file: File) => {
    try {
      const text =
        typeof file.text === 'function'
          ? await file.text()
          : await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result ?? ''));
              reader.onerror = () => reject(new Error('SVG dosyası okunamadı.'));
              reader.readAsText(file);
            });
      const imported = importSvgShape(text, file.name);
      setSvgImportError(null);
      setCustomShape(imported);
      setSettings((prev) => ({
        ...prev,
        shapeId: imported.id,
        layoutMode: imported.isOpen ? 'line' : prev.layoutMode,
      }));
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setAnnouncement(`SVG şekli yüklendi: ${imported.name}`);
    } catch (err) {
      setSvgImportError(err instanceof Error ? err.message : 'SVG dosyası okunamadı.');
    }
  }, []);

  const handleChangeCustomShapeWidth = useCallback((widthMm: number) => {
    setCustomShape((prev) => (prev ? scaleShapePreset(prev, widthMm) : prev));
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

  const handleSelectLayoutMode = useCallback(
    (layoutMode: LayoutModeId) => {
      setSettings((prev) => ({
        ...prev,
        layoutMode,
        shapeId: layoutMode !== 'line' && activeShape.isOpen ? 'heart' : prev.shapeId,
      }));
    },
    [activeShape.isOpen],
  );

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

  const exportReason = status !== 'ready' || !result || completedKey.current !== requestKey
    ? 'Güncel yerleşimin tamamlanmasını bekleyin.'
    : result.totalStones === 0
      ? 'Önce en az bir taş yerleştirin.'
      : !result.clearance || result.clearance.stone.violations > 0 || result.clearance.hole.violations > 0
        ? 'İndirmek için taş ve delik aralığı ihlallerini giderin.'
        : settings.layoutMode !== 'line' && (!result.boundary || result.boundary.stoneViolations > 0 || result.boundary.holeViolations > 0)
          ? 'İndirmek için taş ve delik sınır ihlallerini giderin.'
          : null;
  const canExportSvg = exportReason === null;

  const handleExportSvg = useCallback(() => {
    if (!canExportSvg || !result) return;
    try {
      const exported = buildCutSvgExport(result.stones, activeShape.name, 1);
      const blob = new Blob([exported.svgText], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = exported.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      const revoke = URL.revokeObjectURL.bind(URL);
      window.setTimeout(() => revoke(url), 1000);
      setAnnouncement(`Kesim SVG indirildi: ${exported.filename} (${exported.holeCount} delik).`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'SVG dosyası oluşturulamadı.');
    }
  }, [result, activeShape.name, canExportSvg]);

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
        canExportSvg={canExportSvg}
        exportReason={exportReason}
        onExportSvg={handleExportSvg}
        status={status}
        announcement={announcement}
      />

      <div className="studio-workspace">
        <LeftSidebar
          shapes={allShapes}
          selectedShapeId={settings.shapeId}
          onSelectShape={handleSelectShape}
          onUploadSvgFile={handleUploadSvgFile}
          svgImportError={svgImportError}
          svgImportWarning={settings.shapeId === 'custom-svg' ? customShape?.importWarning ?? null : null}
          customShapeWidthMm={customShape ? customShape.widthMm : null}
          onChangeCustomShapeWidth={handleChangeCustomShapeWidth}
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

