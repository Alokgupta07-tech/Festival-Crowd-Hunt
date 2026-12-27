-- Default function EXECUTE for PUBLIC would otherwise survive individual role revokes.
begin;
drop policy if exists profiles_update_own on public.profiles;
revoke update on public.profiles from public, anon, authenticated;
revoke all on function public.purchase_cosmetic(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.claim_goal(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.apply_match_reward(uuid, integer, integer, boolean, boolean, boolean) from public, anon, authenticated;
revoke all on function public.record_match(uuid, text, uuid, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.purchase_cosmetic(uuid, text, integer) to service_role;
grant execute on function public.claim_goal(uuid, text, integer) to service_role;
grant execute on function public.apply_match_reward(uuid, integer, integer, boolean, boolean, boolean) to service_role;
grant execute on function public.record_match(uuid, text, uuid, jsonb, timestamptz) to service_role;

create or replace function public.finish_duel(p_match uuid,p_seed text,p_winner uuid,p_players jsonb,p_at timestamptz)
returns void language plpgsql security invoker set search_path = public as $$
declare
  pid uuid;
  won boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_match::text,0));
  if exists(select 1 from public.matches where id=p_match) then return; end if;
  for pid in select (value->>'id')::uuid from jsonb_array_elements(p_players) order by 1 loop
    won := coalesce(pid=p_winner,false);
    perform public.apply_match_reward(pid,case when won then 50 else 15 end,0,won,
      p_winner is not null and not won,true);
  end loop;
  perform public.record_match(p_match,p_seed,p_winner,p_players,p_at);
end;
$$;
revoke all on function public.finish_duel(uuid,text,uuid,jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.finish_duel(uuid,text,uuid,jsonb,timestamptz) to service_role;
commit;
