export class RegistrationOtpError extends Error {
  readonly status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

type MailConfig = { RESEND_API_KEY?: string; RESEND_FROM_EMAIL?: string; ADMIN_EMAIL?: string };
const encoder = new TextEncoder();
const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
const normalizeEmail = (value: unknown) => typeof value === 'string' ? value.trim().toLowerCase() : '';
const invalidCode = () => new RegistrationOtpError('Doğrulama kodu geçersiz veya süresi dolmuş. Gerekirse yeni kod isteyin.', 400);
function mailKey(config: MailConfig): string {
  if (!config.RESEND_API_KEY || !config.RESEND_FROM_EMAIL) {
    throw new RegistrationOtpError('E-posta doğrulaması henüz yapılandırılmadı.', 503);
  }
  return config.RESEND_API_KEY;
}
function makeCode(): string {
  const values = new Uint32Array(1);
  do { crypto.getRandomValues(values); } while (values[0] >= 4294000000);
  return String(values[0] % 1000000).padStart(6, '0');
}
async function digestCode(key: string, email: string, id: string, code: string): Promise<string> {
  const hmac = await crypto.subtle.importKey('raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', hmac, encoder.encode(JSON.stringify(['rsp-registration-otp-v1', email, id, code]))));
}
async function rateLimit(db: D1Database, key: string, max: number, windowMs: number, now: number) {
  const row = await db.prepare(`INSERT INTO auth_rate_limits(key,window_start,attempts) VALUES(?,?,1)
    ON CONFLICT(key) DO UPDATE SET
    window_start=CASE WHEN window_start<=? THEN excluded.window_start ELSE window_start END,
    attempts=CASE WHEN window_start<=? THEN 1 ELSE attempts+1 END
    RETURNING attempts`).bind(key, now, now - windowMs, now - windowMs).first<{ attempts: number }>();
  if (!row || row.attempts > max) throw new RegistrationOtpError('Çok fazla doğrulama isteği. Daha sonra tekrar deneyin.', 429);
}
async function keyHash(value: string) { return hex(await crypto.subtle.digest('SHA-256', encoder.encode(value))); }

export async function requestRegistrationOtp(
  db: D1Database, input: unknown, config: MailConfig, ip: string, now = Date.now(),
): Promise<{ challengeId: string; expiresIn: number }> {
  const key = mailKey(config);
  const email = normalizeEmail(input);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new RegistrationOtpError('Geçerli e-posta adresi girin.', 400);
  if (email === config.ADMIN_EMAIL?.trim().toLowerCase()) throw new RegistrationOtpError('Bu e-posta adresiyle kayıt oluşturulamıyor.', 409);
  await rateLimit(db, 'otp-ip:' + await keyHash(ip), 5, 15 * 60_000, now);
  await rateLimit(db, 'otp-email:' + await keyHash(email), 3, 15 * 60_000, now);
  if (await db.prepare('SELECT id FROM users WHERE email=?').bind(email).first()) {
    throw new RegistrationOtpError('Bu e-posta adresiyle kayıt oluşturulamıyor.', 409);
  }
  const challengeId = crypto.randomUUID(), code = makeCode();
  const row = await db.prepare(`INSERT INTO registration_otp(email,challenge_id,code_hash,created_at,expires_at,attempts,consumed)
    VALUES(?,?,?,?,?,0,0) ON CONFLICT(email) DO UPDATE SET
    challenge_id=excluded.challenge_id,code_hash=excluded.code_hash,created_at=excluded.created_at,
    expires_at=excluded.expires_at,attempts=0,consumed=0
    WHERE registration_otp.created_at<=? RETURNING challenge_id`)
    .bind(email, challengeId, await digestCode(key, email, challengeId, code), now, now + 600_000, now - 60_000).first();
  if (!row) throw new RegistrationOtpError('Yeni kod istemeden önce 60 saniye bekleyin.', 429);
  try {
    // Hard application budget: no more than 50 send attempts per rolling-origin 24-hour window.
    await rateLimit(db, 'otp-global-daily', 50, 86_400_000, now);
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', redirect: 'error',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': 'rsp-registration-' + challengeId },
      body: JSON.stringify({
        from: config.RESEND_FROM_EMAIL, to: [email],
        subject: 'Rhinestone Studio e-posta doğrulama kodu',
        text: 'Rhinestone Studio doğrulama kodunuz: ' + code + '\nKod 10 dakika geçerlidir. Bu işlemi siz başlatmadıysanız e-postayı yok sayabilirsiniz.',
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new RegistrationOtpError('Doğrulama e-postası gönderilemedi. Daha sonra tekrar deneyin.', 502);
  } catch (error) {
    await db.prepare('DELETE FROM registration_otp WHERE email=? AND challenge_id=?').bind(email, challengeId).run();
    if (error instanceof RegistrationOtpError) throw error;
    throw new RegistrationOtpError('Doğrulama e-postası gönderilemedi. Daha sonra tekrar deneyin.', 502);
  }
  return { challengeId, expiresIn: 600 };
}

export async function consumeRegistrationOtp(
  db: D1Database, emailInput: string, challengeId: unknown, code: unknown,
  config: MailConfig, now = Date.now(),
): Promise<void> {
  const key = mailKey(config), email = normalizeEmail(emailInput);
  if (typeof challengeId !== 'string' || !/^[a-f0-9-]{36}$/i.test(challengeId) || typeof code !== 'string' || !/^\d{6}$/.test(code)) throw invalidCode();
  const candidate = await digestCode(key, email, challengeId, code);
  // One atomic statement: each attempt counts; a correct code consumes the challenge exactly once.
  const row = await db.prepare(`UPDATE registration_otp SET attempts=attempts+1,
    consumed=CASE WHEN code_hash=? THEN 1 ELSE consumed END
    WHERE email=? AND challenge_id=? AND expires_at>? AND attempts<5 AND consumed=0
    RETURNING consumed`).bind(candidate, email, challengeId, now).first<{ consumed: number }>();
  if (row?.consumed !== 1) throw invalidCode();
}

