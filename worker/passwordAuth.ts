import { scrypt, timingSafeEqual } from 'node:crypto';
import { generateLicenseKey } from './licenseService';
import { createUserSession } from './googleAuth';

const parameters = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const unhex = (value: string) => Uint8Array.from(value.match(/../g) ?? [], b => parseInt(b, 16));
const normalizeEmail = (email: unknown) => typeof email === 'string' ? email.trim().toLowerCase() : '';
function validate(email: string, password: unknown): asserts password is string {
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' || password.length < 12 || new TextEncoder().encode(password).length > 1024) {
    throw new Error('Geçerli e-posta ve en az 12 karakterli bir şifre girin.');
  }
}
async function hashPassword(password: string, salt: Uint8Array): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 32, parameters, (error, key) => error ? reject(error) : resolve(new Uint8Array(key)));
  });
}

async function limit(db: D1Database, key: string, max: number): Promise<void> {
  const now = Date.now(), cutoff = now - 15 * 60 * 1000;
  const row = await db.prepare(`INSERT INTO auth_rate_limits (key,window_start,attempts) VALUES (?,?,1)
    ON CONFLICT(key) DO UPDATE SET window_start=CASE WHEN window_start<? THEN excluded.window_start ELSE window_start END,
    attempts=CASE WHEN window_start<? THEN 1 ELSE attempts+1 END RETURNING attempts`)
    .bind(key, now, cutoff, cutoff).first<{ attempts: number }>();
  if (!row || row.attempts > max) throw new Error('Çok fazla deneme yapıldı; lütfen daha sonra tekrar deneyin.');
}
async function rateKey(value: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
}
export async function limitAdminLogin(db: D1Database, ip: string): Promise<void> {
  await limit(db, 'admin-login-ip:' + await rateKey(ip), 10);
}
export async function passwordRegister(db: D1Database, input: { email: unknown; password: unknown; fullName?: unknown }, adminEmail: string | undefined, ip: string, verifyEmail: (email: string) => Promise<void>): Promise<string> {
  const email = normalizeEmail(input.email);
  validate(email, input.password);
  if (adminEmail && email === adminEmail.toLowerCase()) throw new Error('Bu e-posta adresiyle kayıt oluşturulamıyor.');
  await limit(db, 'register-ip:' + await rateKey(ip), 10);
  const existing = await db.prepare('SELECT id FROM users WHERE email=?').bind(email).first();
  if (existing) throw new Error('Bu e-posta adresiyle kayıt oluşturulamıyor.');
  await verifyEmail(email);
  const name = typeof input.fullName === 'string' && input.fullName.trim() ? input.fullName.trim().slice(0, 120) : email;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const passwordHash = await hashPassword(input.password, salt);
  const userId = crypto.randomUUID(), now = new Date().toISOString();
  await db.batch([
    db.prepare("INSERT INTO users (id,full_name,email,company,status,created_at,updated_at) VALUES (?,?,?,'','active',?,?)").bind(userId, name, email, now, now),
    db.prepare("INSERT INTO licenses (id,user_id,license_key,license_type,status,download_limit,downloads_used,starts_at,expires_at,notes,created_at,updated_at) VALUES (?,?,?,'quota','active',5,0,?,NULL,'',?,?)").bind(crypto.randomUUID(), userId, generateLicenseKey(), now, now, now),
    db.prepare("INSERT INTO password_credentials (user_id,salt_hex,password_hash_hex,algorithm,cost_n,cost_r,cost_p,created_at) VALUES (?,?,?,'scrypt',?,?,?,?)").bind(userId, hex(salt), hex(passwordHash), parameters.N, parameters.r, parameters.p, now),
  ]);
  return createUserSession(db, userId, 'password');
}
export async function passwordLogin(db: D1Database, input: { email: unknown; password: unknown }, ip: string): Promise<string> {
  const email = normalizeEmail(input.email);
  validate(email, input.password);
  await limit(db, 'login-ip:' + await rateKey(ip), 30);
  await limit(db, 'login-email:' + await rateKey(email), 8);
  const record = await db.prepare(`SELECT u.id AS userId, u.status, p.salt_hex AS salt, p.password_hash_hex AS passwordHash, p.algorithm, p.cost_n AS costN, p.cost_r AS costR, p.cost_p AS costP
    FROM users u JOIN password_credentials p ON p.user_id=u.id WHERE u.email=? LIMIT 1`).bind(email)
    .first<{ userId: string; status: string; salt: string; passwordHash: string; algorithm: string; costN: number; costR: number; costP: number }>();
  if (record && (record.algorithm !== 'scrypt' || record.costN !== parameters.N || record.costR !== parameters.r || record.costP !== parameters.p)) throw new Error('Hesap şifre ayarı desteklenmiyor.');
  const calculated = await hashPassword(input.password, record ? unhex(record.salt) : new Uint8Array(16));
  const expected = record ? unhex(record.passwordHash) : new Uint8Array(32);
  const matches = expected.length === calculated.length && timingSafeEqual(calculated, expected);
  if (!record || record.status !== 'active' || !matches) throw new Error('E-posta veya şifre hatalı.');
  return createUserSession(db, record.userId, 'password');
}


