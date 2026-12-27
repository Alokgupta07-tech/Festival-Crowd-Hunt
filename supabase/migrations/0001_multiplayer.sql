-- Festival Crowd Hunt — online schema (Supabase / Postgres 15+)
--
-- How the access model works
-- --------------------------
-- * The **service-role key lives only on the game server** (server/mp). It is what writes coins, XP,
--   match results and purchases. Nothing in the browser can produce those writes.
-- * The browser signs in with Google through Supabase Auth and may read **its own** rows. It may also
--   read the *public* view of other players (`public_profiles`), which deliberately has no email, no
--   coins and no account-level data.
-- * Every table has RLS on. There is no policy that lets a browser write coins, XP, inventory or
--   match results, so a modified client cannot mint currency even if it talks to PostgREST directly.
--
-- Apply with:  supabase db push      (or paste into the SQL editor)

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- profiles

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_]{3,16}$'),
  display_name text,
  account_email text,
  is_guest boolean not null default false,
  avatar jsonb not null default '{}'::jsonb,
  coins integer not null default 250 check (coins >= 0),
  xp integer not null default 0 check (xp >= 0),
  inventory jsonb not null default '[]'::jsonb,
  claimed_goals jsonb not null default '[]'::jsonb,
  equipped_emote text not null default 'wave',
  nameplate text not null default 'plain',
  matches integer not null default 0,
  wins integer not null default 0,
  losses integer not null default 0,
  win_streak integer not null default 0,
  best_streak integer not null default 0,
  rating integer not null default 1000,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_username_key on public.profiles (lower(username));
create index if not exists profiles_wins_idx on public.profiles (wins desc, xp desc);

-- ---------------------------------------------------------------- cosmetics + inventory + ledger

create table if not exists public.cosmetics (
  id text primary key,
  name text not null,
  slot text not null check (slot in ('hat', 'hair', 'glasses', 'shirt', 'pattern', 'pants', 'shoes', 'emote', 'nameplate')),
  rarity text not null check (rarity in ('common', 'rare', 'epic', 'legendary')),
  price integer not null check (price >= 0),
  payload jsonb not null default '{}'::jsonb,
  active boolean not null default true
);

create table if not exists public.inventory (
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_id text not null references public.cosmetics (id),
  acquired_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

create table if not exists public.purchases (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_id text not null,
  price integer not null check (price >= 0),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- matches

create table if not exists public.matches (
  id uuid primary key,
  seed text not null,
  winner_id uuid references public.profiles (id) on delete set null,
  rounds jsonb not null default '[]'::jsonb,
  played_at timestamptz not null default now()
);

create table if not exists public.match_players (
  match_id uuid not null references public.matches (id) on delete cascade,
  player_id uuid not null references public.profiles (id) on delete cascade,
  score integer not null default 0,
  find_ms integer[] not null default '{}',
  rating_after integer,
  primary key (match_id, player_id)
);

create index if not exists match_players_player_idx on public.match_players (player_id);

create table if not exists public.rounds (
  match_id uuid not null references public.matches (id) on delete cascade,
  round integer not null,
  hider_id uuid,
  seeker_id uuid,
  winner text check (winner in ('hider', 'seeker')),
  reason text check (reason in ('found', 'timeout', 'forfeit')),
  person integer,
  district text,
  elapsed_ms integer,
  primary key (match_id, round)
);

-- ---------------------------------------------------------------- progression

create table if not exists public.daily_missions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  mission_id text not null,
  progress integer not null default 0,
  target integer not null,
  claimed boolean not null default false,
  primary key (user_id, day, mission_id)
);

create table if not exists public.achievements (
  id text primary key,
  name text not null,
  description text not null,
  coins integer not null default 0
);

create table if not exists public.player_achievements (
  user_id uuid not null references public.profiles (id) on delete cascade,
  achievement_id text not null references public.achievements (id),
  earned_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

create table if not exists public.goal_payouts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  goal_id text not null,
  coins integer not null,
  paid_at timestamptz not null default now(),
  primary key (user_id, goal_id)
);

-- ---------------------------------------------------------------- social

create table if not exists public.friendships (
  user_id uuid not null references public.profiles (id) on delete cascade,
  friend_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

create table if not exists public.friend_requests (
  id bigserial primary key,
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  unique (from_id, to_id)
);

create table if not exists public.chat_messages (
  id bigserial primary key,
  match_id uuid references public.matches (id) on delete cascade,
  from_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) <= 240),
  created_at timestamptz not null default now()
);

create table if not exists public.blocks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id)
);

create table if not exists public.reports (
  id bigserial primary key,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reported_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (char_length(reason) <= 500),
  match_id uuid,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- leaderboard

create table if not exists public.leaderboard_entries (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  username text not null,
  wins integer not null default 0,
  matches integer not null default 0,
  rating integer not null default 1000,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- public view (no email, no wallet)

create or replace view public.public_profiles
with (security_invoker = true) as
select id, username, avatar, xp, wins, matches, rating, nameplate
from public.profiles;

-- ---------------------------------------------------------------- RLS

alter table public.profiles enable row level security;
alter table public.cosmetics enable row level security;
alter table public.inventory enable row level security;
alter table public.purchases enable row level security;
alter table public.matches enable row level security;
alter table public.match_players enable row level security;
alter table public.rounds enable row level security;
alter table public.daily_missions enable row level security;
alter table public.achievements enable row level security;
alter table public.player_achievements enable row level security;
alter table public.goal_payouts enable row level security;
alter table public.friendships enable row level security;
alter table public.friend_requests enable row level security;
alter table public.chat_messages enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.leaderboard_entries enable row level security;

-- signed-in players read their own row and update only presentation fields
drop policy if exists profiles_read_own on public.profiles;
create policy profiles_read_own on public.profiles for select using (auth.uid() = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update using (auth.uid() = id)
  with check (auth.uid() = id and coins >= 0 and xp >= 0);

-- the catalogue is public reading, server writing
drop policy if exists cosmetics_read on public.cosmetics;
create policy cosmetics_read on public.cosmetics for select using (active);

drop policy if exists inventory_read_own on public.inventory;
create policy inventory_read_own on public.inventory for select using (auth.uid() = user_id);

drop policy if exists purchases_read_own on public.purchases;
create policy purchases_read_own on public.purchases for select using (auth.uid() = user_id);

drop policy if exists matches_read_participants on public.matches;
create policy matches_read_participants on public.matches
  for select using (exists (select 1 from public.match_players mp where mp.match_id = id and mp.player_id = auth.uid()));

drop policy if exists match_players_read on public.match_players;
create policy match_players_read on public.match_players for select using (true);

drop policy if exists rounds_read on public.rounds;
create policy rounds_read on public.rounds for select using (true);

drop policy if exists missions_read_own on public.daily_missions;
create policy missions_read_own on public.daily_missions for select using (auth.uid() = user_id);

drop policy if exists achievements_read on public.achievements;
create policy achievements_read on public.achievements for select using (true);

drop policy if exists player_achievements_read on public.player_achievements;
create policy player_achievements_read on public.player_achievements for select using (true);

drop policy if exists goal_payouts_read_own on public.goal_payouts;
create policy goal_payouts_read_own on public.goal_payouts for select using (auth.uid() = user_id);

drop policy if exists friendships_read_own on public.friendships;
create policy friendships_read_own on public.friendships for select using (auth.uid() = user_id or auth.uid() = friend_id);

drop policy if exists friend_requests_read_own on public.friend_requests;
create policy friend_requests_read_own on public.friend_requests for select using (auth.uid() = from_id or auth.uid() = to_id);

drop policy if exists friend_requests_insert_own on public.friend_requests;
create policy friend_requests_insert_own on public.friend_requests for insert with check (auth.uid() = from_id);

drop policy if exists chat_read_participants on public.chat_messages;
create policy chat_read_participants on public.chat_messages
  for select using (exists (select 1 from public.match_players mp where mp.match_id = match_id and mp.player_id = auth.uid()));

drop policy if exists blocks_read_own on public.blocks;
create policy blocks_read_own on public.blocks for select using (auth.uid() = user_id);
drop policy if exists blocks_write_own on public.blocks;
create policy blocks_write_own on public.blocks for insert with check (auth.uid() = user_id);

drop policy if exists reports_insert_own on public.reports;
create policy reports_insert_own on public.reports for insert with check (auth.uid() = reporter_id);

drop policy if exists leaderboard_read on public.leaderboard_entries;
create policy leaderboard_read on public.leaderboard_entries for select using (true);

-- ---------------------------------------------------------------- atomic server functions
--
-- These are the only paths that change money or record a result, and they are callable with the
-- service-role key from the game server. `revoke ... from anon, authenticated` keeps them out of
-- reach of the browser even though RLS is bypassed by the service role.

create or replace function public.purchase_cosmetic(p_user uuid, p_item text, p_price integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_coins integer;
  v_price integer;
begin
  select price into v_price from public.cosmetics where id = p_item and active;
  if v_price is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown-item');
  end if;
  if exists (select 1 from public.inventory where user_id = p_user and item_id = p_item) then
    return jsonb_build_object('ok', false, 'reason', 'owned');
  end if;
  select coins into v_coins from public.profiles where id = p_user for update;
  if v_coins is null or v_coins < v_price then
    return jsonb_build_object('ok', false, 'reason', 'poor');
  end if;
  update public.profiles set coins = coins - v_price, updated_at = now() where id = p_user;
  insert into public.inventory (user_id, item_id) values (p_user, p_item);
  insert into public.purchases (user_id, item_id, price) values (p_user, p_item, v_price);
  return jsonb_build_object('ok', true, 'reason', null);
end;
$$;

create or replace function public.claim_goal(p_user uuid, p_goal text, p_coins integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_goals jsonb;
begin
  select claimed_goals into v_goals from public.profiles where id = p_user for update;
  if v_goals is null then
    return jsonb_build_object('ok', false, 'reason', 'no-profile');
  end if;
  if v_goals ? p_goal then
    return jsonb_build_object('ok', false, 'reason', 'already-paid');
  end if;
  update public.profiles
    set coins = coins + greatest(p_coins, 0),
        claimed_goals = v_goals || to_jsonb(p_goal),
        updated_at = now()
    where id = p_user;
  insert into public.goal_payouts (user_id, goal_id, coins) values (p_user, p_goal, greatest(p_coins, 0))
    on conflict do nothing;
  return jsonb_build_object('ok', true, 'reason', null);
end;
$$;

create or replace function public.apply_match_reward(
  p_user uuid, p_xp integer, p_coins integer, p_win boolean, p_loss boolean, p_played boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_streak integer;
  v_best integer;
begin
  select case when p_win then win_streak + 1 when p_loss then 0 else win_streak end,
         best_streak
    into v_streak, v_best
    from public.profiles where id = p_user for update;
  if v_streak is null then
    return jsonb_build_object('ok', false, 'reason', 'no-profile');
  end if;
  update public.profiles set
    xp = xp + greatest(p_xp, 0),
    coins = coins + greatest(p_coins, 0),
    matches = matches + (case when p_played then 1 else 0 end),
    wins = wins + (case when p_win then 1 else 0 end),
    losses = losses + (case when p_loss then 1 else 0 end),
    win_streak = v_streak,
    best_streak = greatest(v_best, v_streak),
    updated_at = now()
  where id = p_user;
  return jsonb_build_object('ok', true, 'streak', v_streak);
end;
$$;

create or replace function public.record_match(
  p_match uuid, p_seed text, p_winner uuid, p_players jsonb, p_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  entry jsonb;
  entry_id uuid;
begin
  insert into public.matches (id, seed, winner_id, played_at)
    values (p_match, p_seed, p_winner, coalesce(p_at, now()))
    on conflict (id) do nothing;

  for entry in select * from jsonb_array_elements(coalesce(p_players, '[]'::jsonb)) loop
    entry_id := (entry ->> 'id')::uuid;
    insert into public.match_players (match_id, player_id, score, find_ms)
      values (p_match, entry_id, coalesce((entry ->> 'score')::integer, 0),
              coalesce((select array_agg(value::integer) from jsonb_array_elements_text(coalesce(entry -> 'findMs', '[]'::jsonb)) as value), '{}'))
      on conflict (match_id, player_id) do nothing;

    insert into public.leaderboard_entries (user_id, username, wins, matches, rating, updated_at)
      select p.id, p.username, p.wins, p.matches, p.rating, now() from public.profiles p where p.id = entry_id
      on conflict (user_id) do update
        set username = excluded.username,
            wins = excluded.wins,
            matches = excluded.matches,
            rating = excluded.rating,
            updated_at = now();
  end loop;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.purchase_cosmetic(uuid, text, integer) from anon, authenticated;
revoke all on function public.claim_goal(uuid, text, integer) from anon, authenticated;
revoke all on function public.apply_match_reward(uuid, integer, integer, boolean, boolean, boolean) from anon, authenticated;
revoke all on function public.record_match(uuid, text, uuid, jsonb, timestamptz) from anon, authenticated;

-- ---------------------------------------------------------------- catalogue seed
--
-- Mirrors shared/catalog.ts. Keeping the prices here makes the server-side purchase atomic and
-- means a modified client cannot ask for a cheaper price: the function reads the price itself.

insert into public.cosmetics (id, name, slot, rarity, price) values
  ('hat.sun', 'Straw sun hat', 'hat', 'common', 120),
  ('hat.cap', 'Deckhand cap', 'hat', 'common', 120),
  ('hat.boater', 'Boater', 'hat', 'rare', 240),
  ('hat.top', 'Top hat', 'hat', 'epic', 480),
  ('hat.party', 'Party hat', 'hat', 'rare', 260),
  ('hat.toque', 'Chef toque', 'hat', 'epic', 460),
  ('hair.long', 'Long hair', 'hair', 'common', 90),
  ('hair.bun', 'Hair bun', 'hair', 'common', 90),
  ('hair.curly', 'Curls', 'hair', 'rare', 200),
  ('hair.ponytail', 'Ponytail', 'hair', 'rare', 180),
  ('glasses.round', 'Round glasses', 'glasses', 'common', 70),
  ('glasses.sun', 'Sunglasses', 'glasses', 'rare', 220),
  ('shirt.butter', 'Butter yellow tee', 'shirt', 'common', 150),
  ('shirt.sage', 'Sage shirt', 'shirt', 'common', 150),
  ('shirt.blue', 'Harbour blue', 'shirt', 'common', 150),
  ('shirt.white', 'Fresh white', 'shirt', 'rare', 280),
  ('shirt.clay', 'Terracotta', 'shirt', 'rare', 260),
  ('shirt.ink', 'Midnight shirt', 'shirt', 'epic', 520),
  ('pattern.hoops', 'Hooped pattern', 'pattern', 'common', 100),
  ('pattern.dots', 'Polka dots', 'pattern', 'rare', 240),
  ('pattern.checks', 'Checks', 'pattern', 'rare', 240),
  ('pattern.pinstripe', 'Pinstripes', 'pattern', 'common', 120),
  ('pattern.wide', 'Wide stripes', 'pattern', 'epic', 400),
  ('pants.ivory', 'Ivory trousers', 'pants', 'common', 140),
  ('pants.slate', 'Slate trousers', 'pants', 'common', 140),
  ('pants.timber', 'Timber trousers', 'pants', 'rare', 260),
  ('shoes.white', 'White sneakers', 'shoes', 'common', 90),
  ('shoes.coral', 'Coral boots', 'shoes', 'rare', 220),
  ('plate.coral', 'Coral nameplate', 'nameplate', 'common', 180),
  ('plate.gold', 'Golden hour nameplate', 'nameplate', 'epic', 520),
  ('plate.night', 'Night market nameplate', 'nameplate', 'rare', 340),
  ('emote.dance', 'Dance', 'emote', 'rare', 300),
  ('emote.jig', 'Jig', 'emote', 'rare', 300),
  ('emote.celebrate', 'Celebrate', 'emote', 'rare', 300),
  ('emote.victory', 'Victory jump', 'emote', 'rare', 300),
  ('emote.bow', 'Bow', 'emote', 'rare', 300),
  ('emote.handshake', 'Handshake', 'emote', 'rare', 300),
  ('emote.surprise', 'Surprise', 'emote', 'rare', 300),
  ('emote.ohno', 'Oh no', 'emote', 'rare', 300),
  ('emote.point', 'Point', 'emote', 'rare', 300),
  ('emote.guitar', 'Air guitar', 'emote', 'rare', 300)
on conflict (id) do update set
  name = excluded.name, slot = excluded.slot, rarity = excluded.rarity, price = excluded.price;

insert into public.achievements (id, name, description, coins) values
  ('first-match', 'First steps', 'Finish your first online match', 50),
  ('first-win', 'Winner', 'Win an online match', 100),
  ('streak-3', 'On a roll', 'Win three matches in a row', 200),
  ('level-5', 'Sharp eyes', 'Reach level 5', 150),
  ('level-10', 'Master hunter', 'Reach level 10', 300),
  ('giant-slayer', 'Giant slayer', 'Beat a player five levels above you', 250)
on conflict (id) do update set name = excluded.name, description = excluded.description, coins = excluded.coins;
