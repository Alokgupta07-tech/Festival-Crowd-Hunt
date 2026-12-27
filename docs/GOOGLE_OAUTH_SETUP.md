# Account setup

1. Apply the three SQL migrations (0001 through 0003) in order in a Supabase project. Verify the permissions in DATABASE_SCHEMA.md.
2. In Google Cloud create a Web OAuth client. Register the callback listed by Supabase, normally https://PROJECT.supabase.co/auth/v1/callback. Enable Google in Auth → Providers and save the Google ID and secret there.
3. In Supabase Auth URL Configuration use the canonical HTTPS Render origin as the site URL. Allow the root and /royale.html as redirect targets. If Classic online is enabled also include /mp.html. For local testing add http://127.0.0.1:5180/royale.html. Keep the allowlist exact.
4. In Render set SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and MP_ALLOW_GUESTS=0 together. Use asymmetric signing with JWKS. Do not put the service key in a client variable. Guests use string IDs incompatible with the account tables.
5. Redeploy. Verify Google with two accounts in separate browser profiles. Sign out and return, check username and wardrobe restoration, finish a match and reload both accounts. Test cancellation, expired sessions and denial of access to another player's profile.

The PKCE callback returns to the page that requested it. The client shares the existing session module. See [Supabase Google provider setup](https://supabase.com/docs/guides/auth/social-login/auth-google).

## Live service

- [Service environment](https://dashboard.render.com/web/srv-dcoe33cipgvc73f6enq0/env)
- [Supabase projects](https://supabase.com/dashboard/projects)
- [Google OAuth clients](https://console.cloud.google.com/auth/clients)

Set the site URL to https://festival-crowd-hunt.onrender.com and register these Supabase redirect URLs.

```text
https://festival-crowd-hunt.onrender.com/
https://festival-crowd-hunt.onrender.com/royale.html
https://festival-crowd-hunt.onrender.com/mp.html
```

The Google client secret belongs in the Supabase provider settings. The database service-role key belongs in the Render environment. Keep both out of the repository. The game server checks the token issuer, time claims, audience and authenticated role. The guest issuer is disabled when database credentials are present.
