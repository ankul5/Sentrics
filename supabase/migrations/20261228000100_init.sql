-- Sentrics: initial schema. Run once in Supabase > SQL Editor.
-- Every table is private to its owner through Row Level Security.

-- Rider profile and safety settings ------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '',
  blood_group text not null default '',
  phone text not null default '',
  speed_limit int not null default 60 check (speed_limit between 20 and 150),
  overspeed_sms boolean not null default true,
  crash_detection boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.bikes (
  user_id uuid primary key references auth.users on delete cascade,
  model text not null default '',
  plate text not null default '',
  color text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  name text not null,
  phone text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists emergency_contacts_user on public.emergency_contacts (user_id, position);

-- Helmets: one helmet per account, one account per helmet ---------------------
-- device_registry lists helmets that were built (flashed) by us.
create table if not exists public.device_registry (
  device_id text primary key,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.devices (
  device_id text primary key references public.device_registry on delete cascade,
  owner_id uuid not null unique references auth.users on delete cascade,
  claimed_at timestamptz not null default now()
);

-- The simulator helmet, plus the first real helmet once it is flashed.
insert into public.device_registry (device_id, note) values
  ('SX-SIM001', 'App simulator')
on conflict do nothing;

create or replace function public.claim_device(p_device_id text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  if auth.uid() is null then
    return 'NOT_SIGNED_IN';
  end if;
  if not exists (select 1 from device_registry where device_id = p_device_id) then
    return 'UNKNOWN_DEVICE';
  end if;
  select owner_id into v_owner from devices where device_id = p_device_id;
  if v_owner = auth.uid() then
    return 'ALREADY_YOURS';
  elsif v_owner is not null then
    return 'CLAIMED_BY_OTHER';
  end if;
  if exists (select 1 from devices where owner_id = auth.uid()) then
    return 'LIMIT_REACHED';
  end if;
  insert into devices (device_id, owner_id) values (p_device_id, auth.uid());
  return 'CLAIMED';
end;
$$;

create or replace function public.release_device(p_device_id text)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from devices where device_id = p_device_id and owner_id = auth.uid();
  return 'RELEASED';
end;
$$;

revoke all on function public.claim_device(text) from public, anon;
revoke all on function public.release_device(text) from public, anon;
grant execute on function public.claim_device(text) to authenticated;
grant execute on function public.release_device(text) to authenticated;

-- Rides, alerts and live location ---------------------------------------------
create table if not exists public.rides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  distance_km numeric(8, 2) not null default 0,
  max_kmh int not null default 0
);

create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('sos', 'crash', 'overspeed')),
  lat double precision,
  lng double precision,
  speed_kmh int,
  message text,
  created_at timestamptz not null default now()
);
create index if not exists alerts_user_time on public.alerts (user_id, created_at desc);

-- The public tracking page reads this through get_live_location(token) only.
create table if not exists public.live_locations (
  user_id uuid primary key references auth.users on delete cascade,
  share_token uuid not null unique default gen_random_uuid(),
  lat double precision not null,
  lng double precision not null,
  speed_kmh int not null default 0,
  sharing boolean not null default false,
  updated_at timestamptz not null default now()
);

create or replace function public.get_live_location(p_token uuid)
returns table (lat double precision, lng double precision, speed_kmh int, updated_at timestamptz, rider text)
language sql
security definer
set search_path = public
as $$
  select l.lat, l.lng, l.speed_kmh, l.updated_at, p.full_name
  from live_locations l
  left join profiles p on p.id = l.user_id
  where l.share_token = p_token and l.sharing;
$$;
grant execute on function public.get_live_location(uuid) to anon, authenticated;

-- Row Level Security -----------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.bikes enable row level security;
alter table public.emergency_contacts enable row level security;
alter table public.device_registry enable row level security;
alter table public.devices enable row level security;
alter table public.rides enable row level security;
alter table public.alerts enable row level security;
alter table public.live_locations enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "own bike" on public.bikes;
create policy "own bike" on public.bikes
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own contacts" on public.emergency_contacts;
create policy "own contacts" on public.emergency_contacts
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Helmets are claimed only through claim_device(); owners can see theirs.
drop policy if exists "see own helmet" on public.devices;
create policy "see own helmet" on public.devices
  for select using (owner_id = auth.uid());

drop policy if exists "own rides" on public.rides;
create policy "own rides" on public.rides
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own alerts" on public.alerts;
create policy "own alerts" on public.alerts
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own live location" on public.live_locations;
create policy "own live location" on public.live_locations
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
