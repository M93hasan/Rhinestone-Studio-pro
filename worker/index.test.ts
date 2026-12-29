import { beforeEach, describe, expect, it, vi } from 'vitest';
import worker from './index';
import { getSession } from './googleAuth';
import { hasAdminSession, createAdminSession } from './adminSession';
vi.mock('./adminSession', () => ({ hasAdminSession: vi.fn(), createAdminSession: vi.fn(), removeAdminSession: vi.fn() }));
vi.mock('./passwordAuth', () => ({ passwordLogin: vi.fn(), passwordRegister: vi.fn(), limitAdminLogin: vi.fn() }));
import {
  consumeLicenseDownload,
  findLicenseByUserId,
  listAllLicenses,
  verifyAdminCredentials,
} from './licenseService';
vi.mock('./googleAuth', () => ({ getSession: vi.fn(), googleLogin: vi.fn(), logout: vi.fn() }));
vi.mock('./licenseService', () => ({
  findLicenseByUserId: vi.fn(), consumeLicenseDownload: vi.fn(), createUserAndLicense: vi.fn(),
  findLicenseByKey: vi.fn(), listAllLicenses: vi.fn(), registerTrialUser: vi.fn(),
  updateLicenseByAdmin: vi.fn(), updateUserStatusByAdmin: vi.fn(), buildBlockedReason: vi.fn(),
  verifyAdminCredentials: vi.fn(),
}));
const env = { DB: {}, ADMIN_EMAIL: 'owner@example.com', GOOGLE_CLIENT_ID: 'client', ADMIN_PASSWORD: 'secret-password-123' } as unknown as Parameters<typeof worker.fetch>[1];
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
    vi.mocked(getSession).mockResolvedValue({userId: 'u', email: 'other@example.com', authMethod: 'google'});
    expect((await call(request('/api/admin/overview'))).status).toBe(403);
  });
  it('aynı e-postayı kullanan şifre oturumuna yönetici yetkisi vermez', async () => {
    vi.mocked(getSession).mockResolvedValue({userId: 'u', email: 'owner@example.com', authMethod: 'password'});
    expect((await call(request('/api/admin/overview'))).status).toBe(403);
  });
  it('Google hesabı yönetici yetkisi vermez', async () => {
    vi.mocked(getSession).mockResolvedValue({userId: 'u', email: 'owner@example.com', authMethod: 'google'});
    vi.mocked(hasAdminSession).mockResolvedValue(false);
    expect((await call(request('/api/admin/overview'))).status).toBe(403);
  });
  it('şifreli yönetici girişini yalnız yapılandırılmış yönetici hesabına bağlar', async () => {
    vi.mocked(verifyAdminCredentials).mockResolvedValue({ ok: true, account: 'owner@example.com' });
    vi.mocked(createAdminSession).mockResolvedValue('__Host-rsp_admin=test; Secure; HttpOnly');
    const response = await call(request('/api/admin/login', { method: 'POST', headers: { Origin: 'https://example.com', 'Content-Type': 'application/json' }, body: JSON.stringify({ account:'owner@example.com', password:'admin-secret' }) }));
    expect(response.status).toBe(200);
    expect(verifyAdminCredentials).toHaveBeenCalledWith('owner@example.com','admin-secret','secret-password-123','owner@example.com');
  });
  it('Bearer başlığı veya normal kullanıcı oturumu yönetici erişimi vermez', async () => {
    vi.mocked(hasAdminSession).mockResolvedValue(false);
    expect((await call(request('/api/admin/overview', {headers:{Authorization:'Bearer other'}}))).status).toBe(403);
  });
  it('yalnız ayrı yönetici oturumuyla panele erişir', async () => {
    vi.mocked(hasAdminSession).mockResolvedValue(true);
    vi.mocked(listAllLicenses).mockResolvedValue([]);
    expect((await call(request('/api/admin/overview'))).status).toBe(200);
  });
  it('başka kaynaktan değişiklik isteğini reddeder', async () => {
    expect((await call(request('/api/auth/logout', {method: 'POST', headers: {Origin: 'https://other.example'}}))).status).toBe(403);
  });
  it('geçersiz çıktıda indirme hakkı tüketmez', async () => {
    vi.mocked(getSession).mockResolvedValue({userId: 'u', email: 'owner@example.com', authMethod: 'google'});
    const response = await call(request('/api/export/svg', {method: 'POST', headers: {Origin: 'https://example.com', 'Content-Type': 'application/json'}, body: JSON.stringify({stones: [], gap: 0.4})}));
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(consumeLicenseDownload).not.toHaveBeenCalled();
  });
  it('geçerli çıktı için hesabın hakkını bir kez kullanır', async () => {
    vi.mocked(getSession).mockResolvedValue({userId: 'u', email: 'owner@example.com', authMethod: 'google'});
    vi.mocked(findLicenseByUserId).mockResolvedValue({licenseKey: 'key'} as never);
    vi.mocked(consumeLicenseDownload).mockResolvedValue({allowed: true, license: {remainingDownloads: 4} as never});
    const response = await call(request('/api/export/svg', {method: 'POST', headers: {Origin: 'https://example.com', 'Content-Type': 'application/json'}, body: JSON.stringify({stones: [{x: 0, y: 0, stoneDiameter: 2, holeDiameter: 2}], gap: 0.4})}));
    expect(response.status).toBe(200);
    expect(consumeLicenseDownload).toHaveBeenCalledTimes(1);
    expect(await response.text()).toContain('<svg');
  });
  it('DXF indirmede oturum ve geçerli geometri olmadan hak kullanmaz', async () => {
    const opts = { method: 'POST', headers: { Origin: 'https://example.com', 'Content-Type': 'application/json' }, body: JSON.stringify({ stones: [], gap: 0.4, heightMm: 20 }) };
    vi.mocked(getSession).mockResolvedValue(null);
    expect((await call(request('/api/export/dxf', opts))).status).toBe(401);
    vi.mocked(getSession).mockResolvedValue({ userId: 'u', email: 'user@example.com', authMethod: 'google' });
    expect((await call(request('/api/export/dxf', opts))).status).toBe(400);
    expect(consumeLicenseDownload).not.toHaveBeenCalled();
  });
  it('geçerli DXF için bir hak tüketir ve milimetre tabanlı delik üretir', async () => {
    vi.mocked(getSession).mockResolvedValue({ userId: 'u', email: 'user@example.com', authMethod: 'google' });
    vi.mocked(findLicenseByUserId).mockResolvedValue({ licenseKey: 'key' } as never);
    vi.mocked(consumeLicenseDownload).mockResolvedValue({ allowed: true, license: { remainingDownloads: 4 } as never });
    const response = await call(request('/api/export/dxf', { method: 'POST', headers: { Origin: 'https://example.com', 'Content-Type': 'application/json' }, body: JSON.stringify({ stones: [{ x: 1, y: 2, stoneDiameter: 2, holeDiameter: 2 }], gap: 0.4, heightMm: 20 }) }));
    expect(response.status).toBe(200);
    const data = await response.json() as { dxf: string; license: { remainingDownloads: number } };
    expect(data.dxf).toContain('$INSUNITS\n70\n4');
    expect(data.dxf).toContain('CIRCLE');
    expect(data.license.remainingDownloads).toBe(4);
    expect(consumeLicenseDownload).toHaveBeenCalledOnce();
  });
  it('hakkı bitmiş kullanıcıya DXF vermez', async () => {
    vi.mocked(getSession).mockResolvedValue({ userId: 'u', email: 'user@example.com', authMethod: 'google' });
    vi.mocked(findLicenseByUserId).mockResolvedValue({ licenseKey: 'key' } as never);
    vi.mocked(consumeLicenseDownload).mockResolvedValue({ allowed: false, reason: 'Hak bitti', license: {} } as never);
    const response = await call(request('/api/export/dxf', { method: 'POST', headers: { Origin: 'https://example.com', 'Content-Type': 'application/json' }, body: JSON.stringify({ stones: [{ x: 1, y: 2, stoneDiameter: 2, holeDiameter: 2 }], gap: 0.4 }) }));
    expect(response.status).toBe(403);
    expect(await response.json()).not.toHaveProperty('dxf');
  });
  it('çakışan deliklerde indirme kotasını tüketmez', async () => {
    vi.mocked(getSession).mockResolvedValue({ userId: 'u', email: 'user@example.com', authMethod: 'google' });
    const response = await call(request('/api/export/dxf', { method: 'POST', headers: { Origin: 'https://example.com', 'Content-Type': 'application/json' }, body: JSON.stringify({ stones: [{ x: 0, y: 0, stoneDiameter: 2, holeDiameter: 2 }, { x: 1, y: 0, stoneDiameter: 2, holeDiameter: 2 }], gap: 0.4 }) }));
    expect(response.status).toBe(400);
    expect(consumeLicenseDownload).not.toHaveBeenCalled();
  });
  it('DXF için referans çizgilerini döndürür ve geçersiz referansta hak harcamaz', async () => {
    vi.mocked(getSession).mockResolvedValue({ userId: 'u', email: 'user@example.com', authMethod: 'google' });
    vi.mocked(findLicenseByUserId).mockResolvedValue({ licenseKey: 'key' } as never);
    vi.mocked(consumeLicenseDownload).mockResolvedValue({ allowed: true, license: { remainingDownloads: 4 } as never });
    const input = { stones: [{ x: 1, y: 2, stoneDiameter: 2, holeDiameter: 2 }], gap: 0.4, reference: { openPaths: [{ layer: 'MARKS', points: [{ x: 0, y: 0 }, { x: 10, y: 10 }] }] } };
    const post = (body: unknown) => call(request('/api/export/dxf', { method: 'POST', headers: { Origin: 'https://example.com', 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
    const response = await post(input);
    expect(response.status).toBe(200);
    expect((await response.json() as { dxf: string }).dxf).toContain('LWPOLYLINE');
    expect(consumeLicenseDownload).toHaveBeenCalledTimes(1);
    const invalid = await post({ ...input, reference: { openPaths: [{ points: [{ x: 0, y: 0 }, { x: 'invalid', y: 2 }] }] } });
    expect(invalid.status).toBe(400);
    expect(consumeLicenseDownload).toHaveBeenCalledTimes(1);
  });
});


