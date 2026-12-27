-- New Supabase projects can omit automatic Data API grants.
-- Only the server needs table access. Reward and match writes go through RPCs.
begin;
grant usage on schema public to service_role;
grant select, insert, update on public.profiles to service_role;
grant select on public.matches, public.match_players to service_role;
commit;
