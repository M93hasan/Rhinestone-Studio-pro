export type LicenseType = 'quota' | 'timed' | 'lifetime';
export type LicenseStatus = 'active' | 'suspended' | 'revoked';
export type UserStatus = 'active' | 'suspended';
export type EffectiveLicenseState =
  | 'active'
  | 'expired'
  | 'quota_exhausted'
  | 'suspended'
  | 'revoked'
  | 'user_suspended';

export interface UserRow {
  id: string;
  full_name: string;
  email: string;
  company: string;
  status: UserStatus;
  created_at: string;
  updated_at: string;
}

export interface LicenseRow {
  id: string;
  user_id: string;
  license_key: string;
  license_type: LicenseType;
  status: LicenseStatus;
  download_limit: number | null;
  downloads_used: number;
  starts_at: string;
  expires_at: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface LicenseJoinedRow extends LicenseRow {
  full_name: string;
  email: string;
  company: string;
  user_status: UserStatus;
}

export interface EvaluatedLicense {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  company: string;
  userStatus: UserStatus;
  licenseKey: string;
  licenseType: LicenseType;
  status: LicenseStatus;
  effectiveState: EffectiveLicenseState;
  canDownload: boolean;
  downloadLimit: number | null;
  downloadsUsed: number;
  remainingDownloads: number | null;
  startsAt: string;
  expiresAt: string | null;
  remainingDays: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCreateUserInput {
  fullName: string;
  email: string;
  company?: string;
  licenseType?: LicenseType;
  downloadLimit?: number | null;
  durationDays?: number;
  notes?: string;
}

export interface AdminUpdateLicenseInput {
  licenseType?: LicenseType;
  status?: LicenseStatus;
  downloadLimit?: number | null;
  resetUsage?: boolean;
  durationDays?: number;
  extendDays?: number;
  expiresAt?: string | null;
  notes?: string;
}

export const DEFAULT_NEW_USER_DOWNLOADS = 5;

const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateLicenseKey(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => KEY_ALPHABET[b % KEY_ALPHABET.length]);
  return `RSP-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}

async function timingSafeEquals(left: string, right: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [leftDigest, rightDigest] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(left)),
    crypto.subtle.digest('SHA-256', encoder.encode(right)),
  ]);
  const subtleWithCompare = crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (a: BufferSource, b: BufferSource) => boolean;
  };
  if (typeof subtleWithCompare.timingSafeEqual === 'function') {
    return subtleWithCompare.timingSafeEqual(leftDigest, rightDigest);
  }
  const a = new Uint8Array(leftDigest);
  const b = new Uint8Array(rightDigest);
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function verifyAdminToken(
  authHeader: string | null,
  expectedToken: string | undefined,
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!expectedToken) {
    return {
      ok: false,
      status: 503,
      error: 'Yönetici API anahtarı (ADMIN_API_TOKEN) Worker üzerinde tanımlanmamış.',
    };
  }
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Yönetici yetkilendirmesi gerekli.' };
  }
  const provided = authHeader.slice('Bearer '.length).trim();
  const isEqual = await timingSafeEquals(provided, expectedToken);
  if (!isEqual) {
    return { ok: false, status: 401, error: 'Geçersiz yönetici anahtarı.' };
  }
  return { ok: true };
}

export async function verifyAdminCredentials(
  account: string | undefined,
  password: string | undefined,
  expectedToken: string | undefined,
  expectedUsername?: string | undefined,
): Promise<{ ok: true; account: string } | { ok: false; status: number; error: string }> {
  if (!expectedToken) {
    return {
      ok: false,
      status: 503,
      error: 'Yönetici şifresi (ADMIN_API_TOKEN) Worker üzerinde tanımlanmamış.',
    };
  }
  const cleanAccount = (account ?? '').trim();
  const cleanPassword = (password ?? '').trim();
  if (!cleanAccount || !cleanPassword) {
    return { ok: false, status: 401, error: 'Yönetici hesabı ve şifresi gereklidir.' };
  }
  const passwordValid = await timingSafeEquals(cleanPassword, expectedToken);
  const cleanExpectedUser = (expectedUsername ?? '').trim().toLowerCase();
  const accountValid = cleanExpectedUser
    ? await timingSafeEquals(cleanAccount.toLowerCase(), cleanExpectedUser)
    : true;

  if (!passwordValid || !accountValid) {
    return { ok: false, status: 401, error: 'Yönetici hesabı veya şifresi hatalı.' };
  }
  return { ok: true, account: cleanAccount };
}

export function evaluateLicense(row: LicenseJoinedRow, now = new Date()): EvaluatedLicense {
  const nowMs = now.getTime();
  const remainingDownloads =
    row.download_limit === null ? null : Math.max(0, row.download_limit - row.downloads_used);

  let remainingDays: number | null = null;
  let isExpired = false;
  if (row.license_type === 'timed') {
    const expMs = row.expires_at ? Date.parse(row.expires_at) : NaN;
    if (!Number.isFinite(expMs)) {
      isExpired = true;
      remainingDays = 0;
    } else {
      const diffMs = expMs - nowMs;
      if (diffMs <= 0) {
        isExpired = true;
        remainingDays = 0;
      } else {
        remainingDays = Math.ceil(diffMs / 86_400_000);
      }
    }
  }

  let effectiveState: EffectiveLicenseState = 'active';
  if (row.user_status === 'suspended') {
    effectiveState = 'user_suspended';
  } else if (row.status === 'revoked') {
    effectiveState = 'revoked';
  } else if (row.status === 'suspended') {
    effectiveState = 'suspended';
  } else if (isExpired) {
    effectiveState = 'expired';
  } else if (remainingDownloads !== null && remainingDownloads <= 0) {
    effectiveState = 'quota_exhausted';
  }

  return {
    id: row.id,
    userId: row.user_id,
    fullName: row.full_name,
    email: row.email,
    company: row.company,
    userStatus: row.user_status,
    licenseKey: row.license_key,
    licenseType: row.license_type,
    status: row.status,
    effectiveState,
    canDownload: effectiveState === 'active',
    downloadLimit: row.download_limit,
    downloadsUsed: row.downloads_used,
    remainingDownloads,
    startsAt: row.starts_at,
    expiresAt: row.expires_at,
    remainingDays,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function addDaysIso(baseIsoOrNow: string | null, days: number, now = new Date()): string {
  const baseMs = baseIsoOrNow ? Math.max(now.getTime(), Date.parse(baseIsoOrNow) || 0) : now.getTime();
  return new Date(baseMs + days * 86_400_000).toISOString();
}

export function buildBlockedReason(evaluated: EvaluatedLicense): string {
  switch (evaluated.effectiveState) {
    case 'user_suspended':
      return 'Kullanıcı hesabı yönetici tarafından askıya alınmış.';
    case 'revoked':
      return 'Bu lisans anahtarı iptal edilmiş.';
    case 'suspended':
      return 'Bu lisans geçici olarak askıya alınmış.';
    case 'expired':
      return 'Lisans süresi dolmuş. Devam etmek için yöneticiyle yenileyin.';
    case 'quota_exhausted':
      return `Ücretsiz/kotalı ${evaluated.downloadLimit ?? DEFAULT_NEW_USER_DOWNLOADS} indirme hakkınız dolmuştur. Süreli veya süresiz lisans için yöneticiye başvurun.`;
    default:
      return 'Lisans etkin.';
  }
}

const SELECT_JOINED = `
  SELECT
    l.*,
    u.full_name,
    u.email,
    u.company,
    u.status AS user_status
  FROM licenses l
  INNER JOIN users u ON u.id = l.user_id
`;

export async function listAllLicenses(db: D1Database, now = new Date()): Promise<EvaluatedLicense[]> {
  const result = await db
    .prepare(`${SELECT_JOINED} ORDER BY l.created_at DESC`)
    .all<LicenseJoinedRow>();
  return (result.results ?? []).map((row) => evaluateLicense(row, now));
}

export async function findLicenseByKey(
  db: D1Database,
  licenseKey: string,
  now = new Date(),
): Promise<EvaluatedLicense | null> {
  const normalized = licenseKey.trim().toUpperCase();
  if (!normalized) return null;
  const row = await db
    .prepare(`${SELECT_JOINED} WHERE l.license_key = ? LIMIT 1`)
    .bind(normalized)
    .first<LicenseJoinedRow>();
  return row ? evaluateLicense(row, now) : null;
}

export async function findLicenseByUserId(db: D1Database, userId: string, now = new Date()): Promise<EvaluatedLicense | null> {
  const row = await db.prepare(`${SELECT_JOINED} WHERE u.id = ? ORDER BY l.created_at DESC LIMIT 1`).bind(userId).first<LicenseJoinedRow>();
  return row ? evaluateLicense(row, now) : null;
}

export async function findLicenseById(
  db: D1Database,
  licenseId: string,
  now = new Date(),
): Promise<EvaluatedLicense | null> {
  const row = await db
    .prepare(`${SELECT_JOINED} WHERE l.id = ? LIMIT 1`)
    .bind(licenseId)
    .first<LicenseJoinedRow>();
  return row ? evaluateLicense(row, now) : null;
}

export async function registerTrialUser(
  db: D1Database,
  input: { fullName: string; email: string; company?: string },
  now = new Date(),
): Promise<EvaluatedLicense> {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  if (!fullName || !email || !email.includes('@')) {
    throw new Error('Geçerli ad soyad ve e-posta adresi gereklidir.');
  }

  const existing = await db
    .prepare(`${SELECT_JOINED} WHERE u.email = ? ORDER BY l.created_at DESC LIMIT 1`)
    .bind(email)
    .first<LicenseJoinedRow>();
  if (existing) {
    throw new Error('Bu e-posta zaten kayıtlı. Lisans anahtarınız için yöneticiye başvurun.');
  }

  return createUserAndLicense(
    db,
    {
      fullName,
      email,
      company: input.company ?? '',
      licenseType: 'quota',
      downloadLimit: DEFAULT_NEW_USER_DOWNLOADS,
      notes: 'Yeni kullanıcı başlangıç 5 indirme hakkı',
    },
    now,
  );
}

export async function createUserAndLicense(
  db: D1Database,
  input: AdminCreateUserInput,
  now = new Date(),
): Promise<EvaluatedLicense> {
  const fullName = input.fullName.trim();
  const email = input.email.trim().toLowerCase();
  if (!fullName || !email || !email.includes('@')) {
    throw new Error('Geçerli ad soyad ve e-posta adresi gereklidir.');
  }

  const nowIso = now.toISOString();
  const existingUser = await db
    .prepare('SELECT id FROM users WHERE email = ? LIMIT 1')
    .bind(email)
    .first<{ id: string }>();

  const userId = existingUser?.id ?? crypto.randomUUID();
  if (!existingUser) {
    await db
      .prepare(
        'INSERT INTO users (id, full_name, email, company, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(userId, fullName, email, (input.company ?? '').trim(), 'active', nowIso, nowIso)
      .run();
  }

  const licenseType: LicenseType = input.licenseType ?? 'quota';
  let downloadLimit: number | null = DEFAULT_NEW_USER_DOWNLOADS;
  let expiresAt: string | null = null;

  if (licenseType === 'quota') {
    downloadLimit = Math.max(1, Math.round(input.downloadLimit ?? DEFAULT_NEW_USER_DOWNLOADS));
  } else if (licenseType === 'timed') {
    const days = Math.max(1, Math.round(input.durationDays ?? 30));
    expiresAt = addDaysIso(null, days, now);
    downloadLimit = input.downloadLimit === undefined ? null : input.downloadLimit;
  } else {
    downloadLimit = null;
    expiresAt = null;
  }

  const licenseId = crypto.randomUUID();
  const licenseKey = generateLicenseKey();

  await db
    .prepare(
      `INSERT INTO licenses
        (id, user_id, license_key, license_type, status, download_limit, downloads_used, starts_at, expires_at, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      licenseId,
      userId,
      licenseKey,
      licenseType,
      'active',
      downloadLimit,
      0,
      nowIso,
      expiresAt,
      (input.notes ?? '').trim(),
      nowIso,
      nowIso,
    )
    .run();

  const created = await findLicenseById(db, licenseId, now);
  if (!created) throw new Error('Lisans oluşturulduktan sonra okunamadı.');
  return created;
}

export async function updateLicenseByAdmin(
  db: D1Database,
  licenseId: string,
  patch: AdminUpdateLicenseInput,
  now = new Date(),
): Promise<EvaluatedLicense> {
  const existing = await findLicenseById(db, licenseId, now);
  if (!existing) throw new Error('Lisans kaydı bulunamadı.');

  const nextType: LicenseType = patch.licenseType ?? existing.licenseType;
  let nextStatus: LicenseStatus = patch.status ?? existing.status;
  let nextLimit: number | null = existing.downloadLimit;
  let nextExpiresAt: string | null = existing.expiresAt;

  if (patch.licenseType === 'lifetime') {
    nextLimit = null;
    nextExpiresAt = null;
    if (!patch.status) nextStatus = 'active';
  } else if (patch.licenseType === 'timed') {
    const days = Math.max(1, Math.round(patch.durationDays ?? 30));
    nextExpiresAt = patch.expiresAt ?? addDaysIso(existing.expiresAt, days, now);
    nextLimit = patch.downloadLimit === undefined ? null : patch.downloadLimit;
    if (!patch.status) nextStatus = 'active';
  } else if (patch.licenseType === 'quota') {
    nextExpiresAt = null;
    nextLimit = Math.max(1, Math.round(patch.downloadLimit ?? DEFAULT_NEW_USER_DOWNLOADS));
    if (!patch.status) nextStatus = 'active';
  }

  if (typeof patch.extendDays === 'number' && Number.isFinite(patch.extendDays) && patch.extendDays > 0) {
    nextExpiresAt = addDaysIso(nextExpiresAt, Math.round(patch.extendDays), now);
    if (nextType !== 'timed') {
      // Süre eklendiyse süreli moda geçir
      return updateLicenseByAdmin(
        db,
        licenseId,
        {
          ...patch,
          extendDays: undefined,
          licenseType: 'timed',
          expiresAt: nextExpiresAt,
          downloadLimit: patch.downloadLimit === undefined ? null : patch.downloadLimit,
        },
        now,
      );
    }
  }

  if (patch.downloadLimit !== undefined && patch.licenseType === undefined) {
    nextLimit = patch.downloadLimit;
  }
  if (patch.expiresAt !== undefined && patch.licenseType === undefined) {
    nextExpiresAt = patch.expiresAt;
  }

  const nowIso = now.toISOString();
  const nextNotes = patch.notes !== undefined ? patch.notes.trim() : existing.notes;

  await db
    .prepare(
      `UPDATE licenses
       SET license_type = ?, status = ?, download_limit = ?,
           downloads_used = CASE WHEN ? = 1 THEN 0 ELSE downloads_used END, expires_at = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
    )
    .bind(nextType, nextStatus, nextLimit, patch.resetUsage === true ? 1 : 0, nextExpiresAt, nextNotes, nowIso, licenseId)
    .run();

  const updated = await findLicenseById(db, licenseId, now);
  if (!updated) throw new Error('Lisans güncellenemedi.');
  return updated;
}

export async function updateUserStatusByAdmin(
  db: D1Database,
  userId: string,
  status: UserStatus,
  now = new Date(),
): Promise<void> {
  await db
    .prepare('UPDATE users SET status = ?, updated_at = ? WHERE id = ?')
    .bind(status, now.toISOString(), userId)
    .run();
}

export async function consumeLicenseDownload(
  db: D1Database,
  licenseKey: string,
  now = new Date(),
): Promise<{ allowed: boolean; license: EvaluatedLicense; reason?: string }> {
  const found = await findLicenseByKey(db, licenseKey, now);
  if (!found) {
    throw new Error('Lisans anahtarı bulunamadı.');
  }
  if (!found.canDownload) {
    return {
      allowed: false,
      license: found,
      reason: buildBlockedReason(found),
    };
  }

  const nowIso = now.toISOString();
  const updateResult = await db
    .prepare(
      `UPDATE licenses
       SET downloads_used = downloads_used + 1, updated_at = ?
       WHERE id = ? AND status = 'active'
         AND (download_limit IS NULL OR downloads_used < download_limit)
         AND (license_type != 'timed' OR (julianday(expires_at) > julianday(?)))
         AND EXISTS (SELECT 1 FROM users WHERE users.id = licenses.user_id AND users.status = 'active')`,
    )
    .bind(nowIso, found.id, nowIso)
    .run();

  if (!updateResult.meta || updateResult.meta.changes === 0) {
    const refreshed = await findLicenseById(db, found.id, now);
    if (!refreshed) throw new Error('Lisans kaydı bulunamadı.');
    return {
      allowed: false,
      license: refreshed,
      reason: buildBlockedReason(refreshed),
    };
  }

  const updated = await findLicenseById(db, found.id, now);
  if (!updated) throw new Error('Lisans güncellenemedi.');
  return { allowed: true, license: updated };
}



