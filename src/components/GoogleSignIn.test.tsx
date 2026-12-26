import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GoogleSignIn } from './GoogleSignIn';

afterEach(() => { vi.unstubAllGlobals(); delete window.google; });
describe('Google giriş düğmesi', () => {
  it('Google yanıtını sunucuya gönderir ve başarılı oturumu bildirir', async () => {
    let callback: ((value: { credential: string }) => void) | undefined;
    window.google = { accounts: { id: {
      initialize: options => { callback = options.callback; },
      renderButton: element => { element.textContent = 'Google ile giriş'; },
    } } };
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ clientId: 'test-client' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const signedIn = vi.fn().mockResolvedValue(undefined);
    render(<GoogleSignIn onSignedIn={signedIn} />);
    await screen.findByText('Google ile giriş');
    callback!({ credential: 'example-token' });
    await waitFor(() => expect(signedIn).toHaveBeenCalledOnce());
    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/google');
  });
  it('istemci yapılandırılmamışsa açıklama gösterir', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ clientId: null }), { status: 200 })));
    render(<GoogleSignIn onSignedIn={async () => {}} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Google girişi henüz yapılandırılmadı');
  });
});
