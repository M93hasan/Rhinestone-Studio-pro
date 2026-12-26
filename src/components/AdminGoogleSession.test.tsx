import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminPanelDialog } from './AdminPanelDialog';

afterEach(() => vi.unstubAllGlobals());
const props = { open: true, onClose: vi.fn(), backendMode: 'cloudflare' as const, onChangeBackendMode: vi.fn(), activeLicenseKey: null, onUseLicenseKey: vi.fn().mockResolvedValue(undefined), onRefreshActiveLicense: vi.fn().mockResolvedValue(undefined) };

describe('Google yönetici oturumu', () => {
  it('yetkili oturumla paneli açar ve boş parola başlığı göndermez', async () => {
    const calls = vi.fn(async (path: string) => {
      if (path === '/api/auth/me') return new Response(JSON.stringify({isAdmin: true, license: {fullName: 'Yönetici'}}));
      if (path === '/api/admin/overview') return new Response(JSON.stringify({licenses: []}));
      return new Response(JSON.stringify({clientId: null}));
    });
    vi.stubGlobal('fetch', calls);
    render(<AdminPanelDialog {...props} />);
    expect(await screen.findByRole('heading', {name: /Yönetim Paneli/})).toBeInTheDocument();
    const overview = calls.mock.calls.find(call => call[0] === '/api/admin/overview');
    expect(overview).toBeDefined();
    expect((overview as unknown as [string, RequestInit])[1].headers).toEqual({});
  });
  it('yönetici olmayan Google hesabına paneli açmaz', async () => {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => new Response(JSON.stringify(path === '/api/auth/me' ? {isAdmin: false} : {clientId: null}))));
    render(<AdminPanelDialog {...props} />);
    expect(await screen.findByRole('heading', {name: 'Admin Girişi'})).toBeInTheDocument();
    expect(screen.queryByRole('heading', {name: /Yönetim Paneli/})).not.toBeInTheDocument();
  });
});
