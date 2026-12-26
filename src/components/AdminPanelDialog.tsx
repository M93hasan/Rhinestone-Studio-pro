import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Cloud,
  Copy,
  Infinity as InfinityIcon,
  Lock,
  LogOut,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import type { BackendMode, EvaluatedLicense, LicenseType } from '../types/license';
import { GoogleSignIn } from './GoogleSignIn';
import {
  STARTER_DOWNLOAD_LIMIT,
  createAdminUserLicense,
  fetchAdminLicenses,
  loginAdmin,
  updateAdminLicense,
  updateAdminUserStatus,
} from '../services/licenseClient';

interface AdminPanelDialogProps {
  open: boolean;
  onClose: () => void;
  backendMode: BackendMode;
  onChangeBackendMode: (mode: BackendMode) => void;
  activeLicenseKey: string | null;
  onUseLicenseKey: (licenseKey: string) => Promise<void>;
  onRefreshActiveLicense: () => Promise<void>;
}

const STATE_LABELS: Record<EvaluatedLicense['effectiveState'], { text: string; tone: string }> = {
  active: { text: 'Etkin', tone: 'bg-emerald-100 text-emerald-800' },
  quota_exhausted: { text: 'Hak Doldu', tone: 'bg-amber-100 text-amber-900' },
  expired: { text: 'Süresi Doldu', tone: 'bg-red-100 text-red-800' },
  suspended: { text: 'Askıda', tone: 'bg-stone-200 text-stone-800' },
  revoked: { text: 'İptal', tone: 'bg-red-100 text-red-800' },
  user_suspended: { text: 'Hesap Askıda', tone: 'bg-stone-200 text-stone-800' },
};

export function AdminPanelDialog({
  open,
  onClose,
  backendMode,
  onChangeBackendMode,
  activeLicenseKey,
  onUseLicenseKey,
  onRefreshActiveLicense,
}: AdminPanelDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [adminAccount, setAdminAccount] = useState('');
  const [adminToken, setAdminToken] = useState('');
  const [authenticatedAccount, setAuthenticatedAccount] = useState<string | null>(null);
  const [googleAdmin, setGoogleAdmin] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [licenses, setLicenses] = useState<EvaluatedLicense[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Yeni kullanıcı formu
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [newLicenseType, setNewLicenseType] = useState<LicenseType>('quota');
  const [durationDays, setDurationDays] = useState(30);
  const [downloadLimit, setDownloadLimit] = useState(STARTER_DOWNLOAD_LIMIT);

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

  const acceptGoogleAdmin = useCallback(async () => {
    const response = await fetch('/api/auth/me');
    const session = await response.json() as { isAdmin?: boolean; license?: EvaluatedLicense };
    if (!response.ok || !session.isAdmin || !session.license) throw new Error('Bu Google hesabının yönetici yetkisi yok.');
    setAdminToken('');
    setGoogleAdmin(true);
    setAuthenticatedAccount(session.license.fullName);
    setLoginError(null);
    await onRefreshActiveLicense();
  }, [onRefreshActiveLicense]);

  useEffect(() => {
    if (!open || backendMode !== 'cloudflare') return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch('/api/auth/me');
        if (!response.ok) return;
        const session = await response.json() as { isAdmin?: boolean; license?: EvaluatedLicense };
        if (!cancelled && session.isAdmin && session.license) {
          setGoogleAdmin(true);
          setAdminToken('');
          setAuthenticatedAccount(session.license.fullName);
        }
      } catch { /* Oturum henüz açılmamış olabilir. */ }
    })();
    return () => { cancelled = true; };
  }, [open, backendMode]);

  const loadList = useCallback(async () => {
    if (!authenticatedAccount) return;
    setLoading(true);
    setError(null);
    try {
      const items = await fetchAdminLicenses(backendMode, adminToken);
      setLicenses(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kullanıcı listesi alınamadı.');
    } finally {
      setLoading(false);
    }
  }, [authenticatedAccount, backendMode, adminToken]);

  useEffect(() => {
    if (open && authenticatedAccount) {
      void loadList();
    }
  }, [open, authenticatedAccount, loadList]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const session = await loginAdmin(backendMode, adminAccount, adminToken);
      setGoogleAdmin(false);
      setAuthenticatedAccount(session.account);
      setError(null);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Giriş yapılamadı.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleAdminLogout = () => {
    if (googleAdmin) void fetch('/api/auth/logout', { method: 'POST' }).then(() => onRefreshActiveLicense());
    setGoogleAdmin(false);
    setAuthenticatedAccount(null);
    setAdminToken('');
    setLicenses([]);
    setError(null);
    setStatusMessage(null);
    setLoginError(null);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);
    try {
      const created = await createAdminUserLicense(backendMode, adminToken, {
        fullName,
        email,
        company,
        licenseType: newLicenseType,
        durationDays: newLicenseType === 'timed' ? durationDays : undefined,
        downloadLimit: newLicenseType === 'quota' ? downloadLimit : null,
      });
      setFullName('');
      setEmail('');
      setCompany('');
      setStatusMessage(`${created.fullName} için lisans oluşturuldu: ${created.licenseKey}`);
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kullanıcı eklenemedi.');
    }
  };

  const runLicenseUpdate = async (
    license: EvaluatedLicense,
    patch: Parameters<typeof updateAdminLicense>[3],
    feedback: string,
  ) => {
    setError(null);
    setStatusMessage(null);
    try {
      await updateAdminLicense(backendMode, adminToken, license.id, patch);
      setStatusMessage(feedback);
      await loadList();
      if (activeLicenseKey === license.licenseKey) {
        await onRefreshActiveLicense();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lisans güncellenemedi.');
    }
  };

  const toggleUserStatus = async (license: EvaluatedLicense) => {
    setError(null);
    try {
      const next = license.userStatus === 'active' ? 'suspended' : 'active';
      await updateAdminUserStatus(backendMode, adminToken, license.userId, next);
      setStatusMessage(
        `${license.fullName} hesabı ${next === 'active' ? 'aktifleştirildi' : 'askıya alındı'}.`,
      );
      await loadList();
      if (activeLicenseKey === license.licenseKey) {
        await onRefreshActiveLicense();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kullanıcı durumu değiştirilemedi.');
    }
  };

  const handleCopyKey = async (key: string) => {
    try {
      await navigator.clipboard?.writeText(key);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1500);
    } catch {
      // panoya kopyalama desteklenmiyorsa sessiz geç
    }
  };

  const stats = useMemo(() => {
    return {
      total: licenses.length,
      active: licenses.filter((l) => l.canDownload).length,
      quota: licenses.filter((l) => l.licenseType === 'quota').length,
      timed: licenses.filter((l) => l.licenseType === 'timed').length,
      lifetime: licenses.filter((l) => l.licenseType === 'lifetime').length,
      blocked: licenses.filter((l) => !l.canDownload).length,
    };
  }, [licenses]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return licenses;
    return licenses.filter(
      (l) =>
        l.fullName.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        l.company.toLowerCase().includes(q) ||
        l.licenseKey.toLowerCase().includes(q),
    );
  }, [licenses, searchQuery]);

  if (!open) {
    return <dialog ref={dialogRef} className="hidden" aria-labelledby="admin-dialog-title" />;
  }

  if (!authenticatedAccount) {
    return (
      <dialog
        ref={dialogRef}
        aria-labelledby="admin-dialog-title"
        onCancel={(e) => {
          e.preventDefault();
          onClose();
        }}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-0 text-[var(--studio-ink)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--studio-border)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--studio-teal-soft)] text-[var(--studio-teal)]">
              <Lock className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="admin-dialog-title" className="text-base font-semibold">
                Admin Girişi
              </h2>
              <p className="text-xs text-[var(--studio-muted)]">
                Yönetici Google hesabınızla veya yönetici şifrenizle giriş yapın
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Admin giriş ekranını kapat"
            className="rounded-lg p-1.5 text-[var(--studio-muted)] hover:bg-[var(--studio-surface-subtle)] hover:text-[var(--studio-ink)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {backendMode === 'cloudflare' && <div className="px-5 pt-4 text-sm"><GoogleSignIn onSignedIn={acceptGoogleAdmin} /></div>}

        <form onSubmit={handleAdminLogin} className="flex flex-col gap-3.5 p-5 text-sm">
          {import.meta.env.DEV && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] px-3 py-2">
              <span className="text-xs font-medium text-[var(--studio-muted)]">Ortam:</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={backendMode === 'local'}
                  onClick={() => onChangeBackendMode('local')}
                  className={`rounded-lg border px-2 py-1 text-xs font-medium ${
                    backendMode === 'local'
                      ? 'border-[var(--studio-ink)] bg-[var(--studio-ink)] text-white'
                      : 'border-[var(--studio-border)] bg-white text-[var(--studio-ink)]'
                  }`}
                >
                  Yerel Önizleme
                </button>
                <button
                  type="button"
                  aria-pressed={backendMode === 'cloudflare'}
                  onClick={() => onChangeBackendMode('cloudflare')}
                  className={`rounded-lg border px-2 py-1 text-xs font-medium ${
                    backendMode === 'cloudflare'
                      ? 'border-[var(--studio-ink)] bg-[var(--studio-ink)] text-white'
                      : 'border-[var(--studio-border)] bg-white text-[var(--studio-ink)]'
                  }`}
                >
                  Cloudflare API
                </button>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="admin-login-account" className="mb-1 block text-xs font-medium text-[var(--studio-ink)]">
              Yönetici Hesabı
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--studio-muted)]" aria-hidden="true" />
              <input
                id="admin-login-account"
                type="text"
                autoComplete="username"
                value={adminAccount}
                onChange={(e) => setAdminAccount(e.target.value)}
                placeholder="Örn. admin veya yonetici@alanadi.com"
                className="w-full rounded-xl border border-[var(--studio-border)] bg-white py-2 pl-9 pr-3 text-sm focus:border-[var(--studio-teal)] focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="admin-login-password" className="mb-1 block text-xs font-medium text-[var(--studio-ink)]">
              Yönetici Şifresi
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--studio-muted)]" aria-hidden="true" />
              <input
                id="admin-login-password"
                type="password"
                autoComplete="current-password"
                value={adminToken}
                onChange={(e) => setAdminToken(e.target.value)}
                placeholder="ADMIN_API_TOKEN şifrenizi girin"
                className="w-full rounded-xl border border-[var(--studio-border)] bg-white py-2 pl-9 pr-3 text-sm focus:border-[var(--studio-teal)] focus:outline-none"
                required
              />
            </div>
          </div>

          {loginError && (
            <p role="alert" className="rounded-xl border border-red-200 bg-[var(--studio-danger-soft)] px-3 py-2 text-xs text-[var(--studio-danger)]">
              {loginError}
            </p>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--studio-border)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--studio-muted)] hover:bg-[var(--studio-surface-subtle)]"
            >
              Stüdyoya Dön
            </button>
            <button
              type="submit"
              disabled={loginLoading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--studio-teal)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>{loginLoading ? 'Doğrulanıyor...' : 'Giriş Yap'}</span>
            </button>
          </div>
        </form>
      </dialog>
    );
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="admin-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(70rem,calc(100vw-2rem))] rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-0 text-[var(--studio-ink)] shadow-2xl"
    >
      {/* Başlık */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--studio-border)] px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--studio-teal-soft)] text-[var(--studio-teal)]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 id="admin-dialog-title" className="text-base font-semibold">
              Yönetim Paneli — Kullanıcılar, 5 İndirme Hakkı ve Süre/Süresiz Lisanslar
            </h2>
            <p className="text-xs text-[var(--studio-muted)]">
              Yönetici: <span className="font-semibold text-[var(--studio-ink)]">{authenticatedAccount}</span> · Cloudflare Workers + D1
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleAdminLogout}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--studio-border)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--studio-ink)] hover:bg-[var(--studio-surface-subtle)]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Çıkış Yap</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yönetim panelini kapat"
            className="rounded-lg p-1.5 text-[var(--studio-muted)] hover:bg-[var(--studio-surface-subtle)] hover:text-[var(--studio-ink)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex max-h-[84dvb] flex-col gap-4 overflow-y-auto p-5 text-sm">
        {/* Bağlantı Modu ve Yenile */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--studio-ink)]">
              <Cloud className="h-4 w-4 text-[var(--studio-accent)]" aria-hidden="true" />
              Veri Kaynağı:
            </span>
            {import.meta.env.DEV && <button
              type="button"
              aria-pressed={backendMode === 'local'}
              onClick={() => onChangeBackendMode('local')}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                backendMode === 'local'
                  ? 'border-[var(--studio-ink)] bg-[var(--studio-ink)] text-white'
                  : 'border-[var(--studio-border)] bg-white text-[var(--studio-ink)]'
              }`}
            >
              Yerel Önizleme
            </button>}
            <button
              type="button"
              aria-pressed={backendMode === 'cloudflare'}
              onClick={() => onChangeBackendMode('cloudflare')}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                backendMode === 'cloudflare'
                  ? 'border-[var(--studio-ink)] bg-[var(--studio-ink)] text-white'
                  : 'border-[var(--studio-border)] bg-white text-[var(--studio-ink)]'
              }`}
            >
              Cloudflare Worker API (/api)
            </button>
          </div>

          <button
            type="button"
            onClick={() => void loadList()}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--studio-border)] bg-white px-2.5 py-1 text-xs font-medium hover:bg-stone-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Yenile</span>
          </button>
        </div>

        {/* Özet Kartları */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Toplam Kayıt', val: stats.total },
            { label: 'Etkin Lisans', val: stats.active },
            { label: '5 Hak / Kotalı', val: stats.quota },
            { label: 'Süreli', val: stats.timed },
            { label: 'Süresiz', val: stats.lifetime },
            { label: 'Dolmuş / Askıda', val: stats.blocked },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] px-3 py-2"
            >
              <div className="text-[11px] text-[var(--studio-muted)]">{card.label}</div>
              <div className="font-mono-num text-lg font-bold text-[var(--studio-ink)]">{card.val}</div>
            </div>
          ))}
        </div>

        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-[var(--studio-danger-soft)] px-3 py-2 text-xs text-[var(--studio-danger)]">
            {error}
          </p>
        )}

        {statusMessage && (
          <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            {statusMessage}
          </p>
        )}

        {/* Yeni Kullanıcı & Lisans Formu */}
        {backendMode === 'local' && <form
          onSubmit={handleCreateUser}
          className="rounded-xl border border-[var(--studio-border)] bg-white p-3.5"
        >
          <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--studio-ink)]">
            <UserPlus className="h-3.5 w-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
            <span>Yeni Kullanıcı / Lisans Oluştur</span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label htmlFor="admin-new-name" className="mb-1 block text-[11px] text-[var(--studio-muted)]">
                Ad Soyad
              </label>
              <input
                id="admin-new-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Örn. Fatma Demir"
                className="w-full rounded-lg border border-[var(--studio-border)] px-2.5 py-1.5 text-xs"
                required
              />
            </div>

            <div>
              <label htmlFor="admin-new-email" className="mb-1 block text-[11px] text-[var(--studio-muted)]">
                E-posta
              </label>
              <input
                id="admin-new-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="fatma@ornek.com"
                className="w-full rounded-lg border border-[var(--studio-border)] px-2.5 py-1.5 text-xs"
                required
              />
            </div>

            <div>
              <label htmlFor="admin-new-company" className="mb-1 block text-[11px] text-[var(--studio-muted)]">
                Firma
              </label>
              <input
                id="admin-new-company"
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Atölye adı"
                className="w-full rounded-lg border border-[var(--studio-border)] px-2.5 py-1.5 text-xs"
              />
            </div>

            <div>
              <label htmlFor="admin-new-type" className="mb-1 block text-[11px] text-[var(--studio-muted)]">
                Lisans Türü
              </label>
              <select
                id="admin-new-type"
                value={newLicenseType}
                onChange={(e) => setNewLicenseType(e.target.value as LicenseType)}
                className="w-full rounded-lg border border-[var(--studio-border)] bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="quota">5 İndirme Hakkı</option>
                <option value="timed">Süreli (Gün)</option>
                <option value="lifetime">Süresiz Lisans</option>
              </select>
            </div>

            {newLicenseType === 'quota' && (
              <div>
                <label htmlFor="admin-new-quota" className="mb-1 block text-[11px] text-[var(--studio-muted)]">
                  İndirme Hakkı
                </label>
                <input
                  id="admin-new-quota"
                  type="number"
                  min={1}
                  max={1000}
                  value={downloadLimit}
                  onChange={(e) => setDownloadLimit(Math.max(1, Number(e.target.value) || 5))}
                  className="font-mono-num w-full rounded-lg border border-[var(--studio-border)] px-2.5 py-1.5 text-xs"
                />
              </div>
            )}

            {newLicenseType === 'timed' && (
              <div>
                <label htmlFor="admin-new-days" className="mb-1 block text-[11px] text-[var(--studio-muted)]">
                  Süre (Gün)
                </label>
                <input
                  id="admin-new-days"
                  type="number"
                  min={1}
                  max={3650}
                  value={durationDays}
                  onChange={(e) => setDurationDays(Math.max(1, Number(e.target.value) || 30))}
                  className="font-mono-num w-full rounded-lg border border-[var(--studio-border)] px-2.5 py-1.5 text-xs"
                />
              </div>
            )}

            {newLicenseType === 'lifetime' && (
              <div className="flex items-end pb-1.5 text-xs font-medium text-[var(--studio-teal)]">
                Sınırsız süre ve indirme
              </div>
            )}

            <div className="flex items-end">
              <button
                type="submit"
                className="w-full rounded-lg bg-[var(--studio-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--studio-accent-strong)]"
              >
                Kullanıcı Ekle
              </button>
            </div>
          </div>
        </form>}

        {/* Arama ve Liste */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="admin-search" className="visually-hidden">
            Kullanıcı veya lisans anahtarı ara
          </label>
          <input
            id="admin-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Ad, e-posta, firma veya RSP anahtarı ara..."
            className="w-full max-w-sm rounded-lg border border-[var(--studio-border)] px-3 py-1.5 text-xs"
          />
          <span className="text-xs text-[var(--studio-muted)]">
            {filtered.length} kayıt gösteriliyor
          </span>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="admin-table-caption"
          className="max-h-72 overflow-auto rounded-xl border border-[var(--studio-border)]"
        >
          <table className="w-full border-collapse text-left text-xs">
            <caption id="admin-table-caption" className="visually-hidden">
              Kullanıcılar, lisans anahtarları, indirme hakları ve süre yönetimi
            </caption>
            <thead className="sticky top-0 z-10 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] text-[11px] font-semibold text-[var(--studio-muted)]">
              <tr>
                <th scope="col" className="px-3 py-2">Kullanıcı</th>
                <th scope="col" className="px-3 py-2">Lisans Anahtarı</th>
                <th scope="col" className="px-3 py-2">Tip &amp; Hak / Süre</th>
                <th scope="col" className="px-3 py-2">Durum</th>
                <th scope="col" className="px-3 py-2 text-right">Yönetici İşlemleri</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((lic) => {
                const stateMeta = STATE_LABELS[lic.effectiveState];
                const isCurrent = activeLicenseKey === lic.licenseKey;
                return (
                  <tr
                    key={lic.id}
                    className={`border-b border-[var(--studio-border)]/70 last:border-b-0 ${
                      isCurrent ? 'bg-amber-50/40' : 'bg-white'
                    }`}
                  >
                    <td className="px-3 py-2.5 align-top">
                      <div className="font-semibold text-[var(--studio-ink)]">{lic.fullName}</div>
                      <div className="text-[11px] text-[var(--studio-muted)]">{lic.email}</div>
                      {lic.company && (
                        <div className="text-[11px] text-[var(--studio-muted)]">{lic.company}</div>
                      )}
                    </td>

                    <td className="px-3 py-2.5 align-top">
                      <div className="flex items-center gap-1.5">
                        <code className="font-mono-num rounded bg-stone-100 px-1.5 py-0.5 text-[11px]">
                          {lic.licenseKey}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopyKey(lic.licenseKey)}
                          aria-label={`${lic.licenseKey} anahtarını kopyala`}
                          title="Kopyala"
                          className="rounded p-1 text-[var(--studio-muted)] hover:bg-stone-100"
                        >
                          {copiedKey === lic.licenseKey ? (
                            <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {backendMode === 'local' && <button
                        type="button"
                        onClick={() => void onUseLicenseKey(lic.licenseKey)}
                        className="mt-1 text-[11px] font-medium text-[var(--studio-accent-strong)] underline-offset-2 hover:underline"
                      >
                        {isCurrent ? 'Aktif Oturumda' : 'Oturumda Dene'}
                      </button>}
                    </td>

                    <td className="px-3 py-2.5 align-top">
                      {lic.licenseType === 'lifetime' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[var(--studio-teal)]">
                          <InfinityIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          Süresiz ({lic.downloadsUsed} indirme)
                        </span>
                      ) : lic.licenseType === 'timed' ? (
                        <div>
                          <div className="inline-flex items-center gap-1 font-semibold text-[var(--studio-ink)]">
                            <Clock className="h-3.5 w-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                            <span>{lic.remainingDays ?? 0} gün kaldı</span>
                          </div>
                          {lic.expiresAt && (
                            <div className="font-mono-num text-[11px] text-[var(--studio-muted)]">
                              Bitiş: {lic.expiresAt.slice(0, 10)}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div>
                          <div className="font-mono-num font-semibold text-[var(--studio-ink)]">
                            {lic.remainingDownloads ?? 0} / {lic.downloadLimit ?? 5} hak kaldı
                          </div>
                          <div className="text-[11px] text-[var(--studio-muted)]">
                            Kullanılan: {lic.downloadsUsed}
                          </div>
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-2.5 align-top">
                      <span className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${stateMeta.tone}`}>
                        {stateMeta.text}
                      </span>
                    </td>

                    <td className="px-3 py-2.5 text-right align-top">
                      <div className="flex flex-wrap justify-end gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            void runLicenseUpdate(
                              lic,
                              { extendDays: 30 },
                              `${lic.fullName} için 30 gün süreli lisans tanımlandı/uzatıldı.`,
                            )
                          }
                          className="rounded-md border border-[var(--studio-border)] bg-white px-2 py-1 text-[11px] font-medium hover:bg-stone-50"
                        >
                          +30 Gün
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runLicenseUpdate(
                              lic,
                              { extendDays: 365 },
                              `${lic.fullName} için 365 gün süreli lisans tanımlandı/uzatıldı.`,
                            )
                          }
                          className="rounded-md border border-[var(--studio-border)] bg-white px-2 py-1 text-[11px] font-medium hover:bg-stone-50"
                        >
                          +365 Gün
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runLicenseUpdate(
                              lic,
                              { licenseType: 'lifetime' },
                              `${lic.fullName} süresiz lisansa geçirildi.`,
                            )
                          }
                          className="rounded-md border border-teal-300 bg-teal-50 px-2 py-1 text-[11px] font-semibold text-[var(--studio-teal)] hover:bg-teal-100"
                        >
                          Süresiz Yap
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runLicenseUpdate(
                              lic,
                              { licenseType: 'quota', downloadLimit: 5, resetUsage: true },
                              `${lic.fullName} 5 indirme hakkına sıfırlandı.`,
                            )
                          }
                          title="5 indirme hakkına çevir ve sıfırla"
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--studio-border)] bg-white px-2 py-1 text-[11px] font-medium hover:bg-stone-50"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          <span>5 Hak</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleUserStatus(lic)}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--studio-border)] bg-white px-2 py-1 text-[11px] font-medium hover:bg-stone-50"
                        >
                          {lic.userStatus === 'active' ? (
                            <>
                              <PauseCircle className="h-3 w-3 text-amber-700" aria-hidden="true" />
                              <span>Askıya Al</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                              <span>Aktifleştir</span>
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

      </div>
    </dialog>
  );
}


