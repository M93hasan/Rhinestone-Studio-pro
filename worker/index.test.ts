import { beforeEach, describe, expect, it, vi } from 'vitest';
import worker from './index';
import { getSession } from './googleAuth';
import {
  consumeLicenseDownload,
  findLicenseByUserId,
  listAllLicenses,
  verifyAdminCredentials,
  verifyAdminToken,
} from './licenseService';
vi.mock('./googleAuth', () => ({ getSession: vi.fn(), googleLogin: vi.fn(), logout: vi.fn() }));
vi.mock('./licenseService', () => ({
  findLicenseByUserId: vi.fn(), consumeLicenseDownload: vi.fn(), createUserAndLicense: vi.fn(),
  findLicenseByKey: vi.fn(), listAllLicenses: vi.fn(), registerTrialUser: vi.fn(),
  updateLicenseByAdmin: vi.fn(), updateUserStatusByAdmin: vi.fn(), buildBlockedReason: vi.fn(),
  verifyAdminCredentials: vi.fn(), verifyAdminToken: vi.fn(),
}));
const env = { DB: {}, ADMIN_GOOGLE_EMAIL: 'owner@example.com', GOOGLE_CLIENT_ID: 'client', ADMIN_API_TOKEN: 'secret-pass' } as unknown as Parameters<typeof worker.fetch>[1];
const request = (path: string, options: RequestInit = {}) => new Request('https://example.com' + path, options);
const call = (req: Request) => worker.fetch(req, env);

describe('Google oturumu ve SVG kotası', () => {
  beforeEach(() => vi.clearAllMocks());
  it('oturumsuz indirmeyi ve yönetici erişimini reddeder', async () => {
    vi.mocked(getSession).mockResolvedValue(null);
    expect((await call(request('/api/admin/overview'))).status).toBe(403);
    expect((await call(request('/api/export/svg', {method: 'POST', headers: {Origin: 'https://example.com'}}))).status).toBe(401);
  });
  it('başka bir Google hesabına yönetici erişimi vermez', async () => {
    vi.mocked(getSession).mockResolvedValue({userId: 'u', email: 'other@example.com'});
    expect((await call(request('/api/admin/overview'))).status).toBe(403);
  });
  it('tanımlı Google hesabına yönetici erişimi verir', async () => {
    vi.mocked(getSession).mockResolvedValue({userId: 'u', email: 'owner@example.com'});
    vi.mocked(listAllLicenses).mockResolvedValue([]);
    expect((await call(request('/api/admin/overview'))).status).toBe(200);
  });
  it('/api/admin/login ve Bearer token ile yönetici erişimi verir', async () => {
    vi.mocked(verifyAdminCredentials).mockResolvedValue({ ok: true, account: 'admin' });
    const loginRes = await call(request('/api/admin/login', {
      method: 'POST',
      headers: { Origin: 'https://example.com', 'Content-Type': 'application/json' },
      body: JSON.stringify({ account: 'admin', password: 'secret-pass' }),
    }));
    expect(loginRes.status).toBe(200);

    vi.mocked(verifyAdminToken).mockResolvedValue({ ok: true });
    vi.mocked(listAllLicenses).mockResolvedValue([]);
    const overviewRes = await call(request('/api/admin/overview', { headers: { Authorization: 'Bearer secret-pass' } }));
    expect(overviewRes.status).toBe(200);
  });
  it('başka kaynaktan değişiklik isteğini reddeder', async () => {
    expect((await call(request('/api/auth/logout', {method: 'POST', headers: {Origin: 'https://other.example'}}))).status).toBe(403);
  });
  it('geçersiz çıktıda indirme hakkı tüketmez', async () => {
    vi.mocked(getSession).mockResolvedValue({userId: 'u', email: 'owner@example.com'});
    const response = await call(request('/api/export/svg', {method: 'POST', headers: {Origin: 'https://example.com', 'Content-Type': 'application/json'}, body: JSON.stringify({stones: [], gap: 0.4})}));
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(consumeLicenseDownload).not.toHaveBeenCalled();
  });
  it('geçerli çıktı için hesabın hakkını bir kez kullanır', async () => {
    vi.mocked(getSession).mockResolvedValue({userId: 'u', email: 'owner@example.com'});
    vi.mocked(findLicenseByUserId).mockResolvedValue({licenseKey: 'key'} as never);
    vi.mocked(consumeLicenseDownload).mockResolvedValue({allowed: true, license: {remainingDownloads: 4} as never});
    const response = await call(request('/api/export/svg', {method: 'POST', headers: {Origin: 'https://example.com', 'Content-Type': 'application/json'}, body: JSON.stringify({stones: [{x: 0, y: 0, stoneDiameter: 2, holeDiameter: 2}], gap: 0.4})}));
    expect(response.status).toBe(200);
    expect(consumeLicenseDownload).toHaveBeenCalledTimes(1);
    expect(await response.text()).toContain('<svg');
  });
});
