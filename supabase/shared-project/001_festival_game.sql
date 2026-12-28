-- Apply only to a shared project, instead of the dedicated database migrations.
-- Fail closed on name collisions. The schema is never added to the exposed schemas.
create schema festival_game;
revoke all on schema festival_game from public, anon, authenticated;
create table festival_game.credentials (
  singleton boolean primary key default true check (singleton),
  digest bytea not null check (octet_length(digest)=32)
);
create table festival_game.profiles (
  id text primary key,
  data jsonb not null,
  revision bigint not null default 1,
  check (data->>'id' is not null and data->>'id'=id),
  check (data->>'username' is not null and data->>'username' ~ '^[A-Za-z0-9_]{3,16}$')
);
create unique index festival_username on festival_game.profiles (lower(data->>'username'));
create table festival_game.matches (
  id uuid primary key, result jsonb not null, recorded_at timestamptz not null default now()
);
create table festival_game.participants (
  match_id uuid references festival_game.matches(id) on delete cascade,
  player_id text references festival_game.profiles(id) on delete cascade,
  primary key (match_id,player_id)
);
create index festival_player_matches on festival_game.participants(player_id);
alter table festival_game.credentials enable row level security;
alter table festival_game.profiles enable row level security;
alter table festival_game.matches enable row level security;
alter table festival_game.participants enable row level security;
revoke all on all tables in schema festival_game from public, anon, authenticated;

-- Render authenticates separately from Supabase Auth. The HTTP key is never stored in cleartext.
create function public.festival_game_api(op text, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  secret text := current_setting('request.headers',true)::jsonb->>'x-festival-key';
  item jsonb;
  mid uuid;
  result jsonb;
begin
  if secret is null or not exists (
    select from festival_game.credentials where digest=sha256(convert_to(secret,'UTF8'))
  ) then
    raise insufficient_privilege using message='Game server authentication required';
  end if;
  case op
    when 'profiles' then
      select coalesce(jsonb_agg(jsonb_build_object('data',data,'revision',revision)),'[]') into result
      from festival_game.profiles where id in (select jsonb_array_elements_text(payload->'ids'));
      return result;
    when 'create' then
      insert into festival_game.profiles(id,data) values(payload->>'id',payload)
      on conflict(id) do nothing;
      return (select data from festival_game.profiles where id=payload->>'id');
    when 'top' then
      select coalesce(jsonb_agg(t),'[]') into result from (
        select data->>'username' as username,(data->>'level')::int as level,
          (data->>'wins')::int as wins,(data->>'matches')::int as matches
        from festival_game.profiles where (data->>'matches')::int>0
        order by wins desc,(data->>'xp')::int desc limit least(50,(payload->>'limit')::int)
      ) t;
      return result;
    when 'count' then
      return to_jsonb((select count(*) from festival_game.participants where player_id=payload->>'id'));
    when 'commit' then
      if payload ? 'match' then
        mid := (payload->'match'->>'id')::uuid;
        insert into festival_game.matches(id,result) values(mid,payload->'match') on conflict do nothing;
        if not found then return '"saved"'; end if;
        insert into festival_game.participants(match_id,player_id)
          select mid,value->>'id' from jsonb_array_elements(payload->'match'->'players') order by 2;
      end if;
      for item in select value from jsonb_array_elements(payload->'updates') order by value->'data'->>'id' loop
        update festival_game.profiles set data=item->'data',revision=revision+1
          where id=item->'data'->>'id' and revision=(item->>'revision')::bigint;
        if not found then raise exception 'stale game profile' using errcode='P0002'; end if;
      end loop;
      return '"saved"';
    else raise exception 'Unknown game operation';
  end case;
exception
  when unique_violation then return '"taken"';
  when no_data_found then return '"retry"';
end;
$$;
revoke all on function public.festival_game_api(text,jsonb) from public,anon,authenticated;
grant execute on function public.festival_game_api(text,jsonb) to anon;
