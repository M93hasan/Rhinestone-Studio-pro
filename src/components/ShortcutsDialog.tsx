import { useEffect, useRef } from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutsDialogProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: Array<{ title: string; items: Array<{ keys: string; desc: string }> }> = [
  {
    title: 'Tuval Araçları',
    items: [
      { keys: 'V', desc: 'Seç ve düzenle aracı' },
      { keys: 'H', desc: 'Tuvali kaydır (Pan)' },
      { keys: 'Space + Sürükle', desc: 'Geçici tuval kaydırma' },
      { keys: 'Fare Tekerleği', desc: 'İmleç odaklı yakınlaştır / uzaklaştır' },
      { keys: 'A', desc: 'Tek tek taş ekleme aracı' },
      { keys: 'E', desc: 'Taş silgi aracı' },
      { keys: 'B', desc: 'Taş fırçası (Sıklaştır / Seyrelt / Dağıt)' },
      { keys: 'M', desc: 'Milimetre ölçüm cetveli' },
    ],
  },
  {
    title: 'Seçim ve Düzenleme',
    items: [
      { keys: 'Ctrl / Cmd + A', desc: 'Tüm taşları seç' },
      { keys: 'Shift / Ctrl + Tık', desc: 'Çoklu seçime ekle veya çıkar' },
      { keys: 'Yön Tuşları', desc: 'Seçili taşları 0,1 mm taşı' },
      { keys: 'Shift + Yön Tuşları', desc: 'Seçili taşları 1,0 mm taşı' },
      { keys: 'Delete', desc: 'Seçili taşları sil' },
      { keys: 'Esc', desc: 'Seçimi veya aktif işlemi iptal et' },
      { keys: 'Sağ Tık', desc: 'Tuval bağlam menüsü' },
    ],
  },
  {
    title: 'Geçmiş ve Yönetim',
    items: [
      { keys: 'Ctrl / Cmd + Z', desc: 'Son taş veya parametre işlemini geri al' },
      { keys: 'Ctrl / Cmd + Y', desc: 'Geri alınan işlemi yinele' },
      { keys: 'Ctrl + Shift + A', desc: 'Yönetici panelini aç / kapat' },
    ],
  },
];

export function ShortcutsDialog({ open, onClose }: ShortcutsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  }, [open]);

  if (!open) {
    return <dialog ref={dialogRef} className="hidden" aria-labelledby="shortcuts-dialog-title" />;
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="shortcuts-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-0 text-[var(--studio-ink)] shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-[var(--studio-border)] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Keyboard className="h-4 w-4 text-[var(--studio-accent)]" aria-hidden="true" />
          <h2 id="shortcuts-dialog-title" className="text-base font-semibold">
            Klavye Kısayolları Rehberi
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Kısayol rehberini kapat"
          className="rounded-lg p-1.5 text-[var(--studio-muted)] hover:bg-[var(--studio-surface-subtle)] hover:text-[var(--studio-ink)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid max-h-[75dvb] gap-4 overflow-y-auto p-5 sm:grid-cols-2">
        {SHORTCUT_GROUPS.map((group) => (
          <section key={group.title} className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-3">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--studio-muted)]">
              {group.title}
            </h3>
            <dl className="space-y-1.5 text-xs">
              {group.items.map((item) => (
                <div key={item.keys} className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--studio-ink)]">{item.desc}</dt>
                  <dd className="font-mono-num shrink-0 rounded border border-[var(--studio-border)] bg-white px-1.5 py-0.5 text-[11px] font-semibold text-[var(--studio-accent-strong)]">
                    {item.keys}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </dialog>
  );
}
