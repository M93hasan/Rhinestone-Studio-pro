import { describe, expect, it } from 'vitest';
import {
  addDaysIso,
  evaluateLicense,
  generateLicenseKey,
  verifyAdminToken,
  type LicenseJoinedRow,
} from './licenseService';

function makeRow(overrides: Partial<LicenseJoinedRow> = {}): LicenseJoinedRow {
  return {
    id: 'lic-1',
    user_id: 'usr-1',
    license_key: 'RSP-AAAA-BBBB-CCCC',
    license_type: 'quota',
    status: 'active',
    download_limit: 5,
    downloads_used: 0,
    starts_at: '2026-12-01T00:00:00.000Z',
    expires_at: null,
    notes: '',
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
    full_name: 'Ayşe Yılmaz',
    email: 'ayse@ornek.com',
    company: 'Parıltı Atölye',
    user_status: 'active',
    ...overrides,
  };
}

describe('Cloudflare Worker Lisans ve Kota Kuralları', () => {
  it('yeni kullanıcıya 5 indirme hakkı verir ve dolduğunda durdurur', () => {
    const active = evaluateLicense(makeRow({ downloads_used: 2 }));
    expect(active.canDownload).toBe(true);
    expect(active.remainingDownloads).toBe(3);
    expect(active.effectiveState).toBe('active');

    const exhausted = evaluateLicense(makeRow({ downloads_used: 5 }));
    expect(exhausted.canDownload).toBe(false);
    expect(exhausted.remainingDownloads).toBe(0);
    expect(exhausted.effectiveState).toBe('quota_exhausted');
  });

  it('süreli lisansı kalan gün hesabıyla ve süre bitimiyle değerlendirir', () => {
    const now = new Date('2026-12-26T12:00:00.000Z');
    const valid = evaluateLicense(
      makeRow({
        license_type: 'timed',
        download_limit: null,
        expires_at: '2027-01-05T12:00:00.000Z',
      }),
      now,
    );
    expect(valid.canDownload).toBe(true);
    expect(valid.remainingDays).toBe(10);
    expect(valid.remainingDownloads).toBeNull();

    const expired = evaluateLicense(
      makeRow({
        license_type: 'timed',
        download_limit: null,
        expires_at: '2026-12-25T12:00:00.000Z',
      }),
      now,
    );
    expect(expired.canDownload).toBe(false);
    expect(expired.effectiveState).toBe('expired');
    expect(expired.remainingDays).toBe(0);
  });

  it('süresiz lisansı sınırsız indirme ve süreyle etkin tutar', () => {
    const lifetime = evaluateLicense(
      makeRow({
        license_type: 'lifetime',
        download_limit: null,
        downloads_used: 120,
        expires_at: null,
      }),
    );
    expect(lifetime.canDownload).toBe(true);
    expect(lifetime.remainingDays).toBeNull();
    expect(lifetime.remainingDownloads).toBeNull();
  });

  it('askıya alınmış kullanıcı veya iptal edilmiş lisansı engeller', () => {
    expect(evaluateLicense(makeRow({ user_status: 'suspended' })).effectiveState).toBe('user_suspended');
    expect(evaluateLicense(makeRow({ status: 'revoked' })).effectiveState).toBe('revoked');
    expect(evaluateLicense(makeRow({ status: 'suspended' })).effectiveState).toBe('suspended');
  });

  it('süre uzatmada geçmiş tarihi bugünden, aktif tarihi ise bitiş tarihinden uzatır', () => {
    const now = new Date('2026-12-26T00:00:00.000Z');
    expect(addDaysIso('2026-12-20T00:00:00.000Z', 30, now)).toBe('2027-01-25T00:00:00.000Z');
    expect(addDaysIso('2027-01-10T00:00:00.000Z', 30, now)).toBe('2027-02-09T00:00:00.000Z');
  });

  it('yönetici tokenını sabit zamanlı doğrulamayla kontrol eder ve anahtar üretir', async () => {
    const missing = await verifyAdminToken('Bearer x', undefined);
    expect(missing.ok).toBe(false);

    const invalid = await verifyAdminToken('Bearer wrong', 'gizli-anahtar');
    expect(invalid.ok).toBe(false);

    const valid = await verifyAdminToken('Bearer gizli-anahtar', 'gizli-anahtar');
    expect(valid.ok).toBe(true);

    const key = generateLicenseKey();
    expect(key).toMatch(/^RSP-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  });

  it('yönetici hesap adı ve şifresini (opsiyonel ADMIN_USERNAME dahil) doğrular', async () => {
    const { verifyAdminCredentials } = await import('./licenseService');

    const badPass = await verifyAdminCredentials('admin', 'yanlis', 'dogru-sifre');
    expect(badPass.ok).toBe(false);

    const anyAccountOk = await verifyAdminCredentials('patron@atolye.tr', 'dogru-sifre', 'dogru-sifre');
    expect(anyAccountOk).toEqual({ ok: true, account: 'patron@atolye.tr' });

    const wrongUser = await verifyAdminCredentials('baska', 'dogru-sifre', 'dogru-sifre', 'hasan@atolye.tr');
    expect(wrongUser.ok).toBe(false);

    const exactUser = await verifyAdminCredentials('Hasan@Atolye.tr', 'dogru-sifre', 'dogru-sifre', 'hasan@atolye.tr');
    expect(exactUser).toEqual({ ok: true, account: 'Hasan@Atolye.tr' });
  });
});
