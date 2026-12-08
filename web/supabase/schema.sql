-- pocketlog accounts.
-- Run this in the Supabase SQL editor. It is safe to run again.
-- It creates the tables for a person's log, sticker positions, custom
-- stickers, avatar, and friends.
-- Row level security is on for every table. A signed-in person can write
-- only their own rows. They can read their own rows, and a friend's log
-- when the amount is not private. The anon key cannot read another person's rows.
-- Do not put the service-role key or a Google client secret in the app.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  display_name text not null,
  look jsonb not null default '{}'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint profiles_username_len check (char_length(username) between 2 and 24),
  constraint profiles_username_shape check (username ~ '^[A-Za-z0-9_]+$')
);

create unique index if not exists profiles_username_lower
  on public.profiles (lower(username));

create table if not exists public.logs (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  payload jsonb not null,
  photo text,
  updated_at timestamptz not null default now()
);

create index if not exists logs_user on public.logs (user_id);

create table if not exists public.reactions (
  user_id uuid not null references auth.users (id) on delete cascade,
  post_id text not null,
  sticker text not null,
  x double precision,
  y double precision,
  tilt double precision,
  at timestamptz not null default now(),
  primary key (user_id, post_id, sticker)
);

create table if not exists public.custom_stickers (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  image text not null,
  updated_at timestamptz not null default now()
);

create index if not exists custom_stickers_user on public.custom_stickers (user_id);

alter table public.profiles enable row level security;
alter table public.logs enable row level security;
alter table public.reactions enable row level security;
alter table public.custom_stickers enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.logs to authenticated;
grant select, insert, update, delete on public.reactions to authenticated;
grant select, insert, update, delete on public.custom_stickers to authenticated;

drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy profiles_delete_own on public.profiles
  for delete to authenticated using (id = (select auth.uid()));

drop policy if exists logs_select_own on public.logs;
drop policy if exists logs_insert_own on public.logs;
drop policy if exists logs_update_own on public.logs;
drop policy if exists logs_delete_own on public.logs;
create policy logs_select_own on public.logs
  for select to authenticated using (user_id = (select auth.uid()));
create policy logs_insert_own on public.logs
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy logs_update_own on public.logs
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy logs_delete_own on public.logs
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists reactions_select_own on public.reactions;
drop policy if exists reactions_insert_own on public.reactions;
drop policy if exists reactions_update_own on public.reactions;
drop policy if exists reactions_delete_own on public.reactions;
create policy reactions_select_own on public.reactions
  for select to authenticated using (user_id = (select auth.uid()));
create policy reactions_insert_own on public.reactions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy reactions_update_own on public.reactions
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy reactions_delete_own on public.reactions
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists stickers_select_own on public.custom_stickers;
drop policy if exists stickers_insert_own on public.custom_stickers;
drop policy if exists stickers_update_own on public.custom_stickers;
drop policy if exists stickers_delete_own on public.custom_stickers;
create policy stickers_select_own on public.custom_stickers
  for select to authenticated using (user_id = (select auth.uid()));
create policy stickers_insert_own on public.custom_stickers
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy stickers_update_own on public.custom_stickers
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy stickers_delete_own on public.custom_stickers
  for delete to authenticated using (user_id = (select auth.uid()));

-- Login by username. Returns that account's email and nothing else.
-- security definer so the log-in screen can resolve a username before a session exists.
create or replace function public.email_for_username(lookup text)
returns text
language sql
security definer
set search_path = ''
as $$
  select u.email::text
  from auth.users as u
  join public.profiles as p on p.id = u.id
  where lower(p.username) = lower(lookup)
  limit 1;
$$;

create or replace function public.username_available(lookup text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.profiles as p
    where lower(p.username) = lower(lookup)
  );
$$;

revoke all on function public.email_for_username(text) from public;
revoke all on function public.username_available(text) from public;
grant execute on function public.email_for_username(text) to anon, authenticated;
grant execute on function public.username_available(text) to anon, authenticated;

-- Create the profile when Auth creates the user, so the username is unique
-- even when email confirmation is still pending.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text;
  candidate text;
  n int := 0;
begin
  base := coalesce(
    nullif(regexp_replace(coalesce(new.raw_user_meta_data->>'username', ''), '[^A-Za-z0-9_]', '', 'g'), ''),
    nullif(regexp_replace(split_part(coalesce(new.email, ''), '@', 1), '[^A-Za-z0-9_]', '', 'g'), ''),
    'friend'
  );
  base := left(base, 20);
  if char_length(base) < 2 then
    base := 'friend';
  end if;
  candidate := base;
  while exists (select 1 from public.profiles where lower(username) = lower(candidate)) loop
    n := n + 1;
    candidate := left(base, 16) || n::text;
    if n > 50 then
      candidate := left(base, 12) || substr(replace(new.id::text, '-', ''), 1, 8);
      exit;
    end if;
  end loop;
  insert into public.profiles (id, username, display_name, look)
  values (
    new.id,
    candidate,
    coalesce(
      nullif(new.raw_user_meta_data->>'display_name', ''),
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(new.raw_user_meta_data->>'name', ''),
      candidate
    ),
    coalesce(new.raw_user_meta_data->'look', '{}'::jsonb)
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Friends. A person adds someone by username and can then read that
-- person's posts whose amount is not private. Sample friends are not stored here.
-- A typed name with no account is still shown. The app keeps that list in
-- profiles.settings (people) and does not need another table.
create table if not exists public.friendships (
  user_id uuid not null references auth.users (id) on delete cascade,
  friend_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  constraint friendships_not_self check (user_id <> friend_id)
);

alter table public.friendships enable row level security;

revoke all on public.friendships from public, anon;
grant select, insert, delete on public.friendships to authenticated;

drop policy if exists friendships_select_own on public.friendships;
drop policy if exists friendships_insert_own on public.friendships;
drop policy if exists friendships_delete_own on public.friendships;
create policy friendships_select_own on public.friendships
  for select to authenticated using (user_id = (select auth.uid()));
create policy friendships_insert_own on public.friendships
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy friendships_delete_own on public.friendships
  for delete to authenticated using (user_id = (select auth.uid()));

-- Own logs, plus a friend's log when the amount is not private.
drop policy if exists logs_select_own on public.logs;
drop policy if exists logs_select_visible on public.logs;
create policy logs_select_visible on public.logs
  for select to authenticated using (
    user_id = (select auth.uid())
    or (
      coalesce(payload->>'private', 'false') not in ('true', 't')
      and exists (
        select 1 from public.friendships as f
        where f.user_id = (select auth.uid())
          and f.friend_id = logs.user_id
      )
    )
  );

create or replace function public.add_friend(lookup text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  person public.profiles%rowtype;
begin
  if me is null then
    raise exception 'not signed in';
  end if;
  if lookup is null or lookup !~ '^[A-Za-z0-9_]{2,24}$' then
    raise exception 'bad username';
  end if;
  select * into person from public.profiles
  where lower(username) = lower(lookup)
  limit 1;
  if person.id is null then
    return null;
  end if;
  if person.id = me then
    raise exception 'that is you';
  end if;
  insert into public.friendships (user_id, friend_id)
  values (me, person.id)
  on conflict do nothing;
  return jsonb_build_object(
    'id', person.id,
    'username', person.username,
    'display_name', person.display_name,
    'look', person.look
  );
end;
$$;

create or replace function public.my_friends()
returns table (id uuid, username text, display_name text, look jsonb)
language sql
security definer
set search_path = ''
as $$
  select p.id, p.username, p.display_name, p.look
  from public.friendships as f
  join public.profiles as p on p.id = f.friend_id
  where f.user_id = auth.uid();
$$;

revoke all on function public.add_friend(text) from public, anon, authenticated;
revoke all on function public.my_friends() from public, anon, authenticated;
grant execute on function public.add_friend(text) to authenticated;
grant execute on function public.my_friends() to authenticated;
