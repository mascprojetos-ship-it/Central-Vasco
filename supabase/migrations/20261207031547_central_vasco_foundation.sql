-- Central Vasco profiles are isolated from the legacy public.profiles table.
create schema central_vasco_private;
revoke all on schema central_vasco_private from public;
grant usage on schema central_vasco_private to authenticated;

create table public.central_vasco_profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  avatar_url text,
  role text not null default 'user' check (role in ('user', 'admin')),
  prediction_points integer not null default 0 check (prediction_points >= 0)
);
alter table public.central_vasco_profiles enable row level security;
revoke all on public.central_vasco_profiles from public, anon, authenticated;
grant select on public.central_vasco_profiles to authenticated;
grant update (display_name, avatar_url) on public.central_vasco_profiles to authenticated;

create function central_vasco_private.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.central_vasco_profiles where id = (select auth.uid()) and role = 'admin'
  );
$$;
revoke all on function central_vasco_private.is_admin() from public;
grant execute on function central_vasco_private.is_admin() to authenticated;

create function central_vasco_private.create_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.central_vasco_profiles (id) values (new.id);
  return new;
end;
$$;
revoke all on function central_vasco_private.create_profile() from public;

create trigger central_vasco_create_profile
after insert on auth.users for each row execute function central_vasco_private.create_profile();

create policy profile_owner_read on public.central_vasco_profiles for select to authenticated
using (id = (select auth.uid()) or (select central_vasco_private.is_admin()));
create policy profile_owner_update on public.central_vasco_profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));

create table public.sports (
  id text primary key,
  name text not null,
  parent_id text references public.sports,
  sort_order integer not null default 0
);
alter table public.sports enable row level security;
revoke all on public.sports from public, anon, authenticated;
grant select, insert, update, delete on public.sports to authenticated;
create policy admin_manage on public.sports for all to authenticated
using ((select central_vasco_private.is_admin())) with check ((select central_vasco_private.is_admin()));
grant select on public.sports to anon;
create policy public_read on public.sports for select to anon, authenticated using (true);

create table public.news (
  id uuid primary key default gen_random_uuid(),
  sport_id text references public.sports,
  title text not null,
  summary text not null,
  source text not null,
  original_url text unique,
  category text not null,
  image_url text,
  is_breaking boolean not null default false,
  published_at timestamptz
);
alter table public.news enable row level security;
revoke all on public.news from public, anon, authenticated;
grant select, insert, update, delete on public.news to authenticated;
create policy admin_manage on public.news for all to authenticated
using ((select central_vasco_private.is_admin())) with check ((select central_vasco_private.is_admin()));
grant select on public.news to anon;
create policy public_read on public.news for select to anon, authenticated using (published_at <= now());

create table public.players (
  id uuid primary key default gen_random_uuid(),
  sport_id text not null references public.sports,
  name text not null,
  nickname text,
  position text not null,
  nationality text,
  birth_date date,
  contract_until date,
  photo_url text,
  roster_status text,
  market_status text,
  stats jsonb not null default '{}'
);
alter table public.players enable row level security;
revoke all on public.players from public, anon, authenticated;
grant select, insert, update, delete on public.players to authenticated;
create policy admin_manage on public.players for all to authenticated
using ((select central_vasco_private.is_admin())) with check ((select central_vasco_private.is_admin()));
grant select on public.players to anon;
create policy public_read on public.players for select to anon, authenticated using (true);

create table public.scout_targets (
  id uuid primary key default gen_random_uuid(),
  sport_id text references public.sports,
  name text not null,
  position text not null,
  secondary_position text,
  birth_date date,
  market_value numeric check (market_value >= 0),
  contract_until date,
  preferred_foot text,
  league text,
  current_club text,
  play_style text,
  fit_score integer check (fit_score between 0 and 100),
  analysis text,
  metrics jsonb not null default '{}',
  published boolean not null default false
);
alter table public.scout_targets enable row level security;
revoke all on public.scout_targets from public, anon, authenticated;
grant select, insert, update, delete on public.scout_targets to authenticated;
create policy admin_manage on public.scout_targets for all to authenticated
using ((select central_vasco_private.is_admin())) with check ((select central_vasco_private.is_admin()));
grant select on public.scout_targets to anon;
create policy public_read on public.scout_targets for select to anon, authenticated using (published);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  sport_id text not null references public.sports,
  competition text not null,
  opponent text not null,
  home boolean not null,
  starts_at timestamptz not null,
  venue text,
  vasco_score integer check (vasco_score >= 0),
  opponent_score integer check (opponent_score >= 0),
  status text not null default 'scheduled' check (status in ('scheduled','live','finished','postponed','cancelled')),
  broadcast_links jsonb not null default '[]',
  youtube_embed_url text,
  ticket_url text,
  ticket_status text
);
alter table public.matches enable row level security;
revoke all on public.matches from public, anon, authenticated;
grant select, insert, update, delete on public.matches to authenticated;
create policy admin_manage on public.matches for all to authenticated
using ((select central_vasco_private.is_admin())) with check ((select central_vasco_private.is_admin()));
grant select on public.matches to anon;
create policy public_read on public.matches for select to anon, authenticated using (true);

create table public.lineups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.central_vasco_profiles on delete cascade,
  sport_id text not null references public.sports,
  formation text not null check (formation in ('4-3-3','4-2-3-1','4-4-2','3-5-2','3-4-3')),
  slots jsonb not null default '{}',
  shared boolean not null default false
);
alter table public.lineups enable row level security;
revoke all on public.lineups from public, anon, authenticated;
grant select, insert, update, delete on public.lineups to authenticated;
create policy admin_manage on public.lineups for all to authenticated
using ((select central_vasco_private.is_admin())) with check ((select central_vasco_private.is_admin()));
grant select on public.lineups to anon;
create policy public_read on public.lineups for select to anon, authenticated using (shared);
create policy owner_manage on public.lineups for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.market_votes (
  user_id uuid references public.central_vasco_profiles on delete cascade,
  player_id uuid references public.players on delete cascade,
  approve boolean not null,
  primary key (user_id, player_id)
);
alter table public.market_votes enable row level security;
revoke all on public.market_votes from public, anon, authenticated;
grant select, insert, update, delete on public.market_votes to authenticated;
create policy admin_manage on public.market_votes for all to authenticated
using ((select central_vasco_private.is_admin())) with check ((select central_vasco_private.is_admin()));
create policy owner_manage on public.market_votes for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.predictions (
  user_id uuid references public.central_vasco_profiles on delete cascade,
  match_id uuid references public.matches on delete cascade,
  vasco_score integer not null check (vasco_score >= 0),
  opponent_score integer not null check (opponent_score >= 0),
  primary key (user_id, match_id)
);
alter table public.predictions enable row level security;
revoke all on public.predictions from public, anon, authenticated;
grant select, insert, update, delete on public.predictions to authenticated;
create policy admin_manage on public.predictions for all to authenticated
using ((select central_vasco_private.is_admin())) with check ((select central_vasco_private.is_admin()));

create table public.forum_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.central_vasco_profiles on delete set null,
  category text not null,
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  published boolean not null default false
);
alter table public.forum_posts enable row level security;
revoke all on public.forum_posts from public, anon, authenticated;
grant select, insert, update, delete on public.forum_posts to authenticated;
create policy admin_manage on public.forum_posts for all to authenticated
using ((select central_vasco_private.is_admin())) with check ((select central_vasco_private.is_admin()));
grant select on public.forum_posts to anon;
create policy public_read on public.forum_posts for select to anon, authenticated using (published);

create table public.forum_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.forum_posts on delete cascade,
  user_id uuid references public.central_vasco_profiles on delete set null,
  body text not null,
  created_at timestamptz not null default now(),
  published boolean not null default false
);
alter table public.forum_comments enable row level security;
revoke all on public.forum_comments from public, anon, authenticated;
grant select, insert, update, delete on public.forum_comments to authenticated;
create policy admin_manage on public.forum_comments for all to authenticated
using ((select central_vasco_private.is_admin())) with check ((select central_vasco_private.is_admin()));
grant select on public.forum_comments to anon;
create policy public_read on public.forum_comments for select to anon, authenticated using (published and exists (select 1 from public.forum_posts where id = post_id and published));

create table public.forum_votes (
  user_id uuid references public.central_vasco_profiles on delete cascade,
  post_id uuid references public.forum_posts on delete cascade,
  vote smallint not null check (vote in (-1,1)),
  primary key (user_id, post_id)
);
alter table public.forum_votes enable row level security;
revoke all on public.forum_votes from public, anon, authenticated;
grant select, insert, update, delete on public.forum_votes to authenticated;
create policy admin_manage on public.forum_votes for all to authenticated
using ((select central_vasco_private.is_admin())) with check ((select central_vasco_private.is_admin()));

create table public.reddit_feed_cache (
  external_id text primary key,
  title text not null,
  summary text,
  original_url text not null unique,
  engagement integer not null default 0,
  fetched_at timestamptz not null default now()
);
alter table public.reddit_feed_cache enable row level security;
revoke all on public.reddit_feed_cache from public, anon, authenticated;
grant select, insert, update, delete on public.reddit_feed_cache to authenticated;
create policy admin_manage on public.reddit_feed_cache for all to authenticated
using ((select central_vasco_private.is_admin())) with check ((select central_vasco_private.is_admin()));
grant select on public.reddit_feed_cache to anon;
create policy public_read on public.reddit_feed_cache for select to anon, authenticated using (true);

create table public.club_history_items (
  id uuid primary key default gen_random_uuid(),
  sport_id text references public.sports,
  kind text not null,
  title text not null,
  body text not null,
  event_date date,
  image_url text,
  published boolean not null default false
);
alter table public.club_history_items enable row level security;
revoke all on public.club_history_items from public, anon, authenticated;
grant select, insert, update, delete on public.club_history_items to authenticated;
create policy admin_manage on public.club_history_items for all to authenticated
using ((select central_vasco_private.is_admin())) with check ((select central_vasco_private.is_admin()));
grant select on public.club_history_items to anon;
create policy public_read on public.club_history_items for select to anon, authenticated using (published);

create policy prediction_owner_read on public.predictions for select to authenticated
using (user_id = (select auth.uid()));

create policy prediction_before_kickoff_insert on public.predictions for insert to authenticated
with check (user_id = (select auth.uid()) and exists (
  select 1 from public.matches where id = match_id and status = 'scheduled' and starts_at > now()
));

create policy prediction_before_kickoff_update on public.predictions for update to authenticated
using (user_id = (select auth.uid()) and exists (
  select 1 from public.matches where id = match_id and status = 'scheduled' and starts_at > now()
))
with check (user_id = (select auth.uid()) and exists (
  select 1 from public.matches where id = match_id and status = 'scheduled' and starts_at > now()
));
revoke update on public.predictions from authenticated;
grant update (vasco_score, opponent_score) on public.predictions to authenticated;

grant select, insert, update, delete on public.central_vasco_profiles,
  public.sports,
  public.news,
  public.players,
  public.scout_targets,
  public.matches,
  public.lineups,
  public.market_votes,
  public.predictions,
  public.forum_posts,
  public.forum_comments,
  public.forum_votes,
  public.reddit_feed_cache,
  public.club_history_items
  to service_role;

create index news_sport_published on public.news (sport_id, published_at desc);
create index matches_sport_schedule on public.matches (sport_id, starts_at);
create index forum_comments_post on public.forum_comments (post_id);

insert into public.sports (id, name, parent_id, sort_order) values
  ('masculino', 'Futebol masculino', null, 10),
  ('feminino', 'Futebol feminino', null, 20),
  ('base', 'Categorias de base', null, 30),
  ('basquete', 'Basquete', null, 40),
  ('futsal', 'Futsal', null, 50),
  ('volei', 'Vôlei', null, 60),
  ('remo', 'Remo', null, 70),
  ('esports', 'eSports', null, 80),
  ('feminino-base', 'Feminino de base', 'feminino', 21),
  ('sub-20', 'Sub-20', 'base', 31),
  ('sub-17', 'Sub-17', 'base', 32),
  ('sub-15', 'Sub-15', 'base', 33),
  ('basquete-base', 'Basquete de base', 'basquete', 41),
  ('futsal-masculino', 'Futsal masculino', 'futsal', 51),
  ('futsal-feminino', 'Futsal feminino', 'futsal', 52);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('central-vasco-media', 'central-vasco-media', true, 5242880,
  array['image/jpeg','image/png','image/webp','image/avif']);

create policy central_vasco_media_read on storage.objects for select to anon, authenticated
using (bucket_id = 'central-vasco-media');
create policy central_vasco_media_admin on storage.objects for all to authenticated
using (bucket_id = 'central-vasco-media' and (select central_vasco_private.is_admin()))
with check (bucket_id = 'central-vasco-media' and (select central_vasco_private.is_admin()));

alter publication supabase_realtime add table public.news, public.matches, public.forum_posts;
