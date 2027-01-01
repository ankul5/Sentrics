-- A live link normally ends with the ride, when the app deletes the position.
-- This is the safety net for a phone that never got to: 12 hours after the last
-- position the link stops working by itself.
-- Run once in the Supabase SQL Editor. Safe to run again.
create or replace function public.get_live_location(p_token uuid)
returns table (lat double precision, lng double precision, speed_kmh int, updated_at timestamptz, rider text)
language sql
security definer
set search_path = public
as $$
  select l.lat, l.lng, l.speed_kmh, l.updated_at, p.full_name
  from live_locations l
  left join profiles p on p.id = l.user_id
  where l.share_token = p_token and l.sharing
    and l.updated_at > now() - interval '12 hours';
$$;
grant execute on function public.get_live_location(uuid) to anon, authenticated;
