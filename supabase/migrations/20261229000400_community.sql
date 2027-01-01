-- Community tab: riders who switched "Show my location" on can see each other.
-- Nobody's name, account, bike or exact position ever leaves this table.
-- Run once in the Supabase SQL Editor. Safe to run again.
create table if not exists public.community_spots (
  user_id uuid primary key references auth.users on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  riding boolean not null default false,
  helmet boolean not null default false,
  updated_at timestamptz not null default now()
);
-- Which way the biker on the map faces, to the nearest 45 degrees.
alter table public.community_spots add column if not exists heading int not null default 0;
drop function if exists public.community_show(double precision, double precision, boolean, boolean);
drop function if exists public.community_nearby();

-- Closed to everyone: only the three functions below touch it.
alter table public.community_spots enable row level security;
revoke all on public.community_spots from anon, authenticated;

-- Rounds to a grid of about 250 m. The app does this too; here it is guaranteed.
create or replace function public.community_show(p_lat double precision, p_lng double precision, p_riding boolean, p_helmet boolean, p_heading double precision)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  insert into community_spots (user_id, lat, lng, riding, helmet, heading, updated_at)
  values (auth.uid(), round(p_lat / 0.0025) * 0.0025, round(p_lng / 0.0025) * 0.0025, p_riding, p_helmet,
    ((round(coalesce(p_heading, 0) / 45)::int % 8 + 8) % 8) * 45, now())
  on conflict (user_id) do update
    set lat = excluded.lat, lng = excluded.lng, riding = excluded.riding, helmet = excluded.helmet, heading = excluded.heading, updated_at = now();
end;
$$;

create or replace function public.community_hide()
returns void
language sql
security definer
set search_path = public
as $$
  delete from community_spots where user_id = auth.uid();
$$;

-- Riders within 10 km of where the caller is shown. Someone who isn't showing
-- their own location gets nothing. A phone that went quiet drops off after 5 minutes.
create or replace function public.community_nearby()
returns table (lat double precision, lng double precision, riding boolean, helmet boolean, heading int, km double precision)
language sql
stable
security definer
set search_path = public
as $$
  with me as (
    select c.lat, c.lng from community_spots c
    where c.user_id = auth.uid() and c.updated_at > now() - interval '5 minutes'
  ), others as (
    select c.lat, c.lng, c.riding, c.helmet, c.heading,
      12742 * asin(least(1, sqrt(
        power(sin(radians(c.lat - me.lat) / 2), 2) +
        cos(radians(me.lat)) * cos(radians(c.lat)) * power(sin(radians(c.lng - me.lng) / 2), 2)
      ))) as km
    from community_spots c cross join me
    where c.user_id <> auth.uid() and c.updated_at > now() - interval '5 minutes'
  )
  select o.lat, o.lng, o.riding, o.helmet, o.heading, o.km from others o where o.km <= 10 order by o.km limit 50;
$$;

revoke all on function public.community_show(double precision, double precision, boolean, boolean, double precision) from public, anon;
revoke all on function public.community_hide() from public, anon;
revoke all on function public.community_nearby() from public, anon;
grant execute on function public.community_show(double precision, double precision, boolean, boolean, double precision) to authenticated;
grant execute on function public.community_hide() to authenticated;
grant execute on function public.community_nearby() to authenticated;
notify pgrst, 'reload schema';
