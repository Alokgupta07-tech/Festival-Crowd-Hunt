# Google accounts for the game

## Shared Supabase project

The live game uses a private `festival_game` schema. Never run the standalone migrations in `supabase/migrations` against this shared project. Leave the existing Site URL, other redirect entries and unrelated tables intact.

### Enable Google

1. In [Google Cloud](https://console.cloud.google.com/auth/clients), create a Web application OAuth client. Add the game origin `https://festival-crowd-hunt.onrender.com` to authorized JavaScript origins. Use the callback URL displayed by the Supabase Google provider as the authorized redirect URI. It normally ends with `/auth/v1/callback`.
2. In Supabase Authentication → URL Configuration append the following exact redirect URLs.

```text
https://festival-crowd-hunt.onrender.com/
https://festival-crowd-hunt.onrender.com/royale.html
https://festival-crowd-hunt.onrender.com/mp.html
```

3. In Authentication → Providers → Google, save the Google client ID and secret and enable Google. This setting and the Auth user directory are shared across the Supabase project. Keep the Google secret in Supabase only.
4. Wait up to one minute and refresh the game. The server checks provider availability on configuration requests. Sign in from the game, customize your guest, play, reload and sign out. Check that another app's session stays signed in. Test the Classic hub and cancellation separately.

The browser uses PKCE and local logout. The server verifies the project's signing keys, issuer, audience, expiry, authenticated role and Google provider metadata. Guest sessions expire separately. Guest progress does not automatically transfer to a Google profile.

### Install storage on a new shared project

The live project has already been initialized. For a new installation, first check that the schema and RPC names are unused. Apply [the shared migration](../supabase/shared-project/001_festival_game.sql) once. Keep the private schema outside the Data API exposed schemas. Generate a random 32-byte credential encoded as 64 hex characters in a secret manager. Compute the SHA-256 digest of that exact text locally. Store only the digest in the credentials table.

```sql
insert into festival_game.credentials(digest)
values (decode('<hex digest>', 'hex'))
on conflict (singleton) do update set digest=excluded.digest;
```

Set these environment variables on the game server and redeploy.

- `SUPABASE_URL` holds the HTTPS project URL.
- `SUPABASE_ANON_KEY` holds the publishable key.
- `FESTIVAL_GAME_KEY` holds the original random credential. It must stay server-side.
- `MP_ALLOW_GUESTS=1` keeps temporary guests enabled.
- `MP_SECRET` signs guest sessions independently.

The server calls only `public.festival_game_api`. The RPC verifies the game key and accepts a fixed set of game operations. Never grant the game server a shared project service-role key. Sign-in users, database capacity and API quotas are shared. The game saves profiles and match records separately and does not copy Google names or email addresses. Plan retention of expired guest records and account deletion in the game schema independently.

## Standalone database alternative

On a dedicated, empty Supabase project only, use the three migrations under `supabase/migrations` in sequence, set the dedicated service-role key on the server, omit `FESTIVAL_GAME_KEY`, and set `MP_ALLOW_GUESTS=0`. The standalone tables require UUIDs. Follow the same Google configuration steps above.
