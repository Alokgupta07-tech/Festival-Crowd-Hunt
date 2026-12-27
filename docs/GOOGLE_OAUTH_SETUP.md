# Account setup

1. Apply both SQL migrations in order in a Supabase project. Verify the permissions in DATABASE_SCHEMA.md.
2. In Google Cloud create a Web OAuth client. Register the callback listed by Supabase, normally https://PROJECT.supabase.co/auth/v1/callback. Enable Google in Auth → Providers and save the Google ID and secret there.
3. In Supabase Auth URL Configuration use the canonical HTTPS Render origin as the site URL. Allow the root and /royale.html as redirect targets. If Classic online is enabled also include /mp.html. For local testing add http://127.0.0.1:5180/royale.html. Keep the allowlist exact.
4. In Render set SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and MP_ALLOW_GUESTS=0 together. Use asymmetric signing with JWKS. Do not put the service key in a client variable. Guests use string IDs incompatible with the account tables.
5. Redeploy. Verify Google with two accounts in separate browser profiles. Sign out and return, check username and wardrobe restoration, finish a match and reload both accounts. Test cancellation, expired sessions and denial of access to another player's profile.

The PKCE callback returns to the page that requested it. The client shares the existing session module. See [Supabase Google provider setup](https://supabase.com/docs/guides/auth/social-login/auth-google).
