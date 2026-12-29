import { useState, useRef, useImperativeHandle } from 'react';
import type { StoneSizeSpec } from '../types/studio';

type Props = { ref?: React.Ref<{ edit: (id: string) => void }>; catalog: StoneSizeSpec[]; onSave: (stone: StoneSizeSpec) => void };

export function StoneCatalogEditor({ catalog, onSave, ref }: Props) {
  const [selected, setSelected] = useState('new');
  const [name, setName] = useState('');
  const [stone, setStone] = useState('');
  const panel = useRef<HTMLDetailsElement>(null);
  const diameter = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState('');
  useImperativeHandle(ref, () => ({ edit(id) {
    select(id);
    if (panel.current) panel.current.open = true;
    diameter.current?.focus();
    diameter.current?.select();
  } }));
  const [error, setError] = useState('');

  function select(id: string) {
    const item = catalog.find((entry) => entry.id === id);
    setSelected(id); setName(item?.ssCode ?? ''); setStone(item ? String(item.stoneDiameter) : ''); setNotice(''); setError('');
  }
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const actual = Number(stone), cleanName = name.trim();
    if (!cleanName || cleanName.length > 40 || !Number.isFinite(actual) || actual < 0.1 || actual > 100) {
      setError('Taş adı ve 0,1–100 mm arasında bir ölçü girin.'); return;
    }
    if (selected === 'new' && catalog.length >= 150) { setError('En fazla 150 taş boyu eklenebilir.'); return; }
    const previous = catalog.find((item) => item.id === selected);
    onSave({ id: previous?.id ?? `custom-${crypto.randomUUID()}`, ssCode: cleanName, label: previous?.label ?? 'Özel', colorHex: previous?.colorHex ?? '#7c3aed', stoneDiameter: actual, holeDiameter: actual });
    if (!previous) select('new'); else setError('');
    setNotice(cleanName + ' · ' + actual + ' mm uygulandı.');
  }

  return <details ref={panel} className="mt-3 rounded-xl border border-[var(--studio-border)] p-3">
    <summary className="cursor-pointer text-sm font-semibold">Taş ölçülerini düzenle / ekle</summary>
    <form onSubmit={submit} className="mt-3 flex flex-col gap-2 text-xs">
      <label>Taş boyu<select aria-label="Düzenlenecek taş boyu" value={selected} onChange={(e) => select(e.target.value)} className="mt-1 w-full rounded border border-[var(--studio-border)] bg-[var(--studio-surface)] p-2"><option value="new">Yeni taş ekle</option>{catalog.map((item) => <option key={item.id} value={item.id}>{item.ssCode}</option>)}</select></label>
      <label>Taş adı<input aria-label="Taş adı" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded border border-[var(--studio-border)] bg-[var(--studio-surface)] p-2" /></label>
      <label>Gerçek taş çapı (mm)<input ref={diameter} aria-label="Gerçek taş çapı (mm)" type="number" min="0.1" max="100" step="0.01" required value={stone} onChange={(e) => { setStone(e.target.value); setNotice(''); }} className="mt-1 w-full rounded border border-[var(--studio-border)] bg-[var(--studio-surface)] p-2" /></label>
      {notice && <p aria-live="polite" className="text-emerald-700">{notice}</p>}
      {error && <p role="alert" className="text-[var(--studio-danger)]">{error}</p>}
      <button type="submit" className="studio-interactive rounded border border-[var(--studio-border)] p-2 font-semibold">{selected === 'new' ? 'Kataloğa ekle' : 'Ölçüleri kaydet'}</button>
      <p className="text-[var(--studio-muted)]">SS ölçüleri üreticiye göre değişebilir. Ölçtüğün çapı gir. Lazer aynı çapı kullanır. Ölçüler bu tarayıcıda saklanır.</p>
    </form>
  </details>;
}
