import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminPanelDialog } from './components/AdminPanelDialog';
import { HeaderBar } from './components/HeaderBar';
import { LeftSidebar } from './components/LeftSidebar';
import { LicenseDialog } from './components/LicenseDialog';
import { PreviewCanvas } from './components/PreviewCanvas';
import { RightInspector } from './components/RightInspector';
import { LAYOUT_MODES, SHAPE_PRESETS } from './data/presets';
import { editPlacement, type ManualAction } from './services/manualPlacement';
import { loadStoneCatalog, saveStoneCatalog } from './services/stoneCatalog';
import { MAX_PROJECT_BYTES, parseProject, serializeProject } from './services/projectFile';
import { loadPlacementPreferences, savePlacementPreferences } from './services/placementPreferences';
import {
  consumeOneDownload,
  detectCloudflareBackend,
  formatLicenseBadge,
  getSavedLicenseKey,
  registerNewUserTrial,
  saveActiveLicenseKey,
  verifyLicense,
} from './services/licenseClient';
import { PlacementAdapter } from './services/placementAdapter';
import { buildCutDxfExport, cutDxfFilename, shapeToDxfReference } from './services/dxfExport';
import { importDxfShape, isDxfContent } from './services/dxfImport';
import { buildCutSvgExport, cutSvgFilename } from './services/svgExport';
import { importSvgShape, scaleShapePreset } from './services/svgImport';
import type { BackendMode, EvaluatedLicense } from './types/license';
import type {
  LayoutModeId,
  PlacementResult,
  PlacementSettings,
  Point2D,
  PreviewDisplayMode,
  ShapePreset,
  StoneSizeSpec,
  WorkerStatus,
} from './types/studio';

const INITIAL_SETTINGS: PlacementSettings = {
  shapeId: 'heart',
  selectedSizeIds: ['ss16', 'ss10', 'ss6'],
  layoutMode: 'natural-mixed',
  lineSizeId: 'ss16',
  gap: 0.4,
  edgeGap: 0.8,
  gapBasis: 'hole',
  step: 1.5,
  seed: 1,
  density: 100,
  lineOffset: 0,
};

function isAdminLocation(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const search = new URLSearchParams(window.location.search);
  return path === '/admin' || hash === '#admin' || search.has('admin');
}

export function App() {
  const [stoneCatalog, setStoneCatalog] = useState<StoneSizeSpec[]>(loadStoneCatalog);
  const [settings, setSettings] = useState<PlacementSettings>(() => loadPlacementPreferences(INITIAL_SETTINGS, stoneCatalog));
  const [customShape, setCustomShape] = useState<ShapePreset | null>(null);
  const [rawDxfSource, setRawDxfSource] = useState<{
    text: string;
    fileName: string;
    scale: number;
    selectedLayers: string[];
  } | null>(null);
  const [svgImportError, setSvgImportError] = useState<string | null>(null);
  const [displayMode, setDisplayMode] = useState<PreviewDisplayMode>('stones');
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<Point2D>({ x: 0, y: 0 });
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [manualHistory, setManualHistory] = useState<PlacementResult[]>([]);
  const [manualBase, setManualBase] = useState(false);
  const [unsavedManual, setUnsavedManual] = useState(false);
  const [status, setStatus] = useState<WorkerStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string>('');
  const [runCounter, setRunCounter] = useState<number>(0);
  const completedKey = useRef<string | null>(null);
  const restoredProject = useRef<{ key: string; result: PlacementResult } | null>(null);
  const exporting = useRef(false);

  const [backendMode, setBackendMode] = useState<BackendMode>(import.meta.env.DEV ? 'local' : 'cloudflare');
  const [activeLicense, setActiveLicense] = useState<EvaluatedLicense | null>(null);
  const [licenseDialogOpen, setLicenseDialogOpen] = useState(false);
  const [adminDialogOpen, setAdminDialogOpen] = useState(() => isAdminLocation());

  const adapterRef = useRef<PlacementAdapter | null>(null);
  if (!adapterRef.current) {
    adapterRef.current = new PlacementAdapter();
  }

  useEffect(() => { savePlacementPreferences(settings); }, [settings]);

  useEffect(() => {
    return () => {
      adapterRef.current?.dispose();
    };
  }, []);

  useEffect(() => {
    const syncFromLocation = () => {
      if (isAdminLocation()) setAdminDialogOpen(true);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        setAdminDialogOpen((prev) => !prev);
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const hasCloudflare = await detectCloudflareBackend();
      const mode: BackendMode = hasCloudflare || !import.meta.env.DEV ? 'cloudflare' : 'local';
      if (cancelled) return;
      setBackendMode(mode);

      if (mode === 'cloudflare') {
        try { const response = await fetch('/api/auth/me'); if (response.ok) { const data = await response.json() as {license: EvaluatedLicense}; if (!cancelled) setActiveLicense(data.license); } } catch { /* Oturum henüz yok. */ }
        return;
      }
      const savedKey = getSavedLicenseKey();
      try {
        const verified = await verifyLicense(mode, savedKey);
        if (!cancelled) setActiveLicense(verified.license);
      } catch {
        if (mode === 'local') {
          try {
            const fallback = await verifyLicense('local', 'RSP-DEMO-0005-HKK1');
            if (!cancelled) setActiveLicense(fallback.license);
          } catch {
            // Başlangıç demo kaydı yoksa boş bırak
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshActiveLicense = useCallback(async () => {
    try {
      if (backendMode === 'cloudflare') { const response = await fetch('/api/auth/me'); if (response.ok) { const data = await response.json() as {license: EvaluatedLicense}; setActiveLicense(data.license); } else { setActiveLicense(null); } return; }
      if (!activeLicense) return;
      const verified = await verifyLicense(backendMode, activeLicense.licenseKey);
      setActiveLicense(verified.license);
    } catch {
      // yoksay
    }
  }, [activeLicense, backendMode]);

  const handleGoogleSignedIn = useCallback(async () => {
    const response = await fetch('/api/auth/me');
    if (!response.ok) throw new Error('Google oturumu okunamadı.');
    const data = await response.json() as { license: EvaluatedLicense };
    setActiveLicense(data.license);
    setLicenseDialogOpen(false);
    setErrorMessage(null);
  }, []);

  const handleGoogleSignedOut = useCallback(async () => {
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    if (!response.ok) throw new Error('Çıkış yapılamadı.');
    setActiveLicense(null);
  }, []);

  const handleActivateLicenseKey = useCallback(
    async (licenseKey: string) => {
      const verified = await verifyLicense(backendMode, licenseKey);
      saveActiveLicenseKey(verified.license.licenseKey);
      setActiveLicense(verified.license);
      setErrorMessage(null);
      setAnnouncement(`Lisans etkinleştirildi: ${formatLicenseBadge(verified.license)}`);
    },
    [backendMode],
  );

  const handleRegisterTrial = useCallback(
    async (input: { fullName: string; email: string; company?: string }) => {
      const created = await registerNewUserTrial(backendMode, input);
      saveActiveLicenseKey(created.licenseKey);
      setActiveLicense(created);
      setErrorMessage(null);
      setAnnouncement(`Yeni kullanıcı 5 indirme hakkı tanımlandı: ${created.licenseKey}`);
    },
    [backendMode],
  );

  const allShapes = useMemo(
    () => (customShape ? [customShape, ...SHAPE_PRESETS] : SHAPE_PRESETS),
    [customShape],
  );

  const activeShape = useMemo(
    () => allShapes.find((s) => s.id === settings.shapeId) ?? allShapes[0],
    [allShapes, settings.shapeId],
  );

  const selectedSizes = useMemo(
    () => stoneCatalog.filter((s) => settings.selectedSizeIds.includes(s.id)),
    [stoneCatalog, settings.selectedSizeIds],
  );
  const requestKey = JSON.stringify([activeShape, selectedSizes, settings, runCounter]);
  const hasManualEdits = manualBase || manualHistory.length > 0;
  const confirmRecalculation = useCallback(() => !hasManualEdits || window.confirm(
    'Bu işlem yerleşimi yeniden hesaplayacak ve elle yaptığınız taş düzenlemelerini kaldıracak. Önce projeyi bilgisayarınıza kaydedebilirsiniz. Devam edilsin mi?',
  ), [hasManualEdits]);

  useEffect(() => {
    if (!unsavedManual) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsavedManual]);

  useEffect(() => {
    let cancelled = false;
    setManualHistory([]);
    if (restoredProject.current?.key === requestKey) {
      completedKey.current = requestKey;
      setResult(restoredProject.current.result);
      restoredProject.current = null;
      setStatus('ready');
      setErrorMessage(null);
      return;
    }
    restoredProject.current = null;
    setManualBase(false);
    setUnsavedManual(false);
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

  const handleSaveProject = useCallback(() => {
    if (!result || status !== 'ready' || completedKey.current !== requestKey) return;
    try {
      const text = serializeProject({ shape: activeShape, settings, catalog: stoneCatalog, result, rawDxfSource: activeShape.id === 'custom-svg' ? rawDxfSource : null, manualEdits: hasManualEdits });
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'tasarim.rhinestone';
      document.body.appendChild(link); link.click(); link.remove();
      const revoke = URL.revokeObjectURL.bind(URL);
      window.setTimeout(() => revoke(url), 1000);
      setUnsavedManual(false);
      setAnnouncement('Proje bilgisayarınıza indirildi.');
    } catch (err) { setErrorMessage(err instanceof Error ? err.message : 'Proje kaydedilemedi.'); }
  }, [activeShape, settings, stoneCatalog, result, rawDxfSource, status, requestKey, hasManualEdits]);

  const handleOpenProject = useCallback(async (file: File) => {
    try {
      if (file.size > MAX_PROJECT_BYTES) throw new Error('Proje dosyası 10 MB sınırını aşıyor.');
      const text = typeof file.text === 'function' ? await file.text() : await new Promise<string>((resolve, reject) => {
        const reader = new FileReader(); reader.onload = () => resolve(String(reader.result ?? '')); reader.onerror = () => reject(new Error('Dosya okunamadı.')); reader.readAsText(file);
      });
      const project = parseProject(text);
      if (!window.confirm('Açılan proje mevcut çalışmanın yerini alacak. Devam edilsin mi?')) return;
      const sizes = project.catalog.filter(s => project.settings.selectedSizeIds.includes(s.id));
      restoredProject.current = { key: JSON.stringify([project.shape, sizes, project.settings, runCounter]), result: project.result };
      setManualBase(project.manualEdits ?? true); setUnsavedManual(false);
      setStoneCatalog(project.catalog); setCustomShape(project.shape); setRawDxfSource(project.rawDxfSource); setSettings(project.settings);
      setZoom(1); setPan({ x: 0, y: 0 }); setSvgImportError(null);
      setAnnouncement('Proje açıldı.');
    } catch (err) { setErrorMessage(err instanceof Error ? err.message : 'Proje açılamadı.'); }
  }, [runCounter]);

  const handleSelectShape = useCallback(
    (shapeId: string) => {
      if (shapeId === settings.shapeId || !confirmRecalculation()) return;
      const found = allShapes.find((s) => s.id === shapeId);
      setSettings((prev) => ({
        ...prev,
        shapeId,
        layoutMode:
          found?.isOpen && prev.layoutMode !== 'line' && prev.layoutMode !== 'double-line' && prev.layoutMode !== 'multi-line'
            ? 'line'
            : prev.layoutMode,
      }));
      setZoom(1);
      setPan({ x: 0, y: 0 });
      if (found) setAnnouncement(`Şekil seçildi: ${found.name}`);
    },
    [allShapes, settings.shapeId, confirmRecalculation],
  );

  const handleUploadSvgFile = useCallback(async (file: File) => {
    try {
      const text =
        typeof file.text === 'function'
          ? await file.text()
          : await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result ?? ''));
              reader.onerror = () => reject(new Error('Dosya okunamadı.'));
              reader.readAsText(file);
            });
      const isDxf = isDxfContent(text, file.name);
      const imported = isDxf ? importDxfShape(text, file.name, { scale: 1 }) : importSvgShape(text, file.name);
      if (!confirmRecalculation()) return;
      setSvgImportError(null);
      setCustomShape(imported);
      setRawDxfSource(
        isDxf
          ? {
              text,
              fileName: file.name,
              scale: 1,
              selectedLayers: imported.layers ?? [],
            }
          : null,
      );
      setSettings((prev) => ({
        ...prev,
        shapeId: imported.id,
        layoutMode:
          imported.isOpen && prev.layoutMode !== 'line' && prev.layoutMode !== 'double-line' && prev.layoutMode !== 'multi-line'
            ? 'line'
            : prev.layoutMode,
      }));
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setAnnouncement(`${isDxf ? 'DXF' : 'SVG'} şekli yüklendi: ${imported.name}`);
    } catch (err) {
      setSvgImportError(err instanceof Error ? err.message : 'Dosya okunamadı.');
    }
  }, [confirmRecalculation]);

  const handleChangeDxfUnitScale = useCallback(
    (scaleMm: number) => {
      if (!rawDxfSource || !Number.isFinite(scaleMm) || scaleMm <= 0) return;
      try {
        const imported = importDxfShape(rawDxfSource.text, rawDxfSource.fileName, {
          scale: scaleMm,
          layers: rawDxfSource.selectedLayers.length > 0 ? rawDxfSource.selectedLayers : undefined,
        });
        if (!confirmRecalculation()) return;
        setRawDxfSource((prev) => (prev ? { ...prev, scale: scaleMm } : prev));
        setCustomShape(imported);
        setSvgImportError(null);
        setAnnouncement(`DXF ölçeği güncellendi: 1 birim = ${scaleMm} mm`);
      } catch (err) {
        setSvgImportError(err instanceof Error ? err.message : 'DXF ölçeği uygulanamadı.');
      }
    },
    [rawDxfSource, confirmRecalculation],
  );

  const handleToggleDxfLayer = useCallback(
    (layer: string) => {
      if (!rawDxfSource || !customShape?.layers) return;
      const allLayers = customShape.layers;
      const current = rawDxfSource.selectedLayers.length > 0 ? rawDxfSource.selectedLayers : allLayers;
      const exists = current.includes(layer);
      const next = exists ? current.filter((l) => l !== layer) : [...current, layer];
      if (next.length === 0) return;
      try {
        const imported = importDxfShape(rawDxfSource.text, rawDxfSource.fileName, {
          scale: rawDxfSource.scale,
          layers: next,
        });
        if (!confirmRecalculation()) return;
        setRawDxfSource((prev) => (prev ? { ...prev, selectedLayers: next } : prev));
        setCustomShape(imported);
        setSettings((prev) => ({
          ...prev,
          layoutMode:
            imported.isOpen && prev.layoutMode !== 'line' && prev.layoutMode !== 'double-line' && prev.layoutMode !== 'multi-line'
              ? 'line'
              : prev.layoutMode,
        }));
        setSvgImportError(null);
      } catch (err) {
        setSvgImportError(err instanceof Error ? err.message : 'DXF katman filtresi uygulanamadı.');
      }
    },
    [rawDxfSource, customShape?.layers, confirmRecalculation],
  );

  const handleChangeCustomShapeWidth = useCallback((widthMm: number) => {
    if (!customShape || !Number.isFinite(widthMm) || widthMm <= 0 || widthMm === customShape.widthMm || !confirmRecalculation()) return;
    setCustomShape((prev) => (prev ? scaleShapePreset(prev, widthMm) : prev));
  }, [customShape, confirmRecalculation]);

  const handleToggleSize = useCallback((sizeId: string) => {
    if (!confirmRecalculation()) return;
    setSettings((prev) => {
      const exists = prev.selectedSizeIds.includes(sizeId);
      const nextIds = exists
        ? prev.selectedSizeIds.filter((id) => id !== sizeId)
        : [...prev.selectedSizeIds, sizeId];
      return { ...prev, selectedSizeIds: nextIds };
    });
  }, [confirmRecalculation]);

  const handleSaveStone = useCallback((stone: StoneSizeSpec) => {
    if (!confirmRecalculation()) return false;
    const exists = stoneCatalog.some((item) => item.id === stone.id);
    const next = exists ? stoneCatalog.map((item) => item.id === stone.id ? stone : item) : [...stoneCatalog, stone];
    setStoneCatalog(next);
    if (!exists) setSettings((prev) => ({ ...prev, selectedSizeIds: [...prev.selectedSizeIds, stone.id] }));
    const saved = saveStoneCatalog(next);
    setAnnouncement(saved ? `${stone.ssCode} taş ölçüleri güncellendi.` : 'Taş ölçüleri tarayıcıya kaydedilemedi; sayfa yenilenince kaybolabilir.');
    return true;
  }, [stoneCatalog, confirmRecalculation]);

  const handleSelectLayoutMode = useCallback(
    (layoutMode: LayoutModeId) => {
      if (layoutMode === settings.layoutMode || !confirmRecalculation()) return;
      const supportsOpenShape = layoutMode === 'line' || layoutMode === 'double-line' || layoutMode === 'multi-line';
      setSettings((prev) => ({
        ...prev,
        layoutMode,
        shapeId: !supportsOpenShape && activeShape.isOpen ? 'heart' : prev.shapeId,
      }));
    },
    [activeShape.isOpen, settings.layoutMode, confirmRecalculation],
  );

  const handleUpdateSettings = useCallback((patch: Partial<PlacementSettings>) => {
    if (!confirmRecalculation()) return;
    setSettings((prev) => ({ ...prev, ...patch }));
  }, [confirmRecalculation]);

  const handleManualEdit = useCallback((action: ManualAction) => {
    if (!result || status !== 'ready' || completedKey.current !== requestKey) return;
    try {
      const next = editPlacement(result, activeShape, settings, action);
      if (manualHistory.length >= 20) setManualBase(true);
      setManualHistory(prev => [...prev.slice(-19), result]);
      setUnsavedManual(true);
      setResult(next); setErrorMessage(null); setAnnouncement('Taş düzenlendi. Projeyi kaydetmeyi unutmayın.');
    } catch (err) { setErrorMessage(err instanceof Error ? err.message : 'Taş düzenlenemedi.'); }
  }, [result, status, requestKey, activeShape, settings, manualHistory.length]);

  const handleUndoManualEdit = useCallback(() => {
    const previous = manualHistory[manualHistory.length - 1];
    if (!previous || status !== 'ready' || completedKey.current !== requestKey) return;
    setResult(previous); setManualHistory(history => history.slice(0,-1)); setUnsavedManual(true); setErrorMessage(null); setAnnouncement('Son taş düzenlemesi geri alındı.');
  }, [manualHistory, status, requestKey]);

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
    if (!confirmRecalculation()) return;
    setRunCounter((c) => c + 1);
    setAnnouncement('Yerleşim yeniden hesaplandı.');
  }, [confirmRecalculation]);

  const handleRerunWithNewSeed = useCallback(() => {
    if (!confirmRecalculation()) return;
    setSettings((prev) => ({ ...prev, seed: prev.seed + 1 }));
    setAnnouncement('Yeni yerleşim varyasyonu üretildi.');
  }, [confirmRecalculation]);

  const isLineMode = settings.layoutMode === 'line' || settings.layoutMode === 'double-line' || settings.layoutMode === 'multi-line';
  const exportReason = status !== 'ready' || !result || completedKey.current !== requestKey
    ? 'Güncel yerleşimin tamamlanmasını bekleyin.'
    : result.totalStones === 0 ? 'Önce en az bir taş yerleştirin.'
    : !result.clearance || result.clearance.stone.violations > 0 || result.clearance.hole.violations > 0
      ? 'İndirmek için taş ve delik aralığı ihlallerini giderin.'
      : !isLineMode && (!result.boundary || result.boundary.stoneViolations > 0 || result.boundary.holeViolations > 0)
        ? 'İndirmek için taş ve delik sınır ihlallerini giderin.' : null;
  const canExportSvg = exportReason === null;

  const handleExportSvg = useCallback(async () => {
    if (!canExportSvg || !result || exporting.current) return;
    if (!activeLicense) {
      setErrorMessage('SVG indirmek için giriş yap.');
      setLicenseDialogOpen(true);
      return;
    }

    exporting.current = true;
    try {
      let svgText: string;
      let updatedLicense: EvaluatedLicense;
      if (backendMode === 'cloudflare') {
        const response = await fetch('/api/export/svg', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stones: result.stones, gap: settings.gap }) });
        const data = await response.json() as { svg?: string; license?: EvaluatedLicense; error?: string };
        if (!response.ok || !data.svg || !data.license) throw new Error(data.error || 'SVG indirilemedi.');
        svgText = data.svg;
        updatedLicense = data.license;
      } else { svgText = buildCutSvgExport(result.stones, activeShape.name, 1).svgText; updatedLicense = await consumeOneDownload(backendMode, activeLicense.licenseKey); }
      setActiveLicense(updatedLicense);
      const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = cutSvgFilename(activeShape.name);
      document.body.appendChild(link);
      link.click();
      link.remove();
      const revoke = URL.revokeObjectURL.bind(URL);
      window.setTimeout(() => revoke(url), 1000);
      setErrorMessage(null);
      setAnnouncement(
        `Kesim SVG indirildi: ${cutSvgFilename(activeShape.name)} (${result.stones.length} delik). ${formatLicenseBadge(updatedLicense)}`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SVG dosyası oluşturulamadı.';
      setErrorMessage(msg);
      await refreshActiveLicense();
      setLicenseDialogOpen(true);
    } finally { exporting.current = false; }
  }, [result, activeLicense, backendMode, activeShape.name, refreshActiveLicense, canExportSvg, settings.gap]);

  const handleExportDxf = useCallback(async () => {
    if (!canExportSvg || !result || exporting.current) return;
    if (!activeLicense) {
      setErrorMessage('DXF indirmek için giriş yap.');
      setLicenseDialogOpen(true);
      return;
    }

    exporting.current = true;
    try {
      let dxfText: string;
      let updatedLicense: EvaluatedLicense;
      if (backendMode === 'cloudflare') {
        const response = await fetch('/api/export/dxf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stones: result.stones, gap: settings.gap, heightMm: activeShape.heightMm, reference: shapeToDxfReference(activeShape) }),
        });
        if (response.status === 404) {
          throw new Error('Sunucu DXF uç noktası (/api/export/dxf) henüz Worker tarafında etkinleştirilmedi; şimdilik SVG İndir kullanın.');
        }
        const data = (await response.json()) as { dxf?: string; license?: EvaluatedLicense; error?: string };
        if (!response.ok || !data.dxf || !data.license) throw new Error(data.error || 'DXF indirilemedi.');
        dxfText = data.dxf;
        updatedLicense = data.license;
      } else {
        dxfText = buildCutDxfExport(result.stones, activeShape.name, {
          heightMm: activeShape.heightMm,
          includeReference: true,
          shape: activeShape,
        }).dxfText;
        updatedLicense = await consumeOneDownload(backendMode, activeLicense.licenseKey);
      }
      setActiveLicense(updatedLicense);
      const blob = new Blob([dxfText], { type: 'application/dxf;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = cutDxfFilename(activeShape.name);
      document.body.appendChild(link);
      link.click();
      link.remove();
      const revoke = URL.revokeObjectURL.bind(URL);
      window.setTimeout(() => revoke(url), 1000);
      setErrorMessage(null);
      setAnnouncement(
        `Kesim DXF indirildi: ${cutDxfFilename(activeShape.name)} (${result.stones.length} delik). ${formatLicenseBadge(updatedLicense)}`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'DXF dosyası oluşturulamadı.';
      setErrorMessage(msg);
      await refreshActiveLicense();
      setLicenseDialogOpen(true);
    } finally {
      exporting.current = false;
    }
  }, [result, activeLicense, backendMode, activeShape, refreshActiveLicense, canExportSvg, settings.gap]);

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
        onExportSvg={() => void handleExportSvg()}
        onExportDxf={() => void handleExportDxf()}
        licenseLabel={activeLicense ? formatLicenseBadge(activeLicense) : 'Hesap'}
        licenseActive={Boolean(activeLicense?.canDownload)}
        onOpenLicenseDialog={() => setLicenseDialogOpen(true)}
        status={status}
        announcement={announcement}
      />

      <div className="studio-workspace">
        <LeftSidebar
          onSaveProject={handleSaveProject}
          onOpenProject={(file) => void handleOpenProject(file)}
          projectSaveEnabled={status === 'ready' && !!result && completedKey.current === requestKey}
          shapes={allShapes}
          selectedShapeId={settings.shapeId}
          onSelectShape={handleSelectShape}
          onUploadSvgFile={handleUploadSvgFile}
          svgImportError={svgImportError}
          svgImportWarning={settings.shapeId === 'custom-svg' ? customShape?.importWarning ?? null : null}
          customShape={customShape}
          customShapeWidthMm={customShape ? customShape.widthMm : null}
          onChangeCustomShapeWidth={handleChangeCustomShapeWidth}
          dxfUnitScale={rawDxfSource?.scale ?? 1}
          onChangeDxfUnitScale={handleChangeDxfUnitScale}
          dxfSelectedLayers={rawDxfSource?.selectedLayers}
          onToggleDxfLayer={handleToggleDxfLayer}
          stoneCatalog={stoneCatalog}
          onSaveStone={handleSaveStone}
          selectedSizeIds={settings.selectedSizeIds}
          onToggleSize={handleToggleSize}
          layoutModes={LAYOUT_MODES}
          selectedLayoutMode={settings.layoutMode}
          onSelectLayoutMode={handleSelectLayoutMode}
        />

        <PreviewCanvas
          onManualEdit={handleManualEdit}
          onUndoManualEdit={handleUndoManualEdit}
          undoEnabled={manualHistory.length > 0}
          selectedSizes={selectedSizes}
          shape={activeShape}
          layoutModeName={LAYOUT_MODES.find((m) => m.id === settings.layoutMode)?.name}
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

      <LicenseDialog
        open={licenseDialogOpen}
        onClose={() => setLicenseDialogOpen(false)}
        backendMode={backendMode}
        activeLicense={activeLicense}
        onActivateKey={handleActivateLicenseKey}
        onRegisterTrial={handleRegisterTrial}
        onSignedIn={handleGoogleSignedIn}
        onSignedOut={handleGoogleSignedOut}
      />

      <AdminPanelDialog
        open={adminDialogOpen}
        onClose={() => {
          setAdminDialogOpen(false);
          if (isAdminLocation()) {
            window.history.replaceState(null, '', '/');
          }
        }}
        backendMode={backendMode}
        onChangeBackendMode={setBackendMode}
        activeLicenseKey={activeLicense?.licenseKey ?? null}
        onUseLicenseKey={handleActivateLicenseKey}
        onRefreshActiveLicense={refreshActiveLicense}
      />
    </div>
  );
}

export default App;




