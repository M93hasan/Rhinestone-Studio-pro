import { beforeAll, describe, expect, it, vi } from 'vitest';
import { exportJWK, generateKeyPair, SignJWT, createLocalJWKSet } from 'jose';

const state = vi.hoisted(() => ({ keyset: null as null | ((...args: never[]) => Promise<unknown>) }));
vi.mock('jose', async importOriginal => {
  const actual = await importOriginal<typeof import('jose')>();
  return { ...actual, createRemoteJWKSet: () => (...args: never[]) => state.keyset!(...args) };
});
import { googleLogin } from './googleAuth';

let privateKey: Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];
const db = { prepare: (sql: string) => ({ bind: () => ({
  first: async () => sql.includes('google_identities') ? { userId: 'existing' } : null,
  run: async () => ({ success: true }),
}) }) } as unknown as D1Database;

beforeAll(async () => {
  const keys = await generateKeyPair('RS256', { extractable: true });
  privateKey = keys.privateKey;
  const jwk = await exportJWK(keys.publicKey);
  jwk.kid = 'test'; jwk.alg = 'RS256';
  state.keyset = createLocalJWKSet({ keys: [jwk] }) as typeof state.keyset;
});
async function issue(audience: string, verified = true) {
  return new SignJWT({ email: 'owner@example.com', email_verified: verified, name: 'Owner' })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' }).setIssuer('https://accounts.google.com')
    .setAudience(audience).setSubject('google-subject').setIssuedAt().setExpirationTime('5m').sign(privateKey);
}
describe('Google kimlik doğrulaması', () => {
  it('doğrulanmış kimlikle güvenli oturum açar', async () => {
    const result = await googleLogin(db, await issue('our-client'), 'our-client');
    expect(result.userId).toBe('existing');
    expect(result.cookie).toContain('HttpOnly');
    expect(result.cookie).toContain('Secure');
    expect(result.cookie).toContain('SameSite=Lax');
  });
  it('başka uygulama için üretilen kimliği reddeder', async () => {
    await expect(googleLogin(db, await issue('other-client'), 'our-client')).rejects.toThrow();
  });
  it('doğrulanmamış e-postayı reddeder', async () => {
    await expect(googleLogin(db, await issue('our-client', false), 'our-client')).rejects.toThrow();
  });
});

it.each(['iat','exp'])('rejects a signed Google credential missing %s', async missing => {
  const jwt = new SignJWT({email:'owner@example.com',email_verified:true})
    .setProtectedHeader({alg:'RS256',kid:'test'}).setIssuer('https://accounts.google.com')
    .setAudience('our-client').setSubject('google-subject');
  if (missing==='iat') jwt.setExpirationTime('5m');
  else jwt.setIssuedAt();
  await expect(googleLogin(db,await jwt.sign(privateKey),'our-client')).rejects.toThrow(missing);
});
