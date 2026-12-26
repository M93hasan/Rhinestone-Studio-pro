import { useEffect, useRef, useState } from 'react';

type GoogleIdentity = { accounts: { id: { initialize: (options: { client_id: string; callback: (value: { credential: string }) => void }) => void; renderButton: (element: HTMLElement, options: Record<string, unknown>) => void } } };
declare global { interface Window { google?: GoogleIdentity } }

export function GoogleSignIn({ onSignedIn }: { onSignedIn: () => Promise<void> }) {
  const button = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    let script: HTMLScriptElement | null = null;
    void (async () => {
      try {
        const response = await fetch('/api/auth/config');
        const config = await response.json() as { clientId?: string };
        if (!response.ok || !config.clientId) throw new Error('Google girişi henüz yapılandırılmadı.');
        const initialize = () => {
          if (cancelled || !window.google || !button.current) return;
          window.google.accounts.id.initialize({ client_id: config.clientId!, callback: value => {
            void (async () => {
              try {
                const result = await fetch('/api/auth/google', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ credential: value.credential }) });
                const data = await result.json() as { error?: string };
                if (!result.ok) throw new Error(data.error || 'Google girişi başarısız.');
                await onSignedIn();
              } catch (err) { if (!cancelled) setError(err instanceof Error ? err.message : 'Giriş başarısız.'); }
            })();
          } });
          window.google.accounts.id.renderButton(button.current, { theme: 'outline', size: 'large', text: 'signin_with', locale: 'tr' });
        };
        if (window.google) initialize();
        else {
          script = document.createElement('script');
          script.src = 'https://accounts.google.com/gsi/client';
          script.async = true;
          script.onload = initialize;
          script.onerror = () => { if (!cancelled) setError('Google giriş hizmeti yüklenemedi.'); };
          document.head.appendChild(script);
        }
      } catch (err) { if (!cancelled) setError(err instanceof Error ? err.message : 'Giriş yüklenemedi.'); }
    })();
    return () => { cancelled = true; if (script) { script.onload = null; script.onerror = null; } };
  }, [onSignedIn]);
  return <div className="space-y-2"><div ref={button} />{error && <p role="alert">{error}</p>}</div>;
}
