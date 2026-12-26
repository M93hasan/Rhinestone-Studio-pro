import { useState } from 'react';

export function PasswordSignIn({ onSignedIn }: { onSignedIn: () => Promise<void> }) {
  const [creating, setCreating] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (creating && password !== confirmation) { setError('Şifreler birbiriyle eşleşmiyor.'); return; }
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/auth/password/${creating ? 'register' : 'login'}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, fullName: name }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || 'İşlem tamamlanamadı.');
      setPassword(''); await onSignedIn();
    } catch (err) { setError(err instanceof Error ? err.message : 'İşlem tamamlanamadı.'); }
    finally { setBusy(false); }
  };
  return <form onSubmit={submit} className="space-y-3 rounded-xl border border-[var(--studio-border)] p-3.5">
    <h3 className="font-semibold">{creating ? 'Hesap Oluştur' : 'E-posta ile Giriş'}</h3>
    {creating && <label className="block text-xs">Ad Soyad<input required autoComplete="name" value={name} onChange={e => setName(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" /></label>}
    <label className="block text-xs">E-posta<input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" /></label>
    <label className="block text-xs">Şifre<input type="password" required minLength={12} autoComplete={creating ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" /></label>
    {creating && <label className="block text-xs">Şifre tekrar<input type="password" required minLength={12} autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" /></label>}
    {creating && <p className="text-xs text-[var(--studio-muted)]">Şifren en az 12 karakter olmalı. E-posta doğrulama ve şifre sıfırlama henüz kullanılamıyor.</p>}
    {error && <p role="alert" className="text-xs text-[var(--studio-danger)]">{error}</p>}
    <div className="flex items-center justify-between gap-2"><button type="button" onClick={() => { setCreating(!creating); setError(''); setPassword(''); setConfirmation(''); }} className="text-xs underline">{creating ? 'Zaten hesabım var' : 'Hesap Oluştur'}</button>
      <button disabled={busy} type="submit" className="rounded-lg bg-[var(--studio-accent)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">{busy ? 'Bekleyin...' : creating ? 'Hesap Oluştur' : 'Giriş Yap'}</button></div>
  </form>;
}
