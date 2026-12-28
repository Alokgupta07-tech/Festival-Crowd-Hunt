-- Read-only leaderboard. Use the same game-only authorization as festival_game_api.
create function public.festival_hunt_board(season_id integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
 secret text := current_setting('request.headers',true)::jsonb->>'x-festival-key';
begin
 if secret is null or not exists(select from festival_game.credentials where digest=sha256(convert_to(secret,'UTF8'))) then
  raise insufficient_privilege using message='Game server authentication required';
 end if;
 return (select coalesce(jsonb_agg(r),'[]'::jsonb) from (
  select data->>'username' as username,(data#>>'{season,huntPoints}')::int as rating,
  (data#>>'{season,huntWins}')::int as wins,(data#>>'{season,total,hunt}')::int as games
  from festival_game.profiles where (data#>>'{season,id}')::int=season_id and (data#>>'{season,total,hunt}')::int>=5
  order by rating desc,wins desc,username limit 20
 ) r);
end $$;
revoke all on function public.festival_hunt_board(integer) from public,anon,authenticated;
grant execute on function public.festival_hunt_board(integer) to anon;
