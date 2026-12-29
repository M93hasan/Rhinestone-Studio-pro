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
  const [challengeId, setChallengeId] = useState('');
  const [code, setCode] = useState('');
  const requestCode = async () => {
    const response = await fetch('/api/auth/password/otp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
    const data = await response.json() as { error?: string; challengeId?: string };
    if (!response.ok || !data.challengeId) throw new Error(data.error || 'Doğrulama kodu gönderilemedi.');
    setChallengeId(data.challengeId); setCode('');
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (creating && password !== confirmation) { setError('Şifreler birbiriyle eşleşmiyor.'); return; }
    setBusy(true); setError('');
    try {
      if (creating && !challengeId) { await requestCode(); return; }
      const response = await fetch(`/api/auth/password/${creating ? 'register' : 'login'}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, fullName: name, ...(creating ? { challengeId, code } : {}) }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || 'İşlem tamamlanamadı.');
      setPassword(''); setConfirmation(''); setCode(''); setChallengeId(''); await onSignedIn();
    } catch (err) { setError(err instanceof Error ? err.message : 'İşlem tamamlanamadı.'); }
    finally { setBusy(false); }
  };
  const toggle = () => { setCreating(!creating); setError(''); setPassword(''); setConfirmation(''); setChallengeId(''); setCode(''); };
  const resend = async () => {
    setBusy(true); setError('');
    try { await requestCode(); } catch (err) { setError(err instanceof Error ? err.message : 'Kod gönderilemedi.'); }
    finally { setBusy(false); }
  };
  return <div className={styles.card}>
    <form onSubmit={submit} className={styles.form}>
      <h3 className={styles.heading}>{creating ? 'Hesap Oluştur' : 'E-posta ile Giriş'}</h3>
      {creating && <label className={styles.label} htmlFor="account-name">Ad Soyad</label>}
      {creating && <div className={styles.inputForm}><UserRound size={20} aria-hidden="true" /><input id="account-name" className={styles.input} placeholder="Adınızı girin" required autoComplete="name" disabled={busy} value={name} onChange={e => setName(e.target.value)} /></div>}
      <label className={styles.label} htmlFor="account-email">E-posta</label>
      <div className={styles.inputForm}><Mail size={20} aria-hidden="true" /><input id="account-email" className={styles.input} placeholder="E-posta adresinizi girin" type="email" required autoComplete="email" readOnly={Boolean(challengeId)} disabled={busy} value={email} onChange={e => setEmail(e.target.value)} /></div>
      <label className={styles.label} htmlFor="account-password">Şifre</label>
      <div className={styles.inputForm}><LockKeyhole size={20} aria-hidden="true" /><input id="account-password" className={styles.input} placeholder="Şifrenizi girin" type="password" required minLength={12} autoComplete={creating ? 'new-password' : 'current-password'} disabled={busy} value={password} onChange={e => setPassword(e.target.value)} /></div>
      {creating && <><label className={styles.label} htmlFor="account-confirmation">Şifre tekrar</label><div className={styles.inputForm}><LockKeyhole size={20} aria-hidden="true" /><input id="account-confirmation" className={styles.input} placeholder="Şifrenizi tekrar girin" type="password" required minLength={12} autoComplete="new-password" disabled={busy} value={confirmation} onChange={e => setConfirmation(e.target.value)} /></div><p className={styles.note}>Şifren en az 12 karakter olmalı. E-posta adresini doğrulaman gerekir.</p></>}
      {creating && challengeId && <>
        <p className={styles.note} role="status">E-postana gönderilen 6 haneli kodu gir. Kod 10 dakika geçerlidir.</p>
        <label className={styles.label} htmlFor="account-otp">Doğrulama kodu</label>
        <div className={styles.inputForm}><Mail size={20} aria-hidden="true" /><input id="account-otp" className={styles.input} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required disabled={busy} value={code} onChange={e => setCode(e.target.value.replace(/[^0-9]/g, ''))} /></div>
        <p className={styles.text}><button type="button" disabled={busy} onClick={() => void resend()} className={styles.link}>Yeni kod gönder</button> · <button type="button" disabled={busy} onClick={() => { setChallengeId(''); setCode(''); setError(''); }} className={styles.link}>E-postayı değiştir</button></p>
      </>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <button disabled={busy} type="submit" className={styles.submit}>{busy ? 'Bekleyin...' : creating ? (challengeId ? 'Hesabı doğrula' : 'Doğrulama kodu gönder') : 'Giriş Yap'}</button>
      <p className={styles.text}>{creating ? 'Zaten hesabın var mı?' : 'Hesabın yok mu?'} <button type="button" disabled={busy} onClick={toggle} className={styles.link}>{creating ? 'Giriş Yap' : 'Hesap Oluştur'}</button></p>
    </form>
    <div className={styles.google}><GoogleSignIn onSignedIn={onSignedIn} /></div>
  </div>;
}


