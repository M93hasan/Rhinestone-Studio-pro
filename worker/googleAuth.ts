import { createRemoteJWKSet, jwtVerify } from 'jose';
import { generateLicenseKey } from './licenseService';

const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const cookieName = '__Host-rsp_session';
const maxAge = 60 * 60 * 24 * 7;

async function digest(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}

export function cookieValue(request: Request): string | null {
  const cookie = request.headers.get('Cookie') || '';
  const part = cookie.split(';').map(v => v.trim()).find(v => v.startsWith(`${cookieName}=`));
  return part ? part.slice(cookieName.length + 1) : null;
}

export interface Session { userId: string; email: string; authMethod: 'google' | 'password' }
export async function getSession(db: D1Database, request: Request): Promise<Session | null> {
  const token = cookieValue(request);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return db.prepare(`SELECT s.user_id AS userId, CASE WHEN s.auth_method='google' THEN g.email ELSE u.email END AS email, s.auth_method AS authMethod
    FROM user_sessions s JOIN users u ON u.id=s.user_id LEFT JOIN google_identities g ON g.user_id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>? AND u.status='active'
      AND (s.auth_method != 'google' OR g.google_sub IS NOT NULL) LIMIT 1`)
    .bind(await digest(token), new Date().toISOString()).first<Session>();
}

export async function createUserSession(db: D1Database, userId: string, authMethod: 'google' | 'password'): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  const now = new Date();
  await db.prepare('INSERT INTO user_sessions (token_hash,user_id,expires_at,created_at,auth_method) VALUES (?,?,?,?,?)')
    .bind(await digest(token), userId, new Date(now.getTime() + maxAge * 1000).toISOString(), now.toISOString(), authMethod).run();
  return `${cookieName}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

export async function googleLogin(db: D1Database, credential: string, clientId: string): Promise<{ userId: string; cookie: string }> {
  if (!clientId || !credential || credential.length > 12000) throw new Error('Google girişi yapılandırılmamış veya geçersiz.');
  const { payload } = await jwtVerify(credential, keys, { issuer: ['https://accounts.google.com', 'accounts.google.com'], audience: clientId, algorithms: ['RS256'], requiredClaims: ['exp', 'iat'] });
  if (!payload.sub || typeof payload.email !== 'string' || payload.email_verified !== true) throw new Error('Doğrulanmış Google hesabı gerekli.');
  const email = payload.email.toLowerCase();
  let identity = await db.prepare('SELECT user_id AS userId FROM google_identities WHERE google_sub=?')
    .bind(payload.sub).first<{ userId: string }>();
  if (!identity) {
    const existing = await db.prepare('SELECT id FROM users WHERE email=?').bind(email).first<{ id: string }>();
    if (existing) throw new Error('Bu e-posta için önceki bir hesap var. Yöneticiyle iletişime geçin.');
    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const name = typeof payload.name === 'string' ? payload.name : email;
    try {
      // D1 batch is atomic: an identity can never be left without its initial license.
      await db.batch([
        db.prepare("INSERT INTO users (id,full_name,email,company,status,created_at,updated_at) VALUES (?,?,?,'','active',?,?)").bind(userId, name, email, now, now),
        db.prepare("INSERT INTO licenses (id,user_id,license_key,license_type,status,download_limit,downloads_used,starts_at,expires_at,notes,created_at,updated_at) VALUES (?,?,?,'quota','active',5,0,?,NULL,'',?,?)").bind(crypto.randomUUID(), userId, generateLicenseKey(), now, now, now),
        db.prepare('INSERT INTO google_identities (google_sub,user_id,email,created_at) VALUES (?,?,?,?)').bind(payload.sub, userId, email, now),
      ]);
      identity = { userId };
    } catch (error) {
      // A second simultaneous sign-in may have created the same Google identity.
      identity = await db.prepare('SELECT user_id AS userId FROM google_identities WHERE google_sub=?')
        .bind(payload.sub).first<{ userId: string }>();
      if (!identity) throw error;
    }
  }
  return { userId: identity.userId, cookie: await createUserSession(db, identity.userId, 'google') };
}

export async function logout(db: D1Database, request: Request): Promise<string> {
  const token = cookieValue(request);
  if (token) await db.prepare('DELETE FROM user_sessions WHERE token_hash=?').bind(await digest(token)).run();
  return `${cookieName}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`;
}
