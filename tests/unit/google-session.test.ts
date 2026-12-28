import { SignJWT } from 'jose';
import { expect, it } from 'vitest';
import { authConfigFromEnv, verifyToken } from '../../server/mp/auth';
it('binds Supabase account sessions to the configured issuer, audience and role', async () => {
  const secret = 'local-test-secret-only-do-not-deploy';
  const cfg = authConfigFromEnv({
    SUPABASE_URL: 'https://example.supabase.co/',
    SUPABASE_JWT_SECRET: secret,
    MP_ALLOW_GUESTS: '1',
    SUPABASE_SERVICE_ROLE_KEY: 'test',
  });
  expect(cfg.allowGuests).toBe(false);
  const issue = (issuer: string, role = 'authenticated', audience = 'authenticated', expires = '1h') =>
    new SignJWT({ role, app_metadata: { provider: 'google' } })
      .setIssuedAt()
      .setSubject('28180328-20dc-4f87-8bb1-17929c44e17b')
      .setAudience(audience)
      .setIssuer(issuer)
      .setExpirationTime(expires)
      .setProtectedHeader({ alg: 'HS256' })
      .sign(new TextEncoder().encode(secret));
  const url = 'https://example.supabase.co/auth/v1';
  expect((await verifyToken(await issue(url), cfg)).isGuest).toBe(false);
  for (const token of [
    issue('https://other.example'),
    issue(url, 'anon'),
    issue(url, 'authenticated', 'other'),
    issue(url, 'authenticated', 'authenticated', '0s'),
  ])
    await expect(verifyToken(await token, cfg)).rejects.toThrow();
});

it('accepts only Google identities from the shared project and keeps guest access separate', async () => {
  const cfg = authConfigFromEnv({
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_JWT_SECRET: 'test-only',
    FESTIVAL_GAME_KEY: 'fixture',
    MP_ALLOW_GUESTS: '1',
  });
  expect(cfg.allowGuests).toBe(true);
  const token = (provider: string) =>
    new SignJWT({ role: 'authenticated', app_metadata: { provider }, user_metadata: { provider: 'google' } })
      .setSubject('28180328-20dc-4f87-8bb1-17929c44e17b')
      .setIssuedAt()
      .setExpirationTime('1h')
      .setIssuer('https://example.supabase.co/auth/v1')
      .setAudience('authenticated')
      .setProtectedHeader({ alg: 'HS256' })
      .sign(new TextEncoder().encode('test-only'));
  await expect(verifyToken(await token('email'), cfg)).rejects.toThrow();
  expect((await verifyToken(await token('google'), cfg)).isGuest).toBe(false);
});
