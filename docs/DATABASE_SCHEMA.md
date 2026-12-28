# Persistence

The live game uses the [isolated schema](../supabase/shared-project/001_festival_game.sql). See [shared project setup](GOOGLE_OAUTH_SETUP.md) for game-only access.

## Dedicated projects only

Apply supabase/migrations/0001_multiplayer.sql, 0002_duels.sql and 0003_game_server.sql before enabling accounts. Do not expose a project with only 0001. The follow-up migration removes a broad self-update policy and default PUBLIC execution of reward procedures. Service-role credentials belong only on the server.

profiles.id references auth.users. lower(username) is unique. avatar stores the validated wardrobe. A completed duel creates one matches row with a duel-prefixed seed and two match_players rows. Scores count covered ticks at 20 Hz. The same transaction updates player statistics and leaderboard_entries. finish_duel takes an advisory lock per UUID and ignores repeats. Guest development uses a local JSON file with a rolling 500-match history.

Verify has_function_privilege for anon and authenticated on the five RPCs and has_table_privilege for UPDATE on profiles are false. Test RLS as each account. Review Classic public match metadata before production. Enable backups and test restoration in an isolated project before going live.
