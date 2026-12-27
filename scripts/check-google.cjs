const { chromium } = require('@playwright/test');
const { SignJWT } = require('jose');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { mkdtempSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const origin = 'http://127.0.0.1:5196';
const auth = 'https://fixture.supabase.co';
const user = {
  id: crypto.randomUUID(),
  role: 'authenticated',
  user_metadata: { full_name: 'TestUser' },
  app_metadata: { provider: 'google' },
  aud: 'authenticated',
};
(async () => {
  const jwt = await new SignJWT(user)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setSubject(user.id)
    .setIssuer(auth + '/auth/v1')
    .setAudience('authenticated')
    .setExpirationTime('1h')
    .sign(new TextEncoder().encode('local-test-secret-only'));
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_BIN,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  try {
    const server = spawn(process.execPath, ['dist-server/standalone.mjs'], {
      env: {
        HOST: '127.0.0.1',
        PORT: '5196',
        MP_DATA_FILE: join(mkdtempSync(join(tmpdir(), 'festival-auth-')), 'profiles.json'),
        SUPABASE_URL: auth,
        SUPABASE_ANON_KEY: 'local-test',
        SUPABASE_JWT_SECRET: 'local-test-secret-only',
        MP_ALLOW_GUESTS: '0',
      },
    });
    try {
      await Promise.race([
        once(server.stdout, 'data'),
        once(server, 'exit').then(() => {
          throw Error('Test server stopped');
        }),
      ]);
      if (server.exitCode !== null) throw Error('Could not start the test server');
      const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
      let challenge = '',
        exchanged = false,
        out = false;
      page.setDefaultTimeout(45000);
      page.on('pageerror', (e) => console.log(e.message));
      await page.route(auth + '/**', async (route) => {
        const url = new URL(route.request().url()),
          params = url.searchParams;
        if (url.pathname.endsWith('/authorize')) {
          assert.equal(params.get('provider'), 'google');
          assert.equal(params.get('redirect_to'), origin + '/');
          challenge = params.get('code_challenge');
          return route.fulfill({ status: 302, headers: { location: origin + '/?code=test' } });
        }
        if (url.pathname.endsWith('/token')) {
          const data = route.request().postDataJSON();
          assert.equal(data.auth_code, 'test');
          assert.equal(createHash('sha256').update(data.code_verifier).digest('base64url'), challenge);
          exchanged = true;
          return route.fulfill({
            json: { access_token: jwt, refresh_token: 'test', user, expires_in: 3600, token_type: 'bearer' },
          });
        }
        if (url.pathname.endsWith('/logout')) out = true;
        return route.fulfill({ json: user });
      });
      await page.goto(origin);
      await page.locator('#google').click();
      await page.locator('#training').waitFor();
      assert(exchanged);
      console.log('PKCE exchange and account profile passed');
      await page.reload();
      await page.locator('#logout').waitFor();
      await page.locator('#logout').dispatchEvent('click');
      await page.waitForURL('**/royale.html');
      assert(out);
      console.log('Session restoration and logout passed');
    } finally {
      server.kill();
    }
  } finally {
    await browser.close();
  }
})();
