-- Lets signed-in users reach the app's tables. Row Level Security (the init migration)
-- still limits everyone to their own rows; visitors who aren't signed in get nothing.
-- Run once in the Supabase SQL Editor. Safe to run again.
grant select, insert, update, delete on
  public.profiles, public.bikes, public.emergency_contacts,
  public.rides, public.alerts, public.live_locations
to authenticated;
grant select on public.devices to authenticated; -- changed only through claim_device()

-- Check: every row should say true in both columns.
select t.name as table_name,
       has_table_privilege('authenticated', 'public.' || t.name, 'select') as app_can_read,
       c.relrowsecurity as private_per_user
from unnest(array['profiles','bikes','emergency_contacts','rides','alerts','live_locations','devices']) as t(name)
join pg_class c on c.oid = ('public.' || t.name)::regclass;
