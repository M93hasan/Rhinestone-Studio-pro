import { getSession, googleLogin, logout } from './googleAuth';
import { prepareCutExport, prepareCutDxfExport } from './cutExport';
import { requestRegistrationOtp, consumeRegistrationOtp, RegistrationOtpError } from './registrationOtp';
import { passwordLogin, passwordRegister, limitAdminLogin } from './passwordAuth';
import { createAdminSession, hasAdminSession, removeAdminSession } from './adminSession';
import {
  findLicenseByUserId,
  consumeLicenseDownload,
  createUserAndLicense,
  listAllLicenses,
  updateLicenseByAdmin,
  updateUserStatusByAdmin,
  verifyAdminCredentials,
  type AdminCreateUserInput,
  type AdminUpdateLicenseInput,
  type UserStatus,
} from './licenseService';

export type WorkerEnv = Env & {
  GOOGLE_CLIENT_ID?: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new Error('Geçersiz JSON gövdesi.');
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (!pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    try {
      console.log(JSON.stringify({ event: 'api_request', method: request.method, path: pathname }));

      if (pathname === '/api/health' && request.method === 'GET') {
        return jsonResponse({ ok: true, service: 'rhinestone-studio-pro' });
      }

      if (pathname === '/api/auth/config' && request.method === 'GET') {
        return jsonResponse({ clientId: env.GOOGLE_CLIENT_ID ?? null });
      }
      if (request.method !== 'GET' && request.headers.get('Origin') !== url.origin) {
        return jsonResponse({ error: 'İstek kaynağı doğrulanamadı.' }, 403);
      }
      if (pathname === '/api/auth/google' && request.method === 'POST') {
        if (!env.GOOGLE_CLIENT_ID) return jsonResponse({ error: 'Google girişi henüz yapılandırılmadı.' }, 503);
        const body = await readJson<{ credential: string }>(request);
        const session = await googleLogin(env.DB, body.credential, env.GOOGLE_CLIENT_ID);
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Set-Cookie': session.cookie } });
      }
      if (pathname === '/api/auth/password/otp' && request.method === 'POST') {
        if (Number(request.headers.get('Content-Length') || 0) > 4096) return jsonResponse({ error: 'İstek çok büyük.' }, 413);
        const body = await readJson<{ email: unknown }>(request);
        return jsonResponse(await requestRegistrationOtp(env.DB, body.email, env, request.headers.get('CF-Connecting-IP') || 'unknown'));
      }
      if ((pathname === '/api/auth/password/register' || pathname === '/api/auth/password/login') && request.method === 'POST') {
        if (Number(request.headers.get('Content-Length') || 0) > 16384) return jsonResponse({ error: 'İstek çok büyük.' }, 413);
        const body = await readJson<{ email: unknown; password: unknown; fullName?: unknown; challengeId?: unknown; code?: unknown }>(request);
        const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
        const cookie = pathname.endsWith('/register')
          ? await passwordRegister(env.DB, body, env.ADMIN_EMAIL, ip, email => consumeRegistrationOtp(env.DB, email, body.challengeId, body.code, env))
          : await passwordLogin(env.DB, body, ip);
        return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Set-Cookie': cookie } });
      }
      if (pathname === '/api/auth/logout' && request.method === 'POST') {
        const cookie = await logout(env.DB, request);
        return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json', 'Set-Cookie': cookie } });
      }
      if (pathname === '/api/auth/me' && request.method === 'GET') {
        const session = await getSession(env.DB, request);
        if (!session) return jsonResponse({ error: 'Giriş gerekli.' }, 401);
        const license = await findLicenseByUserId(env.DB, session.userId);
        return jsonResponse({ license, isAdmin: false });
      }
      if (pathname === '/api/export/svg' && request.method === 'POST') {
        const session = await getSession(env.DB, request);
        if (!session) return jsonResponse({ error: 'Giriş yapın.' }, 401);
        const body = await readJson<{ stones: Array<{ x: number; y: number; stoneDiameter: number; holeDiameter: number }>; gap: number }>(request);
        const svg = prepareCutExport(body.stones, body.gap);
        const license = await findLicenseByUserId(env.DB, session.userId);
        if (!license) return jsonResponse({ error: 'Lisans bulunamadı.' }, 404);
        const outcome = await consumeLicenseDownload(env.DB, license.licenseKey);
        if (!outcome.allowed) return jsonResponse({ error: outcome.reason, license: outcome.license }, 403);
        return jsonResponse({ svg, license: outcome.license });
      }
      if (pathname === '/api/export/dxf' && request.method === 'POST') {
        const session = await getSession(env.DB, request);
        if (!session) return jsonResponse({ error: 'Giriş yapın.' }, 401);
        const body = await readJson<{ stones: Array<{ x: number; y: number; stoneDiameter: number; holeDiameter: number }>; gap: number; heightMm?: number; reference?: unknown }>(request);
        const dxf = prepareCutDxfExport(body.stones, body.gap, body.heightMm, body.reference);
        const license = await findLicenseByUserId(env.DB, session.userId);
        if (!license) return jsonResponse({ error: 'Lisans bulunamadı.' }, 404);
        const outcome = await consumeLicenseDownload(env.DB, license.licenseKey);
        if (!outcome.allowed) return jsonResponse({ error: outcome.reason, license: outcome.license }, 403);
        return jsonResponse({ dxf, license: outcome.license });
      }
      // Geometry-free quota authorization for local file generation.
      if (pathname === '/api/export/authorize' && request.method === 'POST') {
        const session = await getSession(env.DB, request);
        if (!session) return jsonResponse({ error: 'Giriş yapın.' }, 401);
        if (request.body !== null) return jsonResponse({ error: 'Geçersiz istek gövdesi.' }, 400);
        const license = await findLicenseByUserId(env.DB, session.userId);
        if (!license) return jsonResponse({ error: 'Lisans bulunamadı.' }, 404);
        const outcome = await consumeLicenseDownload(env.DB, license.licenseKey);
        if (!outcome.allowed) return jsonResponse({ error: outcome.reason, license: outcome.license }, 403);
        return jsonResponse({ license: outcome.license });
      }
      // Eski lisans anahtarlı genel uç noktalar Google oturumuna geçişte kapalı tutulur.
      if (pathname.startsWith('/api/license/')) return jsonResponse({ error: 'Google ile giriş yapın.' }, 410);

      if (pathname === '/api/admin/login' && request.method === 'POST') {
        if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12) return jsonResponse({ error: 'Yönetici hesabı ve en az 12 karakterli şifresi yapılandırılmalı.' }, 503);
        await limitAdminLogin(env.DB, request.headers.get('CF-Connecting-IP') || 'unknown');
        const body = await readJson<{ account?: string; password?: string }>(request);
        const login = await verifyAdminCredentials(body.account, body.password, env.ADMIN_PASSWORD, env.ADMIN_EMAIL);
        if (!login.ok) return jsonResponse({ error: login.error }, login.status);
        const cookie = await createAdminSession(env.DB, env.ADMIN_EMAIL);
        return new Response(JSON.stringify({ ok: true, account: login.account }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Set-Cookie': cookie } });
      }
      if (pathname === '/api/admin/logout' && request.method === 'POST') {
        const cookie = await removeAdminSession(env.DB, request);
        return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Set-Cookie': cookie } });
      }
      if (pathname.startsWith('/api/admin/')) {
        if (!await hasAdminSession(env.DB, request, env.ADMIN_EMAIL)) return jsonResponse({ error: 'Yönetici e-posta ve şifresiyle giriş gerekli.' }, 403);
        if (pathname === '/api/admin/me' && request.method === 'GET') return jsonResponse({ ok: true, account: env.ADMIN_EMAIL });

        if (pathname === '/api/admin/overview' && request.method === 'GET') {
          const licenses = await listAllLicenses(env.DB);
          return jsonResponse({ licenses });
        }

        if (pathname === '/api/admin/users' && request.method === 'POST') {
          const body = await readJson<AdminCreateUserInput>(request);
          const license = await createUserAndLicense(env.DB, body);
          return jsonResponse({ license }, 201);
        }

        const licenseMatch = pathname.match(/^\/api\/admin\/licenses\/([^/]+)$/);
        if (licenseMatch && request.method === 'PATCH') {
          const licenseId = decodeURIComponent(licenseMatch[1]);
          const body = await readJson<AdminUpdateLicenseInput>(request);
          const license = await updateLicenseByAdmin(env.DB, licenseId, body);
          return jsonResponse({ license });
        }

        const userMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
        if (userMatch && request.method === 'PATCH') {
          const userId = decodeURIComponent(userMatch[1]);
          const body = await readJson<{ status: UserStatus }>(request);
          if (body.status !== 'active' && body.status !== 'suspended') {
            return jsonResponse({ error: 'Geçersiz kullanıcı durumu.' }, 400);
          }
          await updateUserStatusByAdmin(env.DB, userId, body.status);
          return jsonResponse({ ok: true });
        }
      }

      return jsonResponse({ error: 'Uç nokta bulunamadı.' }, 404);
    } catch (error) {
      if (error instanceof RegistrationOtpError) return jsonResponse({ error: error.message }, error.status);
      const message = error instanceof Error ? error.message : 'Beklenmeyen sunucu hatası.';
      console.error(JSON.stringify({ event: 'api_error', path: pathname, error: message }));
      const status = message.includes('Çok fazla deneme') ? 429 : message.includes('E-posta veya şifre hatalı') ? 401 : message.includes('kayıt oluşturulamıyor') ? 409 : message.includes('bulunamadı') ? 404 : message.includes('Geçersiz') || message.includes('Geçerli e-posta') || message.includes('aralığı ihlali') ? 400 : 500;
      return jsonResponse({ error: message }, status);
    }
  },
} satisfies ExportedHandler<WorkerEnv>;




