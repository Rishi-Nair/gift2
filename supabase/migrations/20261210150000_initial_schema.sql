-- Initial schema for the gift registry app.
--
-- Privacy rules this schema enforces:
--   * Only a registry's owner sees how much each wish has raised.
--   * Guests never see amounts raised, targets reached, or who else gave.
--   * Owners see givers only by the username they chose for that event,
--     never their real name, email or account.
--   * Contributions are written only by the server (Stripe webhook handler,
--     using the service role), never directly by app users.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- types

create type public.currency_code as enum ('GBP', 'USD');
create type public.occasion_type as enum (
  'birthday', 'wedding', 'leaving', 'work_milestone', 'baby', 'graduation', 'other'
);
create type public.registry_kind as enum ('personal', 'corporate');
create type public.wish_priority as enum ('must_have', 'nice_to_have');
create type public.contribution_status as enum ('pending', 'succeeded', 'failed', 'refunded');
create type public.payout_status as enum ('requested', 'processing', 'paid', 'failed');

-- ---------------------------------------------------------------- tables

-- One row per signed-up person. Real names live here and are never exposed
-- to other users through any policy or function below.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now()
);

create table public.registries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  kind public.registry_kind not null default 'personal',
  occasion public.occasion_type not null,
  title text not null check (char_length(title) between 1 and 120),
  -- The name guests see ("Maya"). Chosen by the owner.
  recipient_display_name text not null check (char_length(recipient_display_name) between 1 and 60),
  message text check (char_length(message) <= 1000),
  event_date date,
  cover_path text,
  currency public.currency_code not null,
  -- Used in the share link: /r/<slug>
  slug text not null unique check (slug ~ '^[a-z0-9-]{4,40}$'),
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.wishes (
  id uuid primary key default gen_random_uuid(),
  registry_id uuid not null references public.registries (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  note text check (char_length(note) <= 500),
  photo_path text,
  -- Only the owner can read this; guests never see targets or progress.
  target_minor integer not null check (target_minor > 0),
  priority public.wish_priority not null default 'nice_to_have',
  position integer not null default 0,
  created_at timestamptz not null default now()
);

-- A guest's membership of one registry, with the username they chose for it.
create table public.registry_members (
  registry_id uuid not null references public.registries (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  alias text not null check (char_length(alias) between 2 and 30),
  created_at timestamptz not null default now(),
  primary key (registry_id, user_id),
  unique (registry_id, alias)
);

create table public.contributions (
  id uuid primary key default gen_random_uuid(),
  registry_id uuid not null references public.registries (id) on delete cascade,
  wish_id uuid not null references public.wishes (id) on delete restrict,
  giver_id uuid not null references public.profiles (id) on delete restrict,
  currency public.currency_code not null,
  gift_minor integer not null check (gift_minor > 0),
  service_fee_minor integer not null check (service_fee_minor >= 0),
  tip_minor integer not null default 0 check (tip_minor >= 0),
  total_minor integer not null check (total_minor = gift_minor + service_fee_minor + tip_minor),
  message text check (char_length(message) <= 500),
  status public.contribution_status not null default 'pending',
  stripe_payment_intent_id text unique,
  created_at timestamptz not null default now(),
  foreign key (registry_id, giver_id) references public.registry_members (registry_id, user_id)
);

create index contributions_wish_idx on public.contributions (wish_id) where status = 'succeeded';
create index contributions_registry_idx on public.contributions (registry_id);

-- The owner's Stripe connected account, created when they first ask to be paid.
create table public.payout_accounts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  stripe_account_id text not null unique,
  payouts_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  registry_id uuid not null references public.registries (id) on delete restrict,
  amount_minor integer not null check (amount_minor > 0),
  currency public.currency_code not null,
  status public.payout_status not null default 'requested',
  stripe_transfer_id text unique,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- helpers

create function public.is_registry_owner(p_registry_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.registries r
    where r.id = p_registry_id and r.owner_id = auth.uid()
  );
$$;

create function public.is_registry_member(p_registry_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.registry_members m
    where m.registry_id = p_registry_id and m.user_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------- row level security

alter table public.profiles enable row level security;
alter table public.registries enable row level security;
alter table public.wishes enable row level security;
alter table public.registry_members enable row level security;
alter table public.contributions enable row level security;
alter table public.payout_accounts enable row level security;
alter table public.payouts enable row level security;

-- profiles: you see and edit only yourself.
create policy profiles_self_select on public.profiles
  for select to authenticated using (id = auth.uid());
create policy profiles_self_insert on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy profiles_self_update on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- registries: owners manage their own. Guests read them through
-- guest_registry_view() below, which leaves out anything private.
create policy registries_owner_all on public.registries
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- wishes: owners manage their own. Guests use guest_registry_view().
create policy wishes_owner_all on public.wishes
  for all to authenticated
  using (public.is_registry_owner(registry_id))
  with check (public.is_registry_owner(registry_id));

-- registry_members: a guest joins as themselves and sees their own row.
-- Owners read aliases through owner_messages() only.
create policy members_self_select on public.registry_members
  for select to authenticated using (user_id = auth.uid());
create policy members_self_insert on public.registry_members
  for insert to authenticated with check (user_id = auth.uid());
create policy members_self_update on public.registry_members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- contributions: a giver sees only their own (for receipts). No one can
-- insert or update from the app: the server does that with the service role.
create policy contributions_giver_select on public.contributions
  for select to authenticated using (giver_id = auth.uid());

-- payout accounts and payouts: owner read-only; the server writes them.
create policy payout_accounts_self_select on public.payout_accounts
  for select to authenticated using (user_id = auth.uid());
create policy payouts_owner_select on public.payouts
  for select to authenticated using (public.is_registry_owner(registry_id));

-- ---------------------------------------------------------------- functions the apps call

-- What a guest sees from a share link: no targets, no amounts, no givers.
-- Works before sign-in, so the web page can show the invite.
create function public.guest_registry_view(p_slug text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id,
    'title', r.title,
    'recipient', r.recipient_display_name,
    'occasion', r.occasion,
    'message', r.message,
    'event_date', r.event_date,
    'cover_path', r.cover_path,
    'currency', r.currency,
    'wishes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w.id, 'name', w.name, 'note', w.note,
        'photo_path', w.photo_path, 'priority', w.priority
      ) order by w.position, w.created_at)
      from public.wishes w where w.registry_id = r.id
    ), '[]'::jsonb)
  )
  from public.registries r
  where r.slug = p_slug and r.is_open;
$$;

-- What the owner sees per wish: amount raised and number of gifts.
create function public.owner_wish_totals(p_registry_id uuid)
returns table (wish_id uuid, name text, target_minor integer, raised_minor bigint, gift_count bigint)
language sql stable security definer set search_path = ''
as $$
  select w.id, w.name, w.target_minor,
         coalesce(sum(c.gift_minor) filter (where c.status = 'succeeded'), 0),
         count(c.id) filter (where c.status = 'succeeded')
  from public.wishes w
  left join public.contributions c on c.wish_id = w.id
  where w.registry_id = p_registry_id
    and public.is_registry_owner(p_registry_id)
  group by w.id
  order by w.position, w.created_at;
$$;

-- Messages the owner sees: the giver's event username and their message,
-- without amounts or real identity.
create function public.owner_messages(p_registry_id uuid)
returns table (wish_name text, alias text, message text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select w.name, m.alias, c.message, c.created_at
  from public.contributions c
  join public.wishes w on w.id = c.wish_id
  join public.registry_members m
    on m.registry_id = c.registry_id and m.user_id = c.giver_id
  where c.registry_id = p_registry_id
    and c.status = 'succeeded'
    and public.is_registry_owner(p_registry_id)
  order by c.created_at desc;
$$;

revoke all on function public.guest_registry_view(text) from public;
revoke all on function public.owner_wish_totals(uuid) from public;
revoke all on function public.owner_messages(uuid) from public;
grant execute on function public.guest_registry_view(text) to anon, authenticated;
grant execute on function public.owner_wish_totals(uuid) to authenticated;
grant execute on function public.owner_messages(uuid) to authenticated;
