import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PasswordSignIn } from './PasswordSignIn';

vi.mock('./GoogleSignIn', () => ({ GoogleSignIn: () => <div>Google ile giriş</div> }));

afterEach(() => vi.unstubAllGlobals());
describe('E-posta ile hesap', () => {
  it('hesap oluşturma formundan kayıt olup oturumu açar', async () => {
    const user = userEvent.setup(), signedIn = vi.fn().mockResolvedValue(undefined);
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ok:true}), {status:200}));
    vi.stubGlobal('fetch', fetchMock);
    render(<PasswordSignIn onSignedIn={signedIn} />);
    await user.click(screen.getByRole('button', {name:'Hesap Oluştur'}));
    await user.type(screen.getByLabelText('Ad Soyad'), 'Test Kullanıcı');
    await user.type(screen.getByLabelText('E-posta'), 'test@example.test');
    await user.type(screen.getByLabelText('Şifre', {exact:true}), 'ornek-uzun-sifre-123');
    await user.type(screen.getByLabelText('Şifre tekrar'), 'ornek-uzun-sifre-123');
    await user.click(screen.getByRole('button', {name:'Hesap Oluştur'}));
    await waitFor(() => expect(signedIn).toHaveBeenCalledOnce());
    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/password/register');
  });
});
