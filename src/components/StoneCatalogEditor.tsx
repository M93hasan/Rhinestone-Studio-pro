import { useState } from 'react';
import type { StoneSizeSpec } from '../types/studio';

type Props = { catalog: StoneSizeSpec[]; onSave: (stone: StoneSizeSpec) => boolean | void };

export function StoneCatalogEditor({ catalog, onSave }: Props) {
  const [selected, setSelected] = useState('new');
  const [name, setName] = useState('');
  const [stone, setStone] = useState('');
  const [hole, setHole] = useState('');
  const [color, setColor] = useState('#7c3aed');
  const [error, setError] = useState('');

  function select(id: string) {
    const item = catalog.find((entry) => entry.id === id);
    setSelected(id); setName(item?.ssCode ?? ''); setStone(item ? String(item.stoneDiameter) : ''); setHole(item ? String(item.holeDiameter) : ''); setColor(item?.colorHex ?? '#7c3aed'); setError('');
  }
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const actual = Number(stone), cut = Number(hole), cleanName = name.trim();
    if (!cleanName || cleanName.length > 40 || !Number.isFinite(actual) || actual < 0.1 || actual > 100 || !Number.isFinite(cut) || cut < 0.1 || cut > 100) {
      setError('Taş adı girin; taş ve delik çapları 0,1–100 mm arasında olmalı.'); return;
    }
    if (selected === 'new' && catalog.length >= 150) { setError('En fazla 150 taş boyu eklenebilir.'); return; }
    const previous = catalog.find((item) => item.id === selected);
    const applied = onSave({ id: previous?.id ?? `custom-${crypto.randomUUID()}`, ssCode: cleanName, label: previous?.label ?? 'Özel', colorHex: color, stoneDiameter: actual, holeDiameter: cut });
    if (applied === false) return;
    if (!previous) select('new'); else setError('');
  }

  return <details className="mt-3 rounded-xl border border-[var(--studio-border)] p-3">
    <summary className="cursor-pointer text-sm font-semibold">Taş ölçülerini düzenle / ekle</summary>
    <form onSubmit={submit} className="mt-3 flex flex-col gap-2 text-xs">
      <label>Taş boyu<select aria-label="Düzenlenecek taş boyu" value={selected} onChange={(e) => select(e.target.value)} className="mt-1 w-full rounded border border-[var(--studio-border)] bg-[var(--studio-surface)] p-2"><option value="new">Yeni taş ekle</option>{catalog.map((item) => <option key={item.id} value={item.id}>{item.ssCode}</option>)}</select></label>
      <label>Taş adı<input aria-label="Taş adı" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded border border-[var(--studio-border)] bg-[var(--studio-surface)] p-2" /></label>
      <label>Gerçek taş çapı (mm)<input aria-label="Gerçek taş çapı (mm)" type="number" min="0.1" max="100" step="0.01" required value={stone} onChange={(e) => setStone(e.target.value)} className="mt-1 w-full rounded border border-[var(--studio-border)] bg-[var(--studio-surface)] p-2" /></label>
      <label>Lazer delik çapı (mm)<input aria-label="Lazer delik çapı (mm)" type="number" min="0.1" max="100" step="0.01" required value={hole} onChange={(e) => setHole(e.target.value)} className="mt-1 w-full rounded border border-[var(--studio-border)] bg-[var(--studio-surface)] p-2" /></label>
      <label>Taş rengi <input aria-label="Taş rengi" type="color" value={color} onChange={(e) => setColor(e.target.value)} className="ml-2 h-8 w-14 align-middle" /></label>
      {error && <p role="alert" className="text-[var(--studio-danger)]">{error}</p>}
      <button type="submit" className="studio-interactive rounded border border-[var(--studio-border)] p-2 font-semibold">{selected === 'new' ? 'Taş ekle' : 'Ölçüleri kaydet'}</button>
      <p className="text-[var(--studio-muted)]">SS ölçüleri yaklaşık değerlerdir; üreticiye göre değişebilir. Taş ve delik çapını ayrı düzenleyin. Ölçüler bu tarayıcıda saklanır.</p>
    </form>
  </details>;
}
