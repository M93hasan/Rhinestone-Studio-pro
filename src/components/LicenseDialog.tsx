import { useEffect, useRef, useState } from 'react';
import { GoogleSignIn } from './GoogleSignIn';
import { PasswordSignIn } from './PasswordSignIn';
import { CheckCircle2, KeyRound, UserPlus, X } from 'lucide-react';
import type { BackendMode, EvaluatedLicense } from '../types/license';
import { getLicenseBlockedMessage } from '../services/licenseClient';

interface LicenseDialogProps {
  open: boolean;
  onClose: () => void;
  backendMode: BackendMode;
  activeLicense: EvaluatedLicense | null;
  onActivateKey: (licenseKey: string) => Promise<void>;
  onSignedIn: () => Promise<void>;
  onSignedOut: () => Promise<void>;
  onRegisterTrial: (input: { fullName: string; email: string; company?: string }) => Promise<void>;
}

export function LicenseDialog({
  open,
  onClose,
  backendMode,
  activeLicense,
  onActivateKey,
  onRegisterTrial,
  onSignedIn,
  onSignedOut,
}: LicenseDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [keyInput, setKeyInput] = useState(activeLicense?.licenseKey ?? '');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (activeLicense?.licenseKey) setKeyInput(activeLicense.licenseKey);
  }, [activeLicense?.licenseKey]);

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

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await onActivateKey(keyInput);
      setFeedback('Lisans anahtarı doğrulandı ve oturuma uygulandı.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lisans doğrulanamadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await onRegisterTrial({ fullName, email, company });
      setFullName('');
      setEmail('');
      setCompany('');
      setFeedback('Yeni kullanıcı kaydı oluşturuldu: 5 ücretsiz SVG indirme hakkı tanımlandı.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kayıt oluşturulamadı.');
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return <dialog ref={dialogRef} className="hidden" aria-labelledby="license-dialog-title" />;
  }

  const blockedReason = activeLicense && !activeLicense.canDownload ? getLicenseBlockedMessage(activeLicense) : null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="license-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-0 text-[var(--studio-ink)] shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-[var(--studio-border)] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[var(--studio-accent)]" aria-hidden="true" />
          <h2 id="license-dialog-title" className="text-base font-semibold">
            Giriş Yap
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Lisans penceresini kapat"
          className="rounded-lg p-1.5 text-[var(--studio-muted)] hover:bg-[var(--studio-surface-subtle)] hover:text-[var(--studio-ink)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex max-h-[80dvb] flex-col gap-4 overflow-y-auto p-5 text-sm">
        <div className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--studio-muted)]">
              Hesap Durumu
            </span>
            <span
              className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                activeLicense?.canDownload
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-red-100 text-[var(--studio-danger)]'
              }`}
            >
              {activeLicense?.canDownload ? 'İndirme Açık' : 'İndirme Kapalı'}
            </span>
          </div>

          {activeLicense ? (
            <div className="mt-2 space-y-1 text-xs">
              <p>
                <strong>Kullanıcı:</strong> {activeLicense.fullName} ({activeLicense.email})
              </p>
              {backendMode === 'local' && <p className="font-mono-num"><strong>Anahtar:</strong> {activeLicense.licenseKey}</p>}
              <p>
                <strong>Plan:</strong>{' '}
                {activeLicense.licenseType === 'lifetime'
                  ? 'Süresiz Lisans (Sınırsız indirme)'
                  : activeLicense.licenseType === 'timed'
                    ? `Süreli Lisans · ${activeLicense.remainingDays ?? 0} gün kaldı`
                    : `Başlangıç / Kotalı · ${activeLicense.remainingDownloads ?? 0} / ${activeLicense.downloadLimit ?? 5} indirme hakkı kaldı`}
              </p>
              {blockedReason && (
                <p role="alert" className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-[var(--studio-danger)]">
                  {blockedReason}
                </p>
              )}
            </div>
          ) : (
            <p className="mt-2 text-xs text-[var(--studio-muted)]">Henüz aktif lisans seçilmedi.</p>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-[var(--studio-danger-soft)] px-3 py-2 text-xs text-[var(--studio-danger)]">
            {error}
          </p>
        )}

        {feedback && (
          <p role="status" className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{feedback}</span>
          </p>
        )}

        {backendMode === 'cloudflare' ? (
          activeLicense ? <button type="button" onClick={() => void onSignedOut()} className="rounded-lg border px-3 py-2">Google hesabından çıkış yap</button>
            : <div className="space-y-4"><GoogleSignIn onSignedIn={onSignedIn} /><PasswordSignIn onSignedIn={onSignedIn} /></div>
        ) : <>
        <form onSubmit={handleActivate} className="space-y-2 rounded-xl border border-[var(--studio-border)] p-3.5">
          <label htmlFor="license-key-input" className="block text-xs font-semibold text-[var(--studio-ink)]">
            Lisans Anahtarı ile Giriş / Doğrula
          </label>
          <div className="flex gap-2">
            <input
              id="license-key-input"
              type="text"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="RSP-XXXX-XXXX-XXXX"
              className="font-mono-num flex-1 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] px-3 py-1.5 text-xs uppercase"
              required
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[var(--studio-accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--studio-accent-strong)] disabled:opacity-60"
            >
              Doğrula
            </button>
          </div>
        </form>

        <form onSubmit={handleRegister} className="space-y-2.5 rounded-xl border border-[var(--studio-border)] p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--studio-ink)]">
            <UserPlus className="h-3.5 w-3.5 text-[var(--studio-teal)]" aria-hidden="true" />
            <span>Yeni Kullanıcı Kaydı (5 Ücretsiz İndirme Hakkı)</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label htmlFor="trial-fullname" className="mb-1 block text-[11px] font-medium text-[var(--studio-muted)]">
                Ad Soyad
              </label>
              <input
                id="trial-fullname"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Örn. Ahmet Yılmaz"
                className="w-full rounded-lg border border-[var(--studio-border)] px-2.5 py-1.5 text-xs"
                required
              />
            </div>
            <div>
              <label htmlFor="trial-email" className="mb-1 block text-[11px] font-medium text-[var(--studio-muted)]">
                E-posta
              </label>
              <input
                id="trial-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ahmet@ornek.com"
                className="w-full rounded-lg border border-[var(--studio-border)] px-2.5 py-1.5 text-xs"
                required
              />
            </div>
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label htmlFor="trial-company" className="mb-1 block text-[11px] font-medium text-[var(--studio-muted)]">
                Atölye / Firma (İsteğe bağlı)
              </label>
              <input
                id="trial-company"
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Firma adı"
                className="w-full rounded-lg border border-[var(--studio-border)] px-2.5 py-1.5 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg border border-[var(--studio-border-strong)] bg-[var(--studio-surface-subtle)] px-3.5 py-1.5 text-xs font-semibold text-[var(--studio-ink)] hover:bg-white disabled:opacity-60"
            >
              5 Hak ile Başla
            </button>
          </div>
        </form>
        </>}
      </div>
    </dialog>
  );
}

