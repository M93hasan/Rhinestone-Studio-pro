import {
  buildBlockedReason,
  consumeLicenseDownload,
  createUserAndLicense,
  findLicenseByKey,
  listAllLicenses,
  registerTrialUser,
  updateLicenseByAdmin,
  updateUserStatusByAdmin,
  verifyAdminToken,
  type AdminCreateUserInput,
  type AdminUpdateLicenseInput,
  type UserStatus,
} from './licenseService';

export type WorkerEnv = Env & {
  ADMIN_API_TOKEN?: string;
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

      if (pathname === '/api/license/register' && request.method === 'POST') {
        const body = await readJson<{ fullName: string; email: string; company?: string }>(request);
        const license = await registerTrialUser(env.DB, body);
        return jsonResponse({ license }, 201);
      }

      if (pathname === '/api/license/verify' && request.method === 'POST') {
        const body = await readJson<{ licenseKey: string }>(request);
        const license = await findLicenseByKey(env.DB, body.licenseKey ?? '');
        if (!license) {
          return jsonResponse({ error: 'Lisans anahtarı bulunamadı.' }, 404);
        }
        return jsonResponse({
          license,
          reason: license.canDownload ? null : buildBlockedReason(license),
        });
      }

      if (pathname === '/api/license/consume-download' && request.method === 'POST') {
        const body = await readJson<{ licenseKey: string }>(request);
        const outcome = await consumeLicenseDownload(env.DB, body.licenseKey ?? '');
        if (!outcome.allowed) {
          return jsonResponse({ error: outcome.reason, license: outcome.license }, 403);
        }
        return jsonResponse({ license: outcome.license });
      }

      if (pathname.startsWith('/api/admin/')) {
        const auth = await verifyAdminToken(request.headers.get('Authorization'), env.ADMIN_API_TOKEN);
        if (!auth.ok) {
          return jsonResponse({ error: auth.error }, auth.status);
        }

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
      const message = error instanceof Error ? error.message : 'Beklenmeyen sunucu hatası.';
      console.error(JSON.stringify({ event: 'api_error', path: pathname, error: message }));
      const status =
        message.includes('bulunamadı') ? 404 : message.includes('Geçersiz') ? 400 : 500;
      return jsonResponse({ error: message }, status);
    }
  },
} satisfies ExportedHandler<WorkerEnv>;
