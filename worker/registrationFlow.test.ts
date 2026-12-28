import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from './index';

describe('Doğrulanmış kayıt akışı', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('kodu doğrulamadan hesap açmaz; doğrulama sonrasında bir hesap ve beş hak oluşturur', async () => {
    const raw = new DatabaseSync(':memory:');
    for (const file of ['0001_licenses.sql', '0002_google_sessions.sql', '0003_email_password.sql', '0004_admin_sessions.sql', '0005_registration_otp.sql']) {
      raw.exec(readFileSync(`migrations/${file}`, 'utf8'));
    }
    const db = {
      prepare(sql: string) {
        return { bind(...values: Array<string | number | null>) {
          return {
            first: async () => raw.prepare(sql).get(...values) ?? null,
            run: async () => ({ meta: raw.prepare(sql).run(...values) }),
            all: async () => ({ results: raw.prepare(sql).all(...values) }),
          };
        } };
      },
      async batch(commands: Array<{ run: () => Promise<unknown> }>) {
        raw.exec('BEGIN');
        try { for (const command of commands) await command.run(); raw.exec('COMMIT'); }
        catch (error) { raw.exec('ROLLBACK'); throw error; }
      },
    } as unknown as D1Database;
    let code = '';
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      code = JSON.parse(String(init.body)).text.match(/\b\d{6}\b/)[0];
      return new Response('{}', { status: 200 });
    }));
    const env = { DB: db, ADMIN_EMAIL: 'owner@example.test', RESEND_API_KEY: 'test-key', RESEND_FROM_EMAIL: 'sender@example.test' } as Parameters<typeof worker.fetch>[1];
    const post = (path: string, data: unknown) => worker.fetch(new Request(`https://example.test${path}`, {
      method: 'POST', headers: { Origin: 'https://example.test', 'Content-Type': 'application/json', 'CF-Connecting-IP': '127.0.0.1' }, body: JSON.stringify(data),
    }), env);
    const input = { email: 'new@example.test', password: 'test-password-12345', fullName: 'Test' };
    try {
      const issued = await post('/api/auth/password/otp', { email: input.email });
      expect(issued.status).toBe(200);
      const challenge = await issued.json() as { challengeId: string };
      expect(raw.prepare('SELECT count(*) AS n FROM users').get()?.n).toBe(0);
      expect(raw.prepare('SELECT count(*) AS n FROM licenses').get()?.n).toBe(0);
      const invalid = await post('/api/auth/password/register', { ...input, challengeId: challenge.challengeId, code: code === '000000' ? '111111' : '000000' });
      expect(invalid.status).toBe(400);
      expect(raw.prepare('SELECT count(*) AS n FROM users').get()?.n).toBe(0);
      const response = await post('/api/auth/password/register', { ...input, challengeId: challenge.challengeId, code });
      expect(response.status).toBe(200);
      expect(response.headers.get('set-cookie')).toContain('HttpOnly');
      expect(raw.prepare('SELECT count(*) AS n FROM users').get()?.n).toBe(1);
      expect(raw.prepare('SELECT download_limit, downloads_used FROM licenses').get()).toMatchObject({ download_limit: 5, downloads_used: 0 });
      const replay = await post('/api/auth/password/register', { ...input, challengeId: challenge.challengeId, code });
      expect(replay.status).toBeGreaterThanOrEqual(400);
      expect(raw.prepare('SELECT count(*) AS n FROM licenses').get()?.n).toBe(1);
    } finally { raw.close(); }
  }, 30000);
});
