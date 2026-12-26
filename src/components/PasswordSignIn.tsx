// From Uiverse.io by R1SH4BH81 - https://uiverse.io/R1SH4BH81/curly-duck-70
// MIT License, Copyright (c) micaelgomestavares (Micael G. Tavares), R1SH4BH81 (RISHABH MISHRA)
import { useState } from 'react';
import { Mail, UserRound, LockKeyhole } from 'lucide-react';
import { GoogleSignIn } from './GoogleSignIn';
import styles from './PasswordSignIn.module.css';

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
      setPassword(''); setConfirmation(''); await onSignedIn();
    } catch (err) { setError(err instanceof Error ? err.message : 'İşlem tamamlanamadı.'); }
    finally { setBusy(false); }
  };
  const toggle = () => { setCreating(!creating); setError(''); setPassword(''); setConfirmation(''); };
  return <div className={styles.card}>
    <form onSubmit={submit} className={styles.form}>
      <h3 className={styles.heading}>{creating ? 'Hesap Oluştur' : 'E-posta ile Giriş'}</h3>
      {creating && <label className={styles.label} htmlFor="account-name">Ad Soyad</label>}
      {creating && <div className={styles.inputForm}><UserRound size={20} aria-hidden="true" /><input id="account-name" className={styles.input} placeholder="Adınızı girin" required autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></div>}
      <label className={styles.label} htmlFor="account-email">E-posta</label>
      <div className={styles.inputForm}><Mail size={20} aria-hidden="true" /><input id="account-email" className={styles.input} placeholder="E-posta adresinizi girin" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></div>
      <label className={styles.label} htmlFor="account-password">Şifre</label>
      <div className={styles.inputForm}><LockKeyhole size={20} aria-hidden="true" /><input id="account-password" className={styles.input} placeholder="Şifrenizi girin" type="password" required minLength={12} autoComplete={creating ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} /></div>
      {creating && <><label className={styles.label} htmlFor="account-confirmation">Şifre tekrar</label><div className={styles.inputForm}><LockKeyhole size={20} aria-hidden="true" /><input id="account-confirmation" className={styles.input} placeholder="Şifrenizi tekrar girin" type="password" required minLength={12} autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} /></div><p className={styles.note}>Şifren en az 12 karakter olmalı. E-posta doğrulama ve şifre sıfırlama henüz kullanılamıyor.</p></>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <button disabled={busy} type="submit" className={styles.submit}>{busy ? 'Bekleyin...' : creating ? 'Hesap Oluştur' : 'Giriş Yap'}</button>
      <p className={styles.text}>{creating ? 'Zaten hesabın var mı?' : 'Hesabın yok mu?'} <button type="button" onClick={toggle} className={styles.link}>{creating ? 'Giriş Yap' : 'Hesap Oluştur'}</button></p>
    </form>
    <div className={styles.google}><GoogleSignIn onSignedIn={onSignedIn} /></div>
  </div>;
}
