import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestRegistrationOtp, consumeRegistrationOtp } from './registrationOtp';

const env = { RESEND_API_KEY: 'test-only-key', RESEND_FROM_EMAIL: 'sender@example.test', ADMIN_EMAIL: 'owner@example.test' };
function database() {
  const raw = new DatabaseSync(':memory:');
  for (const f of ['0001_licenses.sql','0002_google_sessions.sql','0003_email_password.sql','0005_registration_otp.sql']) raw.exec(readFileSync('migrations/' + f, 'utf8'));
  const db = { prepare: (sql: string) => ({ bind: (...args: Array<string|number>) => ({
    first: async () => raw.prepare(sql).get(...args) ?? null,
    run: async () => raw.prepare(sql).run(...args),
  }) }) } as unknown as D1Database;
  return { raw, db };
}
function mail() {
  let code = '';
  const send = vi.fn(async (_url: string, init: RequestInit) => {
    code = JSON.parse(String(init.body)).text.match(/\b\d{6}\b/)[0];
    return new Response('{}', {status:200});
  });
  vi.stubGlobal('fetch', send);
  return {send, code: () => code};
}
afterEach(() => vi.unstubAllGlobals());
describe('Resend kayıt OTP doğrulaması', () => {
  it('hash saklar, doğru e-postaya bağlı ve tek kullanımlı kod üretir', async () => {
    const {raw,db} = database(), m = mail(), now = Date.now();
    try {
      const challenge = await requestRegistrationOtp(db, 'User@example.test', env, 'ip-one', now);
      expect(challenge.expiresIn).toBe(600);
      expect(m.send).toHaveBeenCalledOnce();
      const row = raw.prepare('SELECT * FROM registration_otp').get();
      expect(row?.code_hash).toMatch(/^[a-f0-9]{64}$/);
      expect(row?.code_hash).not.toBe(m.code());
      expect(raw.prepare('SELECT count(*) AS count FROM users').get()?.count).toBe(0);
      await expect(consumeRegistrationOtp(db,'other@example.test',challenge.challengeId,m.code(),env,now+1)).rejects.toThrow(/geçersiz/);
      await expect(consumeRegistrationOtp(db,'user@example.test',challenge.challengeId,m.code(),env,now+1)).resolves.toBeUndefined();
      await expect(consumeRegistrationOtp(db,'user@example.test',challenge.challengeId,m.code(),env,now+2)).rejects.toThrow(/geçersiz/);
    } finally { raw.close(); }
  });
  it('beş yanlış tahminden sonra doğrulamayı kilitler ve süre dolumunu engeller', async () => {
    const {raw,db} = database(), m = mail(), now = Date.now();
    try {
      const challenge = await requestRegistrationOtp(db,'user@example.test',env,'ip-one',now);
      const wrong = m.code() === '000000' ? '111111' : '000000';
      for (let i=0;i<5;i++) await expect(consumeRegistrationOtp(db,'user@example.test',challenge.challengeId,wrong,env,now+1)).rejects.toThrow(/geçersiz/);
      await expect(consumeRegistrationOtp(db,'user@example.test',challenge.challengeId,m.code(),env,now+1)).rejects.toThrow(/geçersiz/);
      const next = await requestRegistrationOtp(db,'user@example.test',env,'ip-one',now+61_000);
      await expect(consumeRegistrationOtp(db,'user@example.test',next.challengeId,m.code(),env,now+661_000)).rejects.toThrow(/geçersiz/);
    } finally { raw.close(); }
  });
  it('yapılandırmasız veya başarısız e-posta gönderimini kapalı tutar', async () => {
    const {raw,db} = database();
    try {
      await expect(requestRegistrationOtp(db,'user@example.test',{},'ip')).rejects.toMatchObject({status:503});
      vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('{}',{status:500})));
      await expect(requestRegistrationOtp(db,'user@example.test',env,'ip')).rejects.toMatchObject({status:502});
      expect(raw.prepare('SELECT count(*) AS count FROM registration_otp').get()?.count).toBe(0);
    } finally { raw.close(); }
  });
});

