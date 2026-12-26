const cookieName = '__Host-rsp_admin';
const maxAge = 8 * 60 * 60;
async function digest(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}
function tokenFrom(request: Request): string | null {
  const item = (request.headers.get('Cookie') || '').split(';').map(x => x.trim()).find(x => x.startsWith(`${cookieName}=`));
  const token = item?.slice(cookieName.length + 1) ?? '';
  return /^[a-f0-9]{64}$/.test(token) ? token : null;
}
export async function createAdminSession(db: D1Database, email: string): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  const now = new Date();
  await db.prepare('INSERT INTO admin_sessions (token_hash,admin_email,expires_at,created_at) VALUES (?,?,?,?)')
    .bind(await digest(token), email.toLowerCase(), new Date(now.getTime() + maxAge * 1000).toISOString(), now.toISOString()).run();
  return `${cookieName}=${token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`;
}
export async function hasAdminSession(db: D1Database, request: Request, email: string | undefined): Promise<boolean> {
  const token = tokenFrom(request);
  if (!token || !email) return false;
  const session = await db.prepare('SELECT admin_email AS email FROM admin_sessions WHERE token_hash=? AND expires_at>? LIMIT 1')
    .bind(await digest(token), new Date().toISOString()).first<{ email: string }>();
  return Boolean(session && session.email === email.toLowerCase());
}
export async function removeAdminSession(db: D1Database, request: Request): Promise<string> {
  const token = tokenFrom(request);
  if (token) await db.prepare('DELETE FROM admin_sessions WHERE token_hash=?').bind(await digest(token)).run();
  return `${cookieName}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0`;
}
