import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { getSession } from './googleAuth';
import { limitAdminLogin, passwordLogin, passwordRegister } from './passwordAuth';

function database() {
  const raw = new DatabaseSync(':memory:');
  for (const f of ['0001_licenses.sql', '0002_google_sessions.sql', '0003_email_password.sql']) raw.exec(readFileSync(`migrations/${f}`, 'utf8'));
  const wrap = (sql: string) => ({ bind: (...values: Array<string | number>) => ({
    first: async () => raw.prepare(sql).get(...values) ?? null,
    run: async () => raw.prepare(sql).run(...values),
  }) });
  return { raw, db: { prepare: wrap, batch: async (commands: Array<{run: () => Promise<unknown>}>) => {
    raw.exec('BEGIN'); try { for (const command of commands) await command.run(); raw.exec('COMMIT'); } catch (error) { raw.exec('ROLLBACK'); throw error; }
  } } as unknown as D1Database };
}
describe('E-posta ve şifre oturumu', () => {
  it('hesap oluşturur, beş hak verir, şifreyi saklamaz ve giriş yaptırır', async () => {
    const {raw, db} = database();
    const password = 'ornek-uzun-sifre-123';
    const cookie = await passwordRegister(db, {email:'test@example.test',password,fullName:'Test'}, 'owner@example.test', 'test-ip', async () => {});
    expect(cookie).toContain('HttpOnly');
    const row = raw.prepare('SELECT password_hash_hex FROM password_credentials').get() as {password_hash_hex:string};
    expect(row.password_hash_hex).not.toContain(password);
    expect(raw.prepare('SELECT download_limit FROM licenses').get()).toMatchObject({download_limit: 5});
    const session = await getSession(db, new Request('https://example.test', {headers:{Cookie:cookie.split(';')[0]}}));
    expect(session).toMatchObject({email:'test@example.test', authMethod:'password'});
    await expect(passwordLogin(db, {email:'test@example.test',password}, 'test-ip')).resolves.toContain('HttpOnly');
    await expect(passwordLogin(db, {email:'test@example.test',password:'yanlis-uzun-sifre'}, 'test-ip')).rejects.toThrow(/hatalı/);
    raw.close();
  }, 30000);
  it('aynı ağdan çok sayıda yönetici giriş denemesini durdurur', async () => {
    const {raw, db} = database();
    for (let i=0; i<10; i++) await limitAdminLogin(db, 'example-ip');
    await expect(limitAdminLogin(db, 'example-ip')).rejects.toThrow(/Çok fazla/);
    await expect(limitAdminLogin(db, 'other-ip')).resolves.toBeUndefined();
    raw.close();
  });
  it('e-posta doğrulaması başarısızsa hesap ve lisans oluşturmaz', async () => {
    const {raw, db} = database();
    await expect(passwordRegister(db, {email:'unverified@example.test',password:'ornek-uzun-sifre-123'}, 'owner@example.test', 'test-ip', async () => { throw new Error('Kod geçersiz'); })).rejects.toThrow('Kod geçersiz');
    expect(raw.prepare('SELECT count(*) AS count FROM users').get()).toMatchObject({count:0});
    expect(raw.prepare('SELECT count(*) AS count FROM licenses').get()).toMatchObject({count:0});
    raw.close();
  });
  it('yönetici adresiyle şifre hesabı oluşturmaz', async () => {
    const {raw, db} = database();
    await expect(passwordRegister(db, {email:'owner@example.test',password:'ornek-uzun-sifre-123'}, 'owner@example.test', 'test-ip', async () => {})).rejects.toThrow();
    expect(raw.prepare('SELECT count(*) AS count FROM users').get()).toMatchObject({count:0});
    raw.close();
  });
});


