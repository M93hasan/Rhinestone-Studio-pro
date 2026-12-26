import type {
  BackendMode,
  CreateUserLicensePayload,
  EvaluatedLicense,
  LicenseType,
  UpdateLicensePayload,
  UserStatus,
} from '../types/license';

const STORAGE_KEY = 'rsp_local_licenses_v1';
const ACTIVE_KEY_STORAGE = 'rsp_active_license_key_v1';
const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const STARTER_DOWNLOAD_LIMIT = 5;

function generateLocalKey(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 37 + 13) % 256;
  }
  const chars = Array.from(bytes, (b) => KEY_ALPHABET[b % KEY_ALPHABET.length]);
  return `RSP-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}

function recalculateLicense(lic: EvaluatedLicense, now = new Date()): EvaluatedLicense {
  const nowMs = now.getTime();
  const remainingDownloads =
    lic.downloadLimit === null ? null : Math.max(0, lic.downloadLimit - lic.downloadsUsed);

  let remainingDays: number | null = null;
  let isExpired = false;
  if (lic.licenseType === 'timed' && lic.expiresAt) {
    const expMs = Date.parse(lic.expiresAt);
    if (Number.isFinite(expMs)) {
      const diff = expMs - nowMs;
      if (diff <= 0) {
        isExpired = true;
        remainingDays = 0;
      } else {
        remainingDays = Math.ceil(diff / 86_400_000);
      }
    }
  }

  let effectiveState = lic.effectiveState;
  if (lic.userStatus === 'suspended') effectiveState = 'user_suspended';
  else if (lic.status === 'revoked') effectiveState = 'revoked';
  else if (lic.status === 'suspended') effectiveState = 'suspended';
  else if (isExpired) effectiveState = 'expired';
  else if (remainingDownloads !== null && remainingDownloads <= 0) effectiveState = 'quota_exhausted';
  else effectiveState = 'active';

  return {
    ...lic,
    effectiveState,
    canDownload: effectiveState === 'active',
    remainingDownloads,
    remainingDays,
  };
}

function createSeedLicenses(): EvaluatedLicense[] {
  const now = new Date();
  const nowIso = now.toISOString();
  const plusDays = (d: number) => new Date(now.getTime() + d * 86_400_000).toISOString();
  const minusDays = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();

  return [
    recalculateLicense({
      id: 'demo-quota-1',
      userId: 'user-1',
      fullName: 'Deneme Kullanıcısı',
      email: 'deneme@atolyem.com',
      company: 'Başlangıç Hesabı',
      userStatus: 'active',
      licenseKey: 'RSP-DEMO-0005-HKK1',
      licenseType: 'quota',
      status: 'active',
      effectiveState: 'active',
      canDownload: true,
      downloadLimit: 5,
      downloadsUsed: 0,
      remainingDownloads: 5,
      startsAt: nowIso,
      expiresAt: null,
      remainingDays: null,
      notes: 'Yeni kullanıcı başlangıç 5 indirme hakkı',
      createdAt: nowIso,
      updatedAt: nowIso,
    }),
    recalculateLicense({
      id: 'demo-timed-1',
      userId: 'user-2',
      fullName: 'Zeynep Kaya',
      email: 'zeynep@tasarim.tr',
      company: 'Kaya Tekstil',
      userStatus: 'active',
      licenseKey: 'RSP-SURE-30GN-ZK26',
      licenseType: 'timed',
      status: 'active',
      effectiveState: 'active',
      canDownload: true,
      downloadLimit: null,
      downloadsUsed: 18,
      remainingDownloads: null,
      startsAt: minusDays(5),
      expiresAt: plusDays(25),
      remainingDays: 25,
      notes: 'Aylık süreli lisans',
      createdAt: minusDays(5),
      updatedAt: minusDays(5),
    }),
    recalculateLicense({
      id: 'demo-lifetime-1',
      userId: 'user-3',
      fullName: 'Murat Demir',
      email: 'murat@kristal.com',
      company: 'Kristal Moda',
      userStatus: 'active',
      licenseKey: 'RSP-OMUR-BOYU-MD99',
      licenseType: 'lifetime',
      status: 'active',
      effectiveState: 'active',
      canDownload: true,
      downloadLimit: null,
      downloadsUsed: 142,
      remainingDownloads: null,
      startsAt: minusDays(60),
      expiresAt: null,
      remainingDays: null,
      notes: 'Süresiz stüdyo lisansı',
      createdAt: minusDays(60),
      updatedAt: minusDays(60),
    }),
    recalculateLicense({
      id: 'demo-expired-1',
      userId: 'user-4',
      fullName: 'Selin Arslan',
      email: 'selin@atolye.org',
      company: 'Arslan Tasarım',
      userStatus: 'active',
      licenseKey: 'RSP-BITN-0000-SA12',
      licenseType: 'timed',
      status: 'active',
      effectiveState: 'expired',
      canDownload: false,
      downloadLimit: null,
      downloadsUsed: 9,
      remainingDownloads: null,
      startsAt: minusDays(35),
      expiresAt: minusDays(5),
      remainingDays: 0,
      notes: 'Süresi dolmuş örnek kayıt',
      createdAt: minusDays(35),
      updatedAt: minusDays(5),
    }),
  ];
}

function loadLocalStore(): EvaluatedLicense[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedLicenses();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as EvaluatedLicense[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const seed = createSeedLicenses();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return parsed.map((item) => recalculateLicense(item));
  } catch {
    return createSeedLicenses();
  }
}

function saveLocalStore(items: EvaluatedLicense[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // localStorage kısıtlı ortamlarda sessizce geç
  }
}

export function getSavedLicenseKey(): string {
  try {
    return localStorage.getItem(ACTIVE_KEY_STORAGE) || 'RSP-DEMO-0005-HKK1';
  } catch {
    return 'RSP-DEMO-0005-HKK1';
  }
}

export function saveActiveLicenseKey(key: string) {
  try {
    localStorage.setItem(ACTIVE_KEY_STORAGE, key.trim().toUpperCase());
  } catch {
    // yoksay
  }
}

export function getLicenseBlockedMessage(lic: EvaluatedLicense): string {
  switch (lic.effectiveState) {
    case 'user_suspended':
      return 'Kullanıcı hesabı yönetici tarafından askıya alınmış.';
    case 'revoked':
      return 'Bu lisans anahtarı iptal edilmiş.';
    case 'suspended':
      return 'Bu lisans geçici olarak askıya alınmış.';
    case 'expired':
      return 'Lisans süresi dolmuş. Devam etmek için yöneticiden süre uzatımı isteyin.';
    case 'quota_exhausted':
      return `Başlangıç ${lic.downloadLimit ?? STARTER_DOWNLOAD_LIMIT} indirme hakkınız doldu. Süreli veya süresiz lisans için yöneticiye başvurun.`;
    default:
      return '';
  }
}

export function formatLicenseBadge(lic: EvaluatedLicense | null): string {
  if (!lic) return 'Lisans Yok';
  if (lic.effectiveState === 'quota_exhausted') return 'Hak Doldu (0/5)';
  if (lic.effectiveState === 'expired') return 'Süresi Doldu';
  if (lic.effectiveState === 'suspended' || lic.effectiveState === 'user_suspended') return 'Askıda';
  if (lic.effectiveState === 'revoked') return 'İptal';
  if (lic.licenseType === 'lifetime') return 'Süresiz Lisans';
  if (lic.licenseType === 'timed') return `Süreli (${lic.remainingDays ?? 0} gün)`;
  return `Hak: ${lic.remainingDownloads ?? 0}/${lic.downloadLimit ?? STARTER_DOWNLOAD_LIMIT}`;
}

export async function detectCloudflareBackend(): Promise<boolean> {
  try {
    const res = await fetch('/api/health', { method: 'GET' });
    if (!res.ok) return false;
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data.ok);
  } catch {
    return false;
  }
}

export async function verifyLicense(
  mode: BackendMode,
  licenseKey: string,
): Promise<{ license: EvaluatedLicense; reason: string | null }> {
  const normalized = licenseKey.trim().toUpperCase();
  if (mode === 'cloudflare') {
    const res = await fetch('/api/license/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ licenseKey: normalized }),
    });
    const data = (await res.json()) as { license?: EvaluatedLicense; reason?: string | null; error?: string };
    if (!res.ok || !data.license) throw new Error(data.error || 'Lisans doğrulanamadı.');
    return { license: data.license, reason: data.reason ?? null };
  }

  const store = loadLocalStore();
  const found = store.find((l) => l.licenseKey === normalized);
  if (!found) throw new Error('Lisans anahtarı bulunamadı.');
  const evaluated = recalculateLicense(found);
  return { license: evaluated, reason: evaluated.canDownload ? null : getLicenseBlockedMessage(evaluated) };
}

export async function registerNewUserTrial(
  mode: BackendMode,
  input: { fullName: string; email: string; company?: string },
): Promise<EvaluatedLicense> {
  if (mode === 'cloudflare') {
    const res = await fetch('/api/license/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as { license?: EvaluatedLicense; error?: string };
    if (!res.ok || !data.license) throw new Error(data.error || 'Kullanıcı kaydı oluşturulamadı.');
    return data.license;
  }

  return createAdminUserLicense('local', '', {
    ...input,
    licenseType: 'quota',
    downloadLimit: STARTER_DOWNLOAD_LIMIT,
    notes: 'Yeni kullanıcı başlangıç 5 indirme hakkı',
  });
}

export async function consumeOneDownload(
  mode: BackendMode,
  licenseKey: string,
): Promise<EvaluatedLicense> {
  const normalized = licenseKey.trim().toUpperCase();
  if (mode === 'cloudflare') {
    const res = await fetch('/api/license/consume-download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ licenseKey: normalized }),
    });
    const data = (await res.json()) as { license?: EvaluatedLicense; error?: string };
    if (!res.ok || !data.license) {
      throw new Error(data.error || 'İndirme hakkı doğrulanamadı.');
    }
    return data.license;
  }

  const store = loadLocalStore();
  const idx = store.findIndex((l) => l.licenseKey === normalized);
  if (idx === -1) throw new Error('Lisans anahtarı bulunamadı.');
  const evaluated = recalculateLicense(store[idx]);
  if (!evaluated.canDownload) {
    throw new Error(getLicenseBlockedMessage(evaluated));
  }
  const updated = recalculateLicense({
    ...evaluated,
    downloadsUsed: evaluated.downloadsUsed + 1,
    updatedAt: new Date().toISOString(),
  });
  store[idx] = updated;
  saveLocalStore(store);
  return updated;
}

export async function fetchAdminLicenses(
  mode: BackendMode,
  adminToken: string,
): Promise<EvaluatedLicense[]> {
  if (mode === 'cloudflare') {
    const res = await fetch('/api/admin/overview', {
      headers: adminToken.trim() ? { Authorization: `Bearer ${adminToken.trim()}` } : {},
    });
    const data = (await res.json()) as { licenses?: EvaluatedLicense[]; error?: string };
    if (!res.ok || !data.licenses) throw new Error(data.error || 'Yönetici verileri alınamadı.');
    return data.licenses;
  }
  return loadLocalStore();
}

export async function createAdminUserLicense(
  mode: BackendMode,
  adminToken: string,
  payload: CreateUserLicensePayload,
): Promise<EvaluatedLicense> {
  if (mode === 'cloudflare') {
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(adminToken.trim() ? { Authorization: `Bearer ${adminToken.trim()}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { license?: EvaluatedLicense; error?: string };
    if (!res.ok || !data.license) throw new Error(data.error || 'Kullanıcı oluşturulamadı.');
    return data.license;
  }

  const fullName = payload.fullName.trim();
  const email = payload.email.trim().toLowerCase();
  if (!fullName || !email || !email.includes('@')) {
    throw new Error('Geçerli ad soyad ve e-posta adresi girin.');
  }
  const now = new Date();
  const nowIso = now.toISOString();
  const licenseType: LicenseType = payload.licenseType ?? 'quota';
  const downloadLimit =
    licenseType === 'quota'
      ? Math.max(1, Math.round(payload.downloadLimit ?? STARTER_DOWNLOAD_LIMIT))
      : licenseType === 'timed'
        ? payload.downloadLimit ?? null
        : null;
  const expiresAt =
    licenseType === 'timed'
      ? new Date(now.getTime() + Math.max(1, Math.round(payload.durationDays ?? 30)) * 86_400_000).toISOString()
      : null;

  const created = recalculateLicense({
    id: `lic-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId: `usr-${Date.now()}`,
    fullName,
    email,
    company: (payload.company ?? '').trim(),
    userStatus: 'active',
    licenseKey: generateLocalKey(),
    licenseType,
    status: 'active',
    effectiveState: 'active',
    canDownload: true,
    downloadLimit,
    downloadsUsed: 0,
    remainingDownloads: downloadLimit,
    startsAt: nowIso,
    expiresAt,
    remainingDays: null,
    notes: (payload.notes ?? '').trim(),
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const store = loadLocalStore();
  store.unshift(created);
  saveLocalStore(store);
  return created;
}

export async function updateAdminLicense(
  mode: BackendMode,
  adminToken: string,
  licenseId: string,
  patch: UpdateLicensePayload,
): Promise<EvaluatedLicense> {
  if (mode === 'cloudflare') {
    const res = await fetch(`/api/admin/licenses/${encodeURIComponent(licenseId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(adminToken.trim() ? { Authorization: `Bearer ${adminToken.trim()}` } : {}),
      },
      body: JSON.stringify(patch),
    });
    const data = (await res.json()) as { license?: EvaluatedLicense; error?: string };
    if (!res.ok || !data.license) throw new Error(data.error || 'Lisans güncellenemedi.');
    return data.license;
  }

  const store = loadLocalStore();
  const idx = store.findIndex((l) => l.id === licenseId);
  if (idx === -1) throw new Error('Lisans bulunamadı.');

  const current = store[idx];
  const now = new Date();
  let nextType: LicenseType = patch.licenseType ?? current.licenseType;
  let nextStatus = patch.status ?? current.status;
  let nextLimit = current.downloadLimit;
  let nextUsed = patch.resetUsage ? 0 : current.downloadsUsed;
  let nextExpiresAt = current.expiresAt;

  if (patch.licenseType === 'lifetime') {
    nextLimit = null;
    nextExpiresAt = null;
    if (!patch.status) nextStatus = 'active';
  } else if (patch.licenseType === 'quota') {
    nextExpiresAt = null;
    nextLimit = Math.max(1, Math.round(patch.downloadLimit ?? STARTER_DOWNLOAD_LIMIT));
    if (patch.resetUsage) nextUsed = 0;
    if (!patch.status) nextStatus = 'active';
  } else if (patch.licenseType === 'timed') {
    const days = Math.max(1, Math.round(patch.durationDays ?? 30));
    const baseMs = current.expiresAt ? Math.max(now.getTime(), Date.parse(current.expiresAt) || 0) : now.getTime();
    nextExpiresAt = new Date(baseMs + days * 86_400_000).toISOString();
    nextLimit = patch.downloadLimit === undefined ? null : patch.downloadLimit;
    if (!patch.status) nextStatus = 'active';
  }

  if (typeof patch.extendDays === 'number' && patch.extendDays > 0) {
    nextType = 'timed';
    const baseMs = current.expiresAt ? Math.max(now.getTime(), Date.parse(current.expiresAt) || 0) : now.getTime();
    nextExpiresAt = new Date(baseMs + Math.round(patch.extendDays) * 86_400_000).toISOString();
    nextLimit = null;
    nextStatus = 'active';
  }

  const updated = recalculateLicense({
    ...current,
    licenseType: nextType,
    status: nextStatus,
    downloadLimit: nextLimit,
    downloadsUsed: nextUsed,
    expiresAt: nextExpiresAt,
    notes: patch.notes !== undefined ? patch.notes : current.notes,
    updatedAt: now.toISOString(),
  });

  store[idx] = updated;
  saveLocalStore(store);
  return updated;
}

export async function updateAdminUserStatus(
  mode: BackendMode,
  adminToken: string,
  userId: string,
  status: UserStatus,
): Promise<void> {
  if (mode === 'cloudflare') {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(adminToken.trim() ? { Authorization: `Bearer ${adminToken.trim()}` } : {}),
      },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      throw new Error(data.error || 'Kullanıcı durumu güncellenemedi.');
    }
    return;
  }

  const store = loadLocalStore().map((item) =>
    item.userId === userId
      ? recalculateLicense({ ...item, userStatus: status, updatedAt: new Date().toISOString() })
      : item,
  );
  saveLocalStore(store);
}

export async function loginAdmin(
  mode: BackendMode,
  account: string,
  password: string,
): Promise<{ account: string }> {
  const cleanAccount = account.trim();
  const cleanPassword = password.trim();
  if (!cleanAccount || !cleanPassword) {
    throw new Error('Yönetici hesabı ve şifresi gereklidir.');
  }

  if (mode === 'cloudflare') {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account: cleanAccount, password: cleanPassword }),
    });
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      throw new Error('Yönetici API servisine ulaşılamadı (Cloudflare Worker aktif değil).');
    }
    const data = (await res.json()) as { ok?: boolean; account?: string; error?: string };
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Yönetici hesabı veya şifresi hatalı.');
    }
    return { account: data.account || cleanAccount };
  }

  return { account: cleanAccount };
}

