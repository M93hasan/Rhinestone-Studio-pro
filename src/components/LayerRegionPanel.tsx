import { useState } from 'react';
import { Eye, EyeOff, Layers, Lock, Plus, Trash2, Unlock } from 'lucide-react';
import { LAYOUT_MODES } from '../data/presets';
import type { StudioRegionLayer } from '../services/layersAndRegions';
import type { LayoutModeId, StoneSizeSpec } from '../types/studio';

interface LayerRegionPanelProps {
  regions: StudioRegionLayer[];
  catalog: StoneSizeSpec[];
  defaultSizeIds: string[];
  defaultLayoutMode: LayoutModeId;
  onChangeRegions: (next: StudioRegionLayer[]) => void;
}

const REGION_MODES: LayoutModeId[] = [
  'free-mix',
  'grid',
  'honeycomb',
  'diagonal-rows',
  'contour',
  'circular',
  'spiral',
  'mosaic',
];

export function LayerRegionPanel({
  regions,
  catalog,
  defaultSizeIds,
  defaultLayoutMode,
  onChangeRegions,
}: LayerRegionPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);

  const handleAddRegion = () => {
    const index = regions.length + 1;
    const isSecond = index === 2;
    const next: StudioRegionLayer = {
      id: `region-${Date.now()}-${index}`,
      name: `Bölge ${index}`,
      visible: true,
      locked: false,
      boundsPct: isSecond
        ? { x0: 0, y0: 50, x1: 100, y1: 100 }
        : index === 1
          ? { x0: 0, y0: 0, x1: 100, y1: 50 }
          : { x0: 10, y0: 10, x1: 90, y1: 90 },
      layoutMode: REGION_MODES.includes(defaultLayoutMode) ? defaultLayoutMode : 'free-mix',
      selectedSizeIds: defaultSizeIds.length > 0 ? [...defaultSizeIds] : [catalog[0]?.id ?? 'ss10'],
    };
    onChangeRegions([...regions, next]);
  };

  const updateRegion = (id: string, patch: Partial<StudioRegionLayer>) => {
    onChangeRegions(regions.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  return (
    <section aria-labelledby="heading-layers-regions" className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="heading-layers-regions"
          className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--studio-muted)]"
        >
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Katman &amp; Bölgeler</span>
        </h2>
        <button
          type="button"
          onClick={handleAddRegion}
          className="studio-interactive inline-flex items-center gap-1 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] px-2 py-1 text-xs font-semibold text-[var(--studio-ink)]"
        >
          <Plus className="h-3.5 w-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
          <span>Bölge Ekle</span>
        </button>
      </div>

      {regions.length === 0 ? (
        <p className="text-xs text-[var(--studio-muted)]">
          Tek katman aktif. Farklı alanlara ayrı taş ve dizim atamak için bölge ekleyin.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {regions.map((region) => (
            <div
              key={region.id}
              className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-1.5">
                {editingId === region.id ? (
                  <input
                    type="text"
                    aria-label="Katman adı"
                    value={region.name}
                    onChange={(e) => updateRegion(region.id, { name: e.target.value })}
                    onBlur={() => setEditingId(null)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setEditingId(null);
                    }}
                    autoFocus
                    className="min-w-0 flex-1 rounded border border-[var(--studio-accent)] bg-white px-1.5 py-0.5 text-xs font-semibold"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingId(region.id)}
                    title="Yeniden adlandırmak için tıklayın"
                    className="truncate text-left font-semibold text-[var(--studio-ink)] hover:underline"
                  >
                    {region.name}
                  </button>
                )}

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={region.visible ? `${region.name} gizle` : `${region.name} göster`}
                    aria-pressed={region.visible}
                    onClick={() => updateRegion(region.id, { visible: !region.visible })}
                    className="rounded p-1 hover:bg-white"
                  >
                    {region.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-[var(--studio-muted)]" />}
                  </button>
                  <button
                    type="button"
                    aria-label={region.locked ? `${region.name} kilidini aç` : `${region.name} kilitle`}
                    aria-pressed={region.locked}
                    onClick={() => updateRegion(region.id, { locked: !region.locked })}
                    className="rounded p-1 hover:bg-white"
                  >
                    {region.locked ? <Lock className="h-3.5 w-3.5 text-amber-700" /> : <Unlock className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    aria-label={`${region.name} sil`}
                    onClick={() => onChangeRegions(regions.filter((r) => r.id !== region.id))}
                    className="rounded p-1 text-[var(--studio-danger)] hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <label className="flex flex-col gap-0.5 text-[11px] text-[var(--studio-muted)]">
                  <span>Yerleşim</span>
                  <select
                    aria-label={`${region.name} yerleşimi`}
                    value={region.layoutMode}
                    onChange={(e) => updateRegion(region.id, { layoutMode: e.target.value as LayoutModeId })}
                    className="rounded border border-[var(--studio-border)] bg-white px-1.5 py-1 text-[11px] text-[var(--studio-ink)]"
                  >
                    {LAYOUT_MODES.filter((m) => REGION_MODES.includes(m.id)).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-0.5 text-[11px] text-[var(--studio-muted)]">
                  <span>Ana Taş</span>
                  <select
                    aria-label={`${region.name} taşı`}
                    value={region.selectedSizeIds[0] ?? catalog[0]?.id}
                    onChange={(e) => updateRegion(region.id, { selectedSizeIds: [e.target.value] })}
                    className="rounded border border-[var(--studio-border)] bg-white px-1.5 py-1 text-[11px] text-[var(--studio-ink)]"
                  >
                    {catalog.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.ssCode}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="mt-2 grid grid-cols-4 gap-1 text-[10px]">
                {(
                  [
                    ['x0', 'Sol %'],
                    ['x1', 'Sağ %'],
                    ['y0', 'Üst %'],
                    ['y1', 'Alt %'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex flex-col text-[var(--studio-muted)]">
                    <span>{label}</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={region.boundsPct[key]}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                        updateRegion(region.id, {
                          boundsPct: { ...region.boundsPct, [key]: val },
                        });
                      }}
                      className="font-mono-num rounded border border-[var(--studio-border)] bg-white px-1 py-0.5 text-[11px] text-[var(--studio-ink)]"
                    />
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
