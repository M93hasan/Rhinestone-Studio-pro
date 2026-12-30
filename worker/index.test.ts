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
  listAllLicenses: vi.fn(),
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
    expect((await call(request('/api/export/authorize', {method: 'POST', headers: {Origin: 'https://example.com'}}))).status).toBe(401);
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
  const key = 'abcd0123-0000-4000-8000-000000000000';
  const post = (path = 'authorize', body?: string, id = key) => call(request('/api/export/' + path, {
    method: 'POST', headers: {Origin: 'https://example.com', 'Idempotency-Key': id, 'X-License-Id':'L'}, body,
  }));
  it('geometri, eski yollar ve hatalı kimlik için hak kullanmaz', async () => {
    vi.mocked(getSession).mockResolvedValue({userId:'u', email:'u@example.com',authMethod:'google'});
    vi.mocked(findLicenseByUserId).mockResolvedValue({id:'L'} as never);
    for (const path of ['svg','dxf']) expect((await post(path)).status).toBe(404);
    expect((await post('authorize','{}')).status).toBe(400);
    expect((await post('authorize',undefined,'')).status).toBe(400);
    vi.mocked(findLicenseByUserId).mockResolvedValue({id:'other'} as never);
    expect((await post()).status).toBe(409);
    expect(consumeLicenseDownload).not.toHaveBeenCalled();
  });
  it('yalnız oturum lisansını kullanır ve kota reddini iletir', async () => {
    vi.mocked(getSession).mockResolvedValue({userId:'u', email:'u@example.com',authMethod:'password'});
    vi.mocked(findLicenseByUserId).mockResolvedValue({id:'L'} as never);
    vi.mocked(consumeLicenseDownload).mockResolvedValueOnce({allowed:true,license:{} as never})
      .mockResolvedValueOnce({allowed:false,license:{} as never,reason:'Hak bitti'});
    expect((await post()).status).toBe(200);
    expect(consumeLicenseDownload).toHaveBeenCalledWith(env.DB,'L',key);
    expect((await post()).status).toBe(403);
  });
});
