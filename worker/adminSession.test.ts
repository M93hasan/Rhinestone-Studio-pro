import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createAdminSession, hasAdminSession, removeAdminSession } from './adminSession';

describe('Yönetici oturumu', () => {
  it('yalnız belirlenen yönetici e-postası ve ayrı güvenli çerezle yetki verir', async () => {
    const raw = new DatabaseSync(':memory:');
    raw.exec(readFileSync('migrations/0004_admin_sessions.sql', 'utf8'));
    const db = { prepare: (sql: string) => ({ bind: (...args: string[]) => ({
      run: async () => raw.prepare(sql).run(...args),
      first: async () => raw.prepare(sql).get(...args) ?? null,
    }) }) } as unknown as D1Database;
    const cookie = await createAdminSession(db, 'owner@example.test');
    expect(cookie).toContain('HttpOnly'); expect(cookie).toContain('SameSite=Strict');
    const request = new Request('https://site.test/admin', {headers:{Cookie:cookie.split(';')[0]}});
    expect(await hasAdminSession(db, request, 'owner@example.test')).toBe(true);
    expect(await hasAdminSession(db, request, 'other@example.test')).toBe(false);
    await removeAdminSession(db, request);
    expect(await hasAdminSession(db, request, 'owner@example.test')).toBe(false);
    raw.close();
  });
});
