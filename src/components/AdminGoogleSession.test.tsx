import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminPanelDialog } from './AdminPanelDialog';
afterEach(() => vi.unstubAllGlobals());
const props = { open: true, onClose: vi.fn(), backendMode: 'cloudflare' as const, onChangeBackendMode: vi.fn(), activeLicenseKey: null, onUseLicenseKey: vi.fn().mockResolvedValue(undefined), onRefreshActiveLicense: vi.fn().mockResolvedValue(undefined) };
describe('Yönetici giriş ekranı', () => {
  it('yalnız e-posta ve şifre girişini gösterir', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', {status:403})));
    render(<AdminPanelDialog {...props} />);
    expect(await screen.findByRole('heading', {name:'Admin Girişi'})).toBeInTheDocument();
    expect(screen.getByLabelText('Yönetici Hesabı')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Yönetici Şifresi')).toHaveAttribute('type', 'password');
    expect(screen.queryByRole('button', {name:/Google/i})).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name:/Hesap Oluştur/i})).not.toBeInTheDocument();
  });
});
