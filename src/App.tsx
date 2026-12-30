import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { blockedReason, composeEdits, manualStone, stoneAt, type Edit, type EditTool } from './services/manualPlacement';
import { AdminPanelDialog } from './components/AdminPanelDialog';
import { PlacementSetup } from './components/PlacementSetup';
import { HeaderBar } from './components/HeaderBar';
import { LeftSidebar } from './components/LeftSidebar';
import { LicenseDialog } from './components/LicenseDialog';
import { PreviewCanvas } from './components/PreviewCanvas';
import { RightInspector } from './components/RightInspector';
import { LAYOUT_MODES, SHAPE_PRESETS } from './data/presets';
import { loadStoneCatalog, saveStoneCatalog } from './services/stoneCatalog';
import { type DxfSource, MAX_PROJECT_BYTES, parseProject, serializeProject } from './services/projectFile';
import {
  loadDisplayModePreference,
  loadPlacementPreferences,
  saveDisplayModePreference,
  savePlacementPreferences,
} from './services/placementPreferences';
import { buildPlacementResultFromStones } from './services/placementMetrics';
import { clampRatioValue, normalizeRatiosTo100, syncRatiosForSelection } from './services/ratioUtils';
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
import { MAX_CUT_EXPORT_STONES } from './services/exportLimits';
import { clearAutosaveDraft, loadAutosaveDraft, saveAutosaveDraft, type AutosaveDraft } from './services/autosave';
import { calculateRegionalLayersPlacement, type StudioRegionLayer } from './services/layersAndRegions';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { loadLocalMockup, saveLocalMockup, type ProductMockupConfig } from './services/productMockup';
import { loadCostConfig, saveCostConfig, type StoneCostConfig } from './services/costCalculator';
import { mirrorShapeAndStones, type GradedShoeSizeResult } from './services/footwearTools';
import { buildCutDxfExport, cutDxfFilename, shapeToDxfReference } from './services/dxfExport';
import { importDxfShape, isDxfContent } from './services/dxfImport';
import { importSvgShape, scaleShapePreset } from './services/svgImport';
import type { BackendMode, EvaluatedLicense } from './types/license';
import type {
  LayoutModeId,
  OptimizationProgress,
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
  layoutMode: 'free-mix',
  lineSizeId: 'ss16',
  gap: 0.4,
  edgeGap: 0.8,
  gapBasis: 'stone',
  step: 1.5,
  seed: 1,
  sizeRatios: { ss6: 50, ss10: 30, ss16: 20 },
  optimizationLevel: 'dense',
  ratioMode: 'balanced',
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
  const [settingsHistory, setSettingsHistory] = useState<{ past: PlacementSettings[]; future: PlacementSettings[] }>({
    past: [],
    future: [],
  });
  const [started,setStarted]=useState(true);
  const [draft,setDraft]=useState<{shape?:ShapePreset; source?:DxfSource} | null>(null);
  const [recoveryDraft, setRecoveryDraft] = useState<AutosaveDraft | null>(() => loadAutosaveDraft());
  const [customShape, setCustomShape] = useState<ShapePreset | null>(null);
  const [rawDxfSource, setRawDxfSource] = useState<{
    text: string;
    fileName: string;
    scale: number;
    selectedLayers: string[];
  } | null>(null);
  const [svgImportError, setSvgImportError] = useState<string | null>(null);
  const [displayMode, setDisplayMode] = useState<PreviewDisplayMode>(() => loadDisplayModePreference('realistic')==='holes'?'holes':'realistic');
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<Point2D>({ x: 0, y: 0 });
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [status, setStatus] = useState<WorkerStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string>('');
  const [runCounter, setRunCounter] = useState<number>(0);

  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizationProgress, setOptimizationProgress] = useState<OptimizationProgress | null>(null);
  const [stoppedWithBest, setStoppedWithBest] = useState(false);
  const [previousResult, setPreviousResult] = useState<PlacementResult | null>(null);
  const [optimizedResult, setOptimizedResult] = useState<PlacementResult | null>(null);
  const [comparisonView, setComparisonView] = useState<'previous' | 'optimized'>('optimized');

  const completedKey = useRef<string | null>(null);
  const restoredProject = useRef<{ key: string; result: PlacementResult } | null>(null);
  const exporting = useRef(false);
  const latestResultRef = useRef<PlacementResult | null>(null);
  latestResultRef.current = result;

  const [backendMode, setBackendMode] = useState<BackendMode>(import.meta.env.DEV ? 'local' : 'cloudflare');
  const [activeLicense, setActiveLicense] = useState<EvaluatedLicense | null>(null);
  const [licenseDialogOpen, setLicenseDialogOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [regions, setRegions] = useState<StudioRegionLayer[]>([]);
  const [mockup, setMockup] = useState<ProductMockupConfig | null>(() => loadLocalMockup());
  const [costConfig, setCostConfig] = useState<StoneCostConfig>(() => loadCostConfig());
  const [pairMirrorActive, setPairMirrorActive] = useState(false);
  const [adminDialogOpen, setAdminDialogOpen] = useState(() => isAdminLocation());

  const adapterRef = useRef<PlacementAdapter | null>(null);
  if (!adapterRef.current) {
    adapterRef.current = new PlacementAdapter();
  }

  useEffect(() => { savePlacementPreferences(settings); }, [settings]);
  useEffect(() => { saveDisplayModePreference(displayMode); }, [displayMode]);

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
  const placementSizes=useMemo(()=>stoneCatalog.filter(s=>settings.selectedSizeIds.includes(s.id) ||
    s.id===settings.contourSizeId),[stoneCatalog,settings.selectedSizeIds,settings.contourSizeId]);
  const requestKey = JSON.stringify([activeShape, placementSizes, settings, regions, runCounter]);
  const prevSettingsRef = useRef<PlacementSettings>(settings);
  const prevShapeWidthRef = useRef<number>(activeShape.widthMm);
  const explicitRunRef = useRef<boolean>(false);

  const isBetterOrEqualResult = useCallback((candidate: PlacementResult, baseline: PlacementResult | null): boolean => {
    if (!baseline || baseline.valid === false) return true;
    if (candidate.valid === false) return false;
    if (candidate.totalStones > baseline.totalStones) return true;
    if (candidate.totalStones < baseline.totalStones) return false;
    const candCov = candidate.metrics?.stoneCoveragePercent ?? 0;
    const baseCov = baseline.metrics?.stoneCoveragePercent ?? 0;
    return candCov >= baseCov;
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!started) return;
    if (restoredProject.current?.key === requestKey) {
      completedKey.current = requestKey;
      prevSettingsRef.current = settings;
      prevShapeWidthRef.current = activeShape.widthMm;
      setResult(restoredProject.current.result);
      restoredProject.current = null;
      setIsOptimizing(false);
      setOptimizationProgress(null);
      setStoppedWithBest(false);
      setPreviousResult(null);
      setOptimizedResult(null);
      setStatus('ready');
      setErrorMessage(null);
      return;
    }
    restoredProject.current = null;
    setManualBase(false);

    const prev = prevSettingsRef.current;
    const isDiscreteSame =
      completedKey.current !== null &&
      prev.shapeId === settings.shapeId &&
      prev.layoutMode === settings.layoutMode &&
      prev.lineSizeId === settings.lineSizeId &&
      prev.gapBasis === settings.gapBasis &&
      prev.step === settings.step &&
      prev.seed === settings.seed &&
      prev.optimizationLevel === settings.optimizationLevel &&
      prev.ratioMode === settings.ratioMode &&
      prev.gradientDirection === settings.gradientDirection &&
      prev.radialDirection === settings.radialDirection &&
      prev.doubleLineSide === settings.doubleLineSide &&
      prev.multiLineRows === settings.multiLineRows &&
      prev.regionAxis === settings.regionAxis &&
      prev.regionFirst === settings.regionFirst &&
      prev.regionSecond === settings.regionSecond &&
      prev.borderSizeId === settings.borderSizeId &&
      prev.borderFillType === settings.borderFillType &&
      prev.fillSizeId === settings.fillSizeId &&
      JSON.stringify(prev.selectedSizeIds) === JSON.stringify(settings.selectedSizeIds);

    const isRatioSliderUpdate =
      isDiscreteSame && JSON.stringify(prev.sizeRatios ?? {}) !== JSON.stringify(settings.sizeRatios ?? {});

    const isContinuousUpdate =
      isDiscreteSame &&
      (JSON.stringify(prev) !== JSON.stringify(settings) || prevShapeWidthRef.current !== activeShape.widthMm);

    prevSettingsRef.current = settings;
    prevShapeWidthRef.current = activeShape.widthMm;

    setStoppedWithBest(false);
    setPreviousResult(null);
    setOptimizedResult(null);
    setComparisonView('optimized');
    setErrorMessage(null);

    const level = settings.optimizationLevel ?? 'dense';
    const isHeavyMode =
      !activeShape.isOpen &&
      settings.layoutMode === 'free-mix' &&
      (level === 'maximum' || level === 'ultra');

    const runPreviewRequest = (overrideLevel?: PlacementSettings['optimizationLevel'], trackProgress = false) => {
      setStatus('running');
      if (trackProgress) {
        setIsOptimizing(true);
        setOptimizationProgress(null);
      } else {
        setIsOptimizing(false);
        setOptimizationProgress(null);
      }
      adapterRef.current
        ?.runPreview(activeShape, placementSizes, settings, {
          optimizationLevel: overrideLevel ?? level,
          ratioMode: settings.ratioMode ?? 'balanced',
          onProgress: trackProgress
            ? (progress) => {
                if (!cancelled) setOptimizationProgress(progress);
              }
            : undefined,
        })
        .then((nextResult) => {
          if (cancelled) return;
          if (!overrideLevel || overrideLevel === level) {
            completedKey.current = requestKey;
          }
          setResult(nextResult);
          setIsOptimizing(false);
          setStatus('ready');
        })
        .catch((err: unknown) => {
          if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return;
          setIsOptimizing(false);
          setResult(null);
          setStatus('error');
          setErrorMessage(err instanceof Error ? err.message : 'Yerleşim hesaplanamadı.');
        });
    };

    if (isHeavyMode && isContinuousUpdate) {
      // Maksimum/Ultra modlarında kaydırıcı sürüklenirken hızlı önizleme göster, ayar durunca tam optimizasyonu çalıştır.
      const quickTimer = window.setTimeout(() => {
        if (!cancelled) runPreviewRequest('quick', false);
      }, 60);
      const settleTimer = window.setTimeout(() => {
        if (!cancelled) runPreviewRequest(undefined, true);
      }, 450);
      return () => {
        cancelled = true;
        window.clearTimeout(quickTimer);
        window.clearTimeout(settleTimer);
      };
    }

    if (isRatioSliderUpdate) {
      const timer = window.setTimeout(() => {
        if (!cancelled) runPreviewRequest(undefined, isHeavyMode);
      }, 110);
      return () => {
        cancelled = true;
        window.clearTimeout(timer);
      };
    }

    if (regions.length > 0 && !activeShape.isOpen) {
      try {
        const layered = calculateRegionalLayersPlacement(activeShape, regions, stoneCatalog, settings);
        completedKey.current = requestKey;
        setResult(layered);
        setIsOptimizing(false);
        setStatus('ready');
      } catch (err: unknown) {
        setIsOptimizing(false);
        setResult(null);
        setStatus('error');
        setErrorMessage(err instanceof Error ? err.message : 'Bölge yerleşimi hesaplanamadı.');
      }
      return () => {
        cancelled = true;
      };
    }

    runPreviewRequest(undefined, isHeavyMode);
    return () => {
      cancelled = true;
    };
  }, [started, activeShape, placementSizes, settings, regions, stoneCatalog, runCounter, requestKey]);

  const automaticResult = useMemo(() => {
    if (comparisonView === 'previous' && previousResult && optimizedResult) {
      return previousResult;
    }
    return result;
  }, [comparisonView, previousResult, optimizedResult, result]);

  const [tool, setTool] = useState<EditTool>('pan');
  useEffect(() => {
    setTool(settings.layoutMode === 'density-gradient' ? 'gradient' : 'pan');
  }, [settings.layoutMode]);
  const [manualSizeId, setManualSizeId] = useState('ss10');
  const [feedback, setFeedback] = useState('');
  const editSerial = useRef(0);
  const [history, setHistory] = useState<{shape: ShapePreset; edits: Edit[][]; cursor: number; floor: number}>({
    shape: activeShape, edits: [], cursor: 0, floor: 0,
  });
  const [manualBase, setManualBase] = useState(false);
  const [unsavedManual, setUnsavedManual] = useState(false);
  const hasManualEdits = manualBase || history.cursor > 0;
  const confirmDiscardManualEdits = useCallback(
    () =>
      !hasManualEdits ||
      window.confirm(
        'Bu işlem elle yaptığınız taş düzenlemelerini kaldıracak. Önce projeyi bilgisayarınıza kaydedebilirsiniz. Devam edilsin mi?',
      ),
    [hasManualEdits],
  );
  const confirmRecalculation = useCallback(
    () =>
      !manualBase ||
      window.confirm(
        'Bu işlem yerleşimi yeniden hesaplayacak ve kaydedilmiş elle taş düzenlemelerini kaldıracak. Önce projeyi bilgisayarınıza kaydedebilirsiniz. Devam edilsin mi?',
      ),
    [manualBase],
  );

  useEffect(() => {
    if (!unsavedManual) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsavedManual]);

  const manualSize = stoneCatalog.find(s => s.id === manualSizeId) ?? selectedSizes[0] ?? stoneCatalog[0];
  const ready = status === 'ready' && !isOptimizing && !!automaticResult && completedKey.current === requestKey;
  useEffect(() => {
    setHistory(h => h.shape === activeShape ? h : {shape:activeShape, edits:[], cursor:0, floor:0});
    setFeedback('');
  }, [activeShape]);
  const activeResult = useMemo(() => {
    if (!automaticResult || history.shape !== activeShape) return automaticResult;
    return composeEdits(automaticResult, history.edits.slice(0, history.cursor).flat(), stoneCatalog, activeShape, settings);
  }, [automaticResult, history, stoneCatalog, activeShape, settings]);
  const summarySizes = useMemo(() => stoneCatalog.filter(s =>
    settings.selectedSizeIds.includes(s.id) || (activeResult?.countsBySize[s.id] ?? 0) > 0
  ), [stoneCatalog, settings.selectedSizeIds, activeResult]);
  const selectTool = (mode: EditTool) => { setTool(mode); setFeedback(''); };
  const stepHistory = (delta: number) => {
    setHistory(h => ({...h, cursor: Math.max(h.floor, Math.min(h.edits.length, h.cursor + delta))}));
    setUnsavedManual(true);
    setFeedback('');
  };
  const commitEdits = (batch:Edit[]) => {
    if (!ready || !batch.length) return;
    setHistory(h=>({...h,edits:[...h.edits.slice(0,h.cursor),batch],cursor:h.cursor+1}));
    setUnsavedManual(true);
  };
  const editPoint = (point: Point2D) => {
    if (!activeResult || !ready || (tool !== 'add' && tool !== 'erase')) return;
    const existing = activeResult.stones;
    let action: Edit;
    if (tool === 'erase') {
      const hit = stoneAt(existing, point);
      if (!hit) return setFeedback('Silmek için bir taşın üzerine dokun.');
      if (hit.locked || hit.groupId) return setFeedback('Seç ve düzenle ile önce kilidi veya grubu kaldır.');
      action = {kind:'erase', stone:hit};
    } else {
      const stone = manualStone(point, manualSize, 'manual:' + (++editSerial.current));
      const reason = blockedReason(activeShape, settings, existing, stone);
      if (reason) return setFeedback(reason);
      action = {kind:'add', stone};
    }
    commitEdits([action]);
    setFeedback(action.stone.ssCode + (action.kind === 'add' ? ' eklendi.' : ' silindi.'));
  };

  const handleSaveProject = useCallback(() => {
    if (!activeResult || status !== 'ready' || isOptimizing || completedKey.current !== requestKey) return;
    try {
      const text = serializeProject({
        shape: activeShape,
        settings,
        catalog: stoneCatalog,
        result: activeResult,
        rawDxfSource: activeShape.id === 'custom-svg' ? rawDxfSource : null,
        displayMode,
        manualEdits: hasManualEdits,
      });
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'tasarim.rhinestone';
      document.body.appendChild(link); link.click(); link.remove();
      const revoke = URL.revokeObjectURL.bind(URL);
      window.setTimeout(() => revoke(url), 1000);
      setUnsavedManual(false);
      clearAutosaveDraft();
      setRecoveryDraft(null);
      setAnnouncement('Proje bilgisayarınıza indirildi.');
    } catch (err) { setErrorMessage(err instanceof Error ? err.message : 'Proje kaydedilemedi.'); }
  }, [activeShape, settings, stoneCatalog, activeResult, rawDxfSource, displayMode, status, isOptimizing, requestKey, hasManualEdits]);

  const restoreProjectData = useCallback((project: AutosaveDraft | ReturnType<typeof parseProject>) => {
    adapterRef.current?.cancelCurrent(true);
    setStarted(true);
    setDraft(null);
    const sizes = project.catalog.filter(s => project.settings.selectedSizeIds.includes(s.id) || s.id===project.settings.contourSizeId);
    restoredProject.current = { key: JSON.stringify([project.shape, sizes, project.settings, [], runCounter]), result: project.result };
    const restored: Edit[] = project.result.stones.filter(s => s.manual).map(stone => ({kind:'add',stone}));
    setHistory({shape:project.shape, edits:restored.map(e=>[e]), cursor:restored.length, floor:restored.length});
    setManualBase(project.manualEdits !== false && restored.length === 0);
    setUnsavedManual(false);
    selectTool('pan');
    setRegions([]);
    setStoneCatalog(project.catalog);
    setManualSizeId(project.settings.selectedSizeIds[0]);
    setCustomShape(project.shape);
    setRawDxfSource(project.rawDxfSource);
    setSettings(project.settings);
    setSettingsHistory({ past: [], future: [] });
    if (project.displayMode) {
      setDisplayMode(project.displayMode==='holes'?'holes':'realistic');
    }
    setZoom(1); setPan({ x: 0, y: 0 }); setSvgImportError(null);
  }, [runCounter]);

  const handleRestoreAutosave = useCallback(() => {
    if (!recoveryDraft) return;
    restoreProjectData(recoveryDraft);
    setRecoveryDraft(null);
    setAnnouncement('Otomatik kayıtlı çalışma kurtarıldı.');
  }, [recoveryDraft, restoreProjectData]);

  const handleDismissAutosave = useCallback(() => {
    clearAutosaveDraft();
    setRecoveryDraft(null);
  }, []);

  const handleOpenProject = useCallback(async (file: File, settingsOnly=false) => {
    try {
      if (file.size > MAX_PROJECT_BYTES) throw new Error('Proje dosyası 10 MB sınırını aşıyor.');
      const text = typeof file.text === 'function' ? await file.text() : await new Promise<string>((resolve, reject) => {
        const reader = new FileReader(); reader.onload = () => resolve(String(reader.result ?? '')); reader.onerror = () => reject(new Error('Dosya okunamadı.')); reader.readAsText(file);
      });
      const project = parseProject(text);
      if (settingsOnly) {
        if (activeShape.isOpen && !['line','double-line','multi-line'].includes(project.settings.layoutMode)) {
          throw new Error('Bu ayarlar için kapalı bir şekil seçin.');
        }
        if (!window.confirm('Mevcut şekil korunacak. Taş ölçüleri ve yerleşim ayarları dosyadan alınacak, elle yapılan düzenlemeler temizlenecek. Devam edilsin mi?')) return;
        const ids = new Set(project.settings.selectedSizeIds);
        if (project.settings.contourSizeId) ids.add(project.settings.contourSizeId);
        const imported = project.catalog.filter(s=>ids.has(s.id));
        const catalog = [...stoneCatalog.filter(s=>!ids.has(s.id)),...imported];
        if (catalog.length>150) throw new Error('Taş kataloğu 150 ölçüyü aşamaz.');
        setStoneCatalog(catalog);
        setSettings({...project.settings,shapeId:activeShape.id});
        setHistory({shape:activeShape,edits:[],cursor:0,floor:0});
        setManualBase(false);
        setUnsavedManual(false);
        setRunCounter(n=>n+1);
        setAnnouncement('Ayarlar mevcut şekle uygulandı.');
        return;
      }
      if (started && hasManualEdits && !window.confirm('Açılan proje mevcut çalışmanın yerini alacak. Lazer kesiminde projedeki gerçek taş ölçüleri kullanılacak. Eski ayrı kesim payları uygulanmayacak. Devam edilsin mi?')) return;
      restoreProjectData(project);
      setRecoveryDraft(null);
      setAnnouncement('Proje açıldı.');
    } catch (err) { setErrorMessage(err instanceof Error ? err.message : 'Proje açılamadı.'); }
  }, [started, hasManualEdits, activeShape, stoneCatalog, restoreProjectData]);

  const handleSelectShape = useCallback(
    (shapeId: string) => {
      if (shapeId === settings.shapeId || !confirmDiscardManualEdits()) return;
      const found = allShapes.find((s) => s.id === shapeId);
      setSettings((prev) => {
        setSettingsHistory((h) => ({ past: [...h.past.slice(-49), prev], future: [] }));
        return {
          ...prev,
          shapeId,
          layoutMode:
            found?.isOpen && prev.layoutMode !== 'line' && prev.layoutMode !== 'double-line' && prev.layoutMode !== 'multi-line'
              ? 'line'
              : prev.layoutMode,
        };
      });
      setManualBase(false);
      setUnsavedManual(false);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      if (found) setAnnouncement(`Şekil seçildi: ${found.name}`);
    },
    [allShapes, settings.shapeId, confirmDiscardManualEdits],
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
      setSvgImportError(null);
      setErrorMessage(null);
      const dxfSource = isDxf ? { text, fileName: file.name, scale: 1, selectedLayers: imported.layers ?? [] } : null;
      if (draft !== null) {
        setDraft({ shape: imported, source: dxfSource ?? undefined });
        return;
      }
      if (!confirmDiscardManualEdits()) return;
      adapterRef.current?.cancelCurrent(true);
      setCustomShape(imported);
      setRawDxfSource(dxfSource);
      setHistory({ shape: imported, edits: [], cursor: 0, floor: 0 });
      setManualBase(false);
      setUnsavedManual(false);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setSettings((prev) => {
        setSettingsHistory((h) => ({ past: [...h.past.slice(-49), prev], future: [] }));
        return {
          ...prev,
          shapeId: imported.id,
          layoutMode:
            imported.isOpen && prev.layoutMode !== 'line' && prev.layoutMode !== 'double-line' && prev.layoutMode !== 'multi-line'
              ? 'line'
              : prev.layoutMode,
        };
      });
      setAnnouncement(`${imported.name} çalışma alanına yüklendi.`);
    } catch (err) {
      setSvgImportError(err instanceof Error ? err.message : 'Dosya okunamadı.');
    }
  }, [draft, confirmDiscardManualEdits]);

  function startPlacement(ids:string[],layoutMode:LayoutModeId,catalog:StoneSizeSpec[],contourSizeId?:string) {
    const shape=draft?.shape;
    if (!shape || !ids.length) return;
    if (started && !confirmDiscardManualEdits()) return;
    adapterRef.current?.cancelCurrent(true);
    explicitRunRef.current=false;
    setCustomShape(shape.id==='custom-svg'?shape:null);
    setRawDxfSource(draft.source ?? null);
    setStoneCatalog(catalog);
    if (catalog!==stoneCatalog) saveStoneCatalog(catalog);
    const same=ids.length===settings.selectedSizeIds.length && ids.every(id=>settings.selectedSizeIds.includes(id));
    const ratios=same && ids.some(id=>(settings.sizeRatios?.[id] ?? 0)>0) ? settings.sizeRatios : undefined;
    setSettings({...settings,shapeId:shape.id,selectedSizeIds:ids,layoutMode,contourSizeId,
      lineSizeId:ids[0],borderSizeId:ids[0],fillSizeId:ids.at(-1),sizeRatios:syncRatiosForSelection(ids,ratios)});
    setManualSizeId(ids[0]);
    setHistory({shape,edits:[],cursor:0,floor:0});
    setManualBase(false);
    setUnsavedManual(false);
    selectTool(layoutMode==='density-gradient'?'gradient':'pan');
    setResult(null);
    setZoom(1);setPan({x:0,y:0});
    setDraft(null);setStarted(true);
    setRunCounter(c=>c+1);
    setAnnouncement('Yerleşim hazırlanıyor.');
  }

  const handleChangeDxfUnitScale = useCallback(
    (scaleMm: number) => {
      if (!rawDxfSource || !Number.isFinite(scaleMm) || scaleMm <= 0) return;
      try {
        const imported = importDxfShape(rawDxfSource.text, rawDxfSource.fileName, {
          scale: scaleMm,
          layers: rawDxfSource.selectedLayers.length > 0 ? rawDxfSource.selectedLayers : undefined,
        });
        if (!confirmDiscardManualEdits()) return;
        setRawDxfSource((prev) => (prev ? { ...prev, scale: scaleMm } : prev));
        setCustomShape(imported);
        setManualBase(false);
        setUnsavedManual(false);
        setSvgImportError(null);
        setAnnouncement(`DXF ölçeği güncellendi: 1 birim = ${scaleMm} mm`);
      } catch (err) {
        setSvgImportError(err instanceof Error ? err.message : 'DXF ölçeği uygulanamadı.');
      }
    },
    [rawDxfSource, confirmDiscardManualEdits],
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
        if (!confirmDiscardManualEdits()) return;
        setRawDxfSource((prev) => (prev ? { ...prev, selectedLayers: next } : prev));
        setCustomShape(imported);
        setManualBase(false);
        setUnsavedManual(false);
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
    [rawDxfSource, customShape?.layers, confirmDiscardManualEdits],
  );

  const handleChangeCustomShapeWidth = useCallback((widthMm: number) => {
    if (!customShape || !Number.isFinite(widthMm) || widthMm <= 0 || widthMm === customShape.widthMm || !confirmDiscardManualEdits()) return;
    setManualBase(false);
    setUnsavedManual(false);
    setCustomShape((prev) => (prev ? scaleShapePreset(prev, widthMm) : prev));
  }, [customShape, confirmDiscardManualEdits]);

  const handleUndoSettings = useCallback(() => {
    if (!confirmRecalculation()) return;
    setSettingsHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1];
      setSettings(previous);
      setAnnouncement('Son parametre değişikliği geri alındı.');
      return { past: h.past.slice(0, -1), future: [settings, ...h.future.slice(0, 49)] };
    });
  }, [confirmRecalculation, settings]);

  const handleRedoSettings = useCallback(() => {
    if (!confirmRecalculation()) return;
    setSettingsHistory((h) => {
      if (h.future.length === 0) return h;
      const next = h.future[0];
      setSettings(next);
      setAnnouncement('Parametre değişikliği yinelendi.');
      return { past: [...h.past.slice(-49), settings], future: h.future.slice(1) };
    });
  }, [confirmRecalculation, settings]);

  const handleToggleSize = useCallback((sizeId: string) => {
    if (!confirmRecalculation()) return;
    setSettings((prev) => {
      setSettingsHistory((h) => ({ past: [...h.past.slice(-49), prev], future: [] }));
      const exists = prev.selectedSizeIds.includes(sizeId);
      const nextIds = exists
        ? prev.selectedSizeIds.filter((id) => id !== sizeId)
        : [...prev.selectedSizeIds, sizeId];
      return {
        ...prev,
        selectedSizeIds: nextIds,
        sizeRatios: syncRatiosForSelection(nextIds, prev.sizeRatios, { normalizeOnRemove: exists }),
      };
    });
  }, [confirmRecalculation]);

  const handleSaveStone = useCallback((stone: StoneSizeSpec) => {
    if (!confirmRecalculation()) return false;
    const exists = stoneCatalog.some((item) => item.id === stone.id);
    const next = exists ? stoneCatalog.map((item) => item.id === stone.id ? stone : item) : [...stoneCatalog, stone];
    setStoneCatalog(next);
    if (!exists) {
      setSettings((prev) => {
        setSettingsHistory((h) => ({ past: [...h.past.slice(-49), prev], future: [] }));
        const nextIds = [...prev.selectedSizeIds, stone.id];
        return {
          ...prev,
          selectedSizeIds: nextIds,
          sizeRatios: syncRatiosForSelection(nextIds, prev.sizeRatios),
        };
      });
    }
    const saved = saveStoneCatalog(next);
    setAnnouncement(saved ? `${stone.ssCode} taş ölçüleri güncellendi.` : 'Taş ölçüleri tarayıcıya kaydedilemedi; sayfa yenilenince kaybolabilir.');
    return true;
  }, [stoneCatalog, confirmRecalculation]);

  const handleSelectLayoutMode = useCallback(
    (layoutMode: LayoutModeId) => {
      if (layoutMode === settings.layoutMode || !confirmRecalculation()) return;
      const supportsOpenShape = layoutMode === 'line' || layoutMode === 'double-line' || layoutMode === 'multi-line';
      setSettings((prev) => {
        setSettingsHistory((h) => ({ past: [...h.past.slice(-49), prev], future: [] }));
        return {
          ...prev,
          layoutMode,
          shapeId: !supportsOpenShape && activeShape.isOpen ? 'heart' : prev.shapeId,
        };
      });
    },
    [activeShape.isOpen, settings.layoutMode, confirmRecalculation],
  );

  const handleUpdateSettings = useCallback((patch: Partial<PlacementSettings>) => {
    if (!confirmRecalculation()) return;
    setSettings((prev) => {
      setSettingsHistory((h) => ({ past: [...h.past.slice(-49), prev], future: [] }));
      return { ...prev, ...patch };
    });
  }, [confirmRecalculation]);

  const handleChangeRatio = useCallback((sizeId: string, value: number) => {
    if (!confirmRecalculation()) return;
    setSettings((prev) => {
      setSettingsHistory((h) => ({ past: [...h.past.slice(-49), prev], future: [] }));
      return {
        ...prev,
        sizeRatios: {
          ...syncRatiosForSelection(prev.selectedSizeIds, prev.sizeRatios),
          [sizeId]: clampRatioValue(value),
        },
      };
    });
  }, [confirmRecalculation]);

  const handleNormalizeRatios = useCallback(() => {
    if (!confirmRecalculation()) return;
    setSettings((prev) => {
      setSettingsHistory((h) => ({ past: [...h.past.slice(-49), prev], future: [] }));
      return {
        ...prev,
        sizeRatios: normalizeRatiosTo100(
          syncRatiosForSelection(prev.selectedSizeIds, prev.sizeRatios),
          prev.selectedSizeIds,
        ),
      };
    });
    setAnnouncement('Taş dağılım oranları %100 toplamına orantılandı.');
  }, [confirmRecalculation]);

  const handleChangeDisplayMode = useCallback((mode: PreviewDisplayMode) => {
    setDisplayMode(mode);
    const labelMap: Record<PreviewDisplayMode, string> = {
      realistic: 'Gerçekçi taş',
      technical: 'Teknik taş',
      holes: 'Lazer kesim',
      both: 'Taş ve kesim',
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

  const handleRerunWithNewSeed = useCallback(() => {
    if (!confirmRecalculation()) return;
    setSettings((prev) => {
      setSettingsHistory((h) => ({ past: [...h.past.slice(-49), prev], future: [] }));
      return { ...prev, seed: prev.seed + 1 };
    });
    setAnnouncement('Yeni yerleşim varyasyonu üretildi.');
  }, [confirmRecalculation]);

  const handleOptimizeDensity = useCallback(() => {
    if (selectedSizes.length === 0 || activeShape.isOpen || isOptimizing) return;
    const baseline =
      comparisonView === 'previous' && previousResult
        ? previousResult
        : latestResultRef.current;
    const targetLevel = settings.optimizationLevel === 'ultra' ? 'ultra' : 'maximum';
    explicitRunRef.current = true;

    if (baseline && baseline.valid !== false) {
      setPreviousResult(baseline);
    }
    setOptimizedResult(null);
    setComparisonView('optimized');
    setStoppedWithBest(false);
    setOptimizationProgress(null);
    setIsOptimizing(true);
    setStatus('running');
    setErrorMessage(null);

    adapterRef.current
      ?.runPreview(activeShape, placementSizes, settings, {
        optimizationLevel: targetLevel,
        ratioMode: settings.ratioMode ?? 'balanced',
        initialStoneCount: baseline?.totalStones,
        isExplicitOptimize: true,
        onProgress: (progress) => {
          setOptimizationProgress(progress);
        },
      })
      .then((nextResult) => {
        explicitRunRef.current = false;
        setIsOptimizing(false);
        completedKey.current = requestKey;
        if (baseline && !isBetterOrEqualResult(nextResult, baseline)) {
          setResult(baseline);
          setPreviousResult(null);
          setOptimizedResult(null);
          setStatus('ready');
          setAnnouncement('Mevcut geçerli yerleşim daha yüksek veya eşit dolulukta olduğu için korundu.');
          return;
        }
        setResult(nextResult);
        if (baseline && baseline.valid !== false) {
          setPreviousResult(baseline);
          setOptimizedResult(nextResult);
          setComparisonView('optimized');
        }
        setStatus('ready');
        const delta = baseline ? nextResult.totalStones - baseline.totalStones : 0;
        setAnnouncement(
          delta > 0
            ? `Doluluk optimizasyonu tamamlandı: ${nextResult.totalStones} taş (+${delta} taş).`
            : `Doluluk optimizasyonu tamamlandı: ${nextResult.totalStones} taş.`,
        );
      })
      .catch((err: unknown) => {
        explicitRunRef.current = false;
        setIsOptimizing(false);
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (baseline) {
          setResult(baseline);
          setStatus('ready');
        } else {
          setStatus('error');
        }
        setErrorMessage(err instanceof Error ? err.message : 'Optimizasyon tamamlanamadı.');
      });
  }, [
    activeShape,
    selectedSizes, placementSizes,
    settings,
    isOptimizing,
    comparisonView,
    previousResult,
    requestKey,
    isBetterOrEqualResult,
  ]);

  const handleStopOptimization = useCallback(() => {
    explicitRunRef.current = false;
    adapterRef.current?.cancelCurrent(true);
    setIsOptimizing(false);
    setStatus('ready');
    if (optimizationProgress?.bestStones && optimizationProgress.bestStones.length > 0) {
      setStoppedWithBest(true);
      setAnnouncement('Optimizasyon durduruldu. En iyi ara sonucu kullanabilir veya önceki yerleşime dönebilirsiniz.');
    } else {
      setStoppedWithBest(false);
      setAnnouncement('Optimizasyon durduruldu.');
    }
  }, [optimizationProgress]);

  const handleUseBestProgressResult = useCallback(() => {
    if (!optimizationProgress?.bestStones || optimizationProgress.bestStones.length === 0) return;
    explicitRunRef.current = false;
    adapterRef.current?.cancelCurrent(true);
    const bestResult = buildPlacementResultFromStones({
      shape: activeShape,
      stones: optimizationProgress.bestStones,
      sizes: placementSizes,
      settings,
      elapsedMs: optimizationProgress.elapsedMs,
      initialStoneCount: optimizationProgress.initialStoneCount,
      completedVariants: optimizationProgress.currentVariant,
      optimizationLevel: settings.optimizationLevel === 'ultra' ? 'ultra' : 'maximum',
      ratioMode: settings.ratioMode ?? 'balanced',
    });
    const baseline = previousResult ?? latestResultRef.current;
    if (baseline && !isBetterOrEqualResult(bestResult, baseline)) {
      setResult(baseline);
      setPreviousResult(null);
      setOptimizedResult(null);
      setStoppedWithBest(false);
      setIsOptimizing(false);
      setStatus('ready');
      completedKey.current = requestKey;
      setAnnouncement('Mevcut geçerli yerleşim korundu.');
      return;
    }
    setIsOptimizing(false);
    setStoppedWithBest(false);
    setResult(bestResult);
    if (baseline && baseline.valid !== false) {
      setPreviousResult(baseline);
      setOptimizedResult(bestResult);
      setComparisonView('optimized');
    }
    setStatus('ready');
    completedKey.current = requestKey;
    setAnnouncement(`En iyi ara sonuç uygulandı: ${bestResult.totalStones} taş.`);
  }, [optimizationProgress, activeShape, placementSizes, settings, previousResult, requestKey, isBetterOrEqualResult]);

  const handleRevertToPrevious = useCallback(() => {
    explicitRunRef.current = false;
    adapterRef.current?.cancelCurrent(true);
    setIsOptimizing(false);
    setStoppedWithBest(false);
    setOptimizationProgress(null);
    if (previousResult) {
      setResult(previousResult);
      completedKey.current = requestKey;
    }
    setPreviousResult(null);
    setOptimizedResult(null);
    setComparisonView('optimized');
    setStatus('ready');
    setAnnouncement('Önceki yerleşime geri dönüldü.');
  }, [previousResult, requestKey]);

  const handleCommitOptimizedResult = useCallback(() => {
    if (optimizedResult) {
      setResult(optimizedResult);
      completedKey.current = requestKey;
    }
    setPreviousResult(null);
    setOptimizedResult(null);
    setComparisonView('optimized');
    setStoppedWithBest(false);
    setStatus('ready');
    setAnnouncement('Optimize edilmiş yerleşim kalıcı olarak uygulandı.');
  }, [optimizedResult, requestKey]);

  const isLineMode =
    settings.layoutMode === 'line' ||
    settings.layoutMode === 'double-line' ||
    settings.layoutMode === 'multi-line';
  const canOptimizeDensity = settings.layoutMode !== 'density-gradient' && (!settings.contourSizeId || settings.layoutMode==='free-mix') && !activeShape.isOpen && selectedSizes.length > 0 && !isOptimizing;
  const exportReason =
    status !== 'ready' || isOptimizing || !activeResult || completedKey.current !== requestKey
      ? 'Güncel yerleşimin tamamlanmasını bekleyin.'
      : activeResult.totalStones === 0
        ? 'Önce en az bir taş yerleştirin.'
        : activeResult.totalStones > MAX_CUT_EXPORT_STONES
          ? `DXF kesim dışa aktarma en fazla ${MAX_CUT_EXPORT_STONES.toLocaleString('tr-TR')} taş destekler (mevcut: ${activeResult.totalStones.toLocaleString('tr-TR')}).`
          : (activeResult.metrics?.collisionCount ?? 0) > 0 ||
              !activeResult.clearance ||
              activeResult.clearance.stone.violations > 0 ||
              activeResult.clearance.hole.violations > 0
            ? 'İndirmek için taş aralığı ihlallerini giderin.'
            : !isLineMode &&
                ((activeResult.metrics?.boundaryViolationCount ?? 0) > 0 ||
                  !activeResult.boundary ||
                  activeResult.boundary.stoneViolations > 0 ||
                  activeResult.boundary.holeViolations > 0)
              ? 'İndirmek için taş sınırı ihlallerini giderin.'
              : null;
  const canExportDxf = exportReason === null;

  const handleExportDxf = useCallback(async () => {
    if (!canExportDxf || !activeResult || exporting.current) return;
    if (activeResult.totalStones > MAX_CUT_EXPORT_STONES) {
      setErrorMessage(`DXF kesim dışa aktarma en fazla ${MAX_CUT_EXPORT_STONES.toLocaleString('tr-TR')} taş destekler.`);
      return;
    }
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
          body: JSON.stringify({ stones: activeResult.stones, gap: settings.gap, heightMm: activeShape.heightMm, reference: shapeToDxfReference(activeShape) }),
        });
        if (response.status === 404) {
          throw new Error('Sunucu DXF uç noktası (/api/export/dxf) henüz Worker tarafında etkinleştirilmedi; daha sonra tekrar deneyin.');
        }
        const data = (await response.json()) as { dxf?: string; license?: EvaluatedLicense; error?: string };
        if (!response.ok || !data.dxf || !data.license) throw new Error(data.error || 'DXF indirilemedi.');
        dxfText = data.dxf;
        updatedLicense = data.license;
      } else {
        dxfText = buildCutDxfExport(activeResult.stones, activeShape.name, {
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
        `Kesim DXF indirildi: ${cutDxfFilename(activeShape.name)} (${activeResult.stones.length} delik). ${formatLicenseBadge(updatedLicense)}`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'DXF dosyası oluşturulamadı.';
      setErrorMessage(msg);
      await refreshActiveLicense();
      setLicenseDialogOpen(true);
    } finally {
      exporting.current = false;
    }
  }, [activeResult, activeLicense, backendMode, activeShape, refreshActiveLicense, canExportDxf, settings.gap]);

  const handleChangeMockup = useCallback((next: ProductMockupConfig | null) => {
    setMockup(next);
    saveLocalMockup(next);
  }, []);

  const handleChangeCostConfig = useCallback((next: StoneCostConfig) => {
    setCostConfig(next);
    saveCostConfig(next);
  }, []);

  const mirroredView = useMemo(() => {
    if (!pairMirrorActive || !activeResult) {
      return { shape: activeShape, result: activeResult };
    }
    const mirrored = mirrorShapeAndStones(activeShape, activeResult.stones);
    return {
      shape: mirrored.shape,
      result: { ...activeResult, stones: mirrored.stones },
    };
  }, [pairMirrorActive, activeShape, activeResult]);

  const handleExportBatchItem = useCallback(
    async (item: GradedShoeSizeResult) => {
      if (!item.exportable || exporting.current) return;
      if (!activeLicense) {
        setErrorMessage('DXF indirmek için giriş yap.');
        setLicenseDialogOpen(true);
        return;
      }
      exporting.current = true;
      try {
        let dxfText: string;
        let updatedLicense: EvaluatedLicense;
        const fileNameBase = `${item.shape.name}-${item.side === 'left' ? 'sol' : 'sag'}`;
        if (backendMode === 'cloudflare') {
          const response = await fetch('/api/export/dxf', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              stones: item.result.stones,
              gap: settings.gap,
              heightMm: item.shape.heightMm,
              reference: shapeToDxfReference(item.shape),
            }),
          });
          const data = (await response.json()) as { dxf?: string; license?: EvaluatedLicense; error?: string };
          if (!response.ok || !data.dxf || !data.license) throw new Error(data.error || 'DXF indirilemedi.');
          dxfText = data.dxf;
          updatedLicense = data.license;
        } else {
          dxfText = buildCutDxfExport(item.result.stones, fileNameBase, {
            heightMm: item.shape.heightMm,
            includeReference: true,
            shape: item.shape,
          }).dxfText;
          updatedLicense = await consumeOneDownload(backendMode, activeLicense.licenseKey);
        }
        setActiveLicense(updatedLicense);
        const blob = new Blob([dxfText], { type: 'application/dxf;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = cutDxfFilename(fileNameBase);
        document.body.appendChild(link);
        link.click();
        link.remove();
        const revoke = URL.revokeObjectURL.bind(URL);
        window.setTimeout(() => revoke(url), 1000);
        setAnnouncement(`${cutDxfFilename(fileNameBase)} indirildi.`);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Toplu DXF dosyası indirilemedi.');
        await refreshActiveLicense();
      } finally {
        exporting.current = false;
      }
    },
    [activeLicense, backendMode, settings.gap, refreshActiveLicense],
  );

  useEffect(() => {
    if (!started || draft !== null || status !== 'ready' || isOptimizing || !activeResult || completedKey.current !== requestKey) {
      return;
    }
    const timer = window.setTimeout(() => {
      saveAutosaveDraft({
        shape: activeShape,
        settings,
        catalog: stoneCatalog,
        result: activeResult,
        rawDxfSource: activeShape.id === 'custom-svg' ? rawDxfSource : null,
        displayMode,
        manualEdits: hasManualEdits,
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [started, draft, status, isOptimizing, activeResult, requestKey, activeShape, settings, stoneCatalog, rawDxfSource, displayMode, hasManualEdits]);

  const setup=draft!==null;
  return (
    <div className={setup ? 'setup-shell' : 'studio-shell'}>
      {setup ? <PlacementSetup shape={draft.shape} catalog={stoneCatalog} settings={settings}
        error={svgImportError || errorMessage} onAccount={()=>setLicenseDialogOpen(true)}
        onFile={handleUploadSvgFile} onProject={handleOpenProject}
        onShape={shape=>{setSvgImportError(null);setErrorMessage(null);setDraft({shape});}}
        onCancel={started?()=>setDraft(null):undefined} onStart={startPlacement}/> : <>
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
        onOptimizeDensity={handleOptimizeDensity}
        canOptimizeDensity={canOptimizeDensity}
        isOptimizing={isOptimizing}
        canExportDxf={canExportDxf}
        exportReason={exportReason}
        onExportDxf={() => void handleExportDxf()}
        licenseLabel={activeLicense ? formatLicenseBadge(activeLicense) : 'Hesap'}
        licenseActive={Boolean(activeLicense?.canDownload)}
        onOpenLicenseDialog={() => setLicenseDialogOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        announcement={announcement}
      />

      {recoveryDraft && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950"
        >
          <span>
            Önceki oturumdan otomatik kaydedilmiş çalışma bulundu ({recoveryDraft.shape.name} ·{' '}
            {recoveryDraft.result.totalStones} taş).
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRestoreAutosave}
              className="rounded-lg bg-amber-700 px-3 py-1 font-semibold text-white hover:bg-amber-800"
            >
              Çalışmayı Kurtar
            </button>
            <button
              type="button"
              onClick={handleDismissAutosave}
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-medium text-amber-900 hover:bg-amber-100"
            >
              Yoksay
            </button>
          </div>
        </div>
      )}

      <div className="studio-workspace">
        <LeftSidebar
          onSaveProject={handleSaveProject}
          onOpenProject={handleOpenProject}
          projectSaveEnabled={status === 'ready' && !isOptimizing && !!activeResult && completedKey.current === requestKey}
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
          layoutModes={activeShape.isOpen ? LAYOUT_MODES.filter(m=>m.id==='line'||m.id==='double-line'||m.id==='multi-line') : LAYOUT_MODES}
          selectedLayoutMode={settings.layoutMode}
          onSelectLayoutMode={handleSelectLayoutMode}
          regions={regions}
          onChangeRegions={(next) => {
            if (!confirmRecalculation()) return;
            setRegions(next);
          }}
        />

        <PreviewCanvas
          shape={mirroredView.shape}
          layoutModeName={LAYOUT_MODES.find((m) => m.id === settings.layoutMode)?.name}
          result={mirroredView.result}
          status={status}
          optimizationProgress={isOptimizing ? optimizationProgress : null}
          errorMessage={errorMessage}
          displayMode={displayMode}
          zoom={zoom}
          onChangeZoom={setZoom}
          pan={pan}
          onChangePan={setPan}
          mockup={mockup}
          tools={{
            tool, select:selectTool, commit:commitEdits, serial:()=>++editSerial.current, catalog:stoneCatalog, size:manualSize, choose:setManualSizeId,
            settings, update:handleUpdateSettings, ready, open:!!activeShape.isOpen, message:feedback,
            undo:history.cursor > history.floor ? () => stepHistory(-1) : (settingsHistory.past.length > 0 ? handleUndoSettings : undefined),
            redo:history.cursor < history.edits.length ? () => stepHistory(1) : (settingsHistory.future.length > 0 ? handleRedoSettings : undefined),
          }}
          editPoint={editPoint}
        />

        <RightInspector
          shape={activeShape}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onRerunWithNewSeed={handleRerunWithNewSeed}
          onChangeRatio={handleChangeRatio}
          onNormalizeRatios={handleNormalizeRatios}
          canUndoSettings={settingsHistory.past.length > 0}
          canRedoSettings={settingsHistory.future.length > 0}
          onUndoSettings={handleUndoSettings}
          onRedoSettings={handleRedoSettings}
          selectedSizes={selectedSizes}
          catalog={stoneCatalog}
          summarySizes={summarySizes}
          result={activeResult}
          isOptimizing={isOptimizing}
          optimizationProgress={optimizationProgress}
          stoppedWithBest={stoppedWithBest}
          onStopOptimization={handleStopOptimization}
          onUseBestProgressResult={handleUseBestProgressResult}
          previousResult={previousResult}
          optimizedResult={optimizedResult}
          comparisonView={comparisonView}
          onSelectComparisonView={setComparisonView}
          onRevertToPrevious={handleRevertToPrevious}
          onCommitOptimizedResult={handleCommitOptimizedResult}
          mockup={mockup}
          onChangeMockup={handleChangeMockup}
          costConfig={costConfig}
          onChangeCostConfig={handleChangeCostConfig}
          pairMirrorActive={pairMirrorActive}
          onTogglePairMirror={() => setPairMirrorActive((prev) => !prev)}
          onExportBatchItem={handleExportBatchItem}
        />
      </div>

      </>}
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

      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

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




