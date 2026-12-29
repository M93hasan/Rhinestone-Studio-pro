import {measure} from '../services/forms';
import type { StoneSizeSpec } from '../types/studio';

export function ContourChoice({catalog, value, onChange}: {
  catalog: StoneSizeSpec[];
  value?: string;
  onChange: (id?: string) => void;
}) {
  return <div className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-3 text-sm">
    <label className="flex cursor-pointer items-center gap-2 font-semibold">
      <input type="checkbox" checked={!!value} onChange={e=>onChange(e.target.checked ? catalog[0]?.id : undefined)}/>
      Kontura da taş diz
    </label>
    {value && <label className="mt-2 flex flex-wrap items-center gap-2 text-xs">Kontur taşı
      <select className="min-w-0 flex-1 rounded-lg border border-[var(--studio-border)] bg-white p-2"
        value={value} onChange={e=>onChange(e.target.value)}>
        {catalog.map(s=><option key={s.id} value={s.id}>{s.ssCode} · {measure(s)}</option>)}
      </select>
    </label>}
    <p className="mt-1 text-xs text-[var(--studio-muted)]">Dış sınır ve iç boşluklar için ayrı bir taş boyu seçebilirsin.</p>
  </div>;
}
