-- Saved trips: biggest bike lean (estimated from GPS) and biggest helmet tilt (IMU).
-- Run once in the Supabase SQL Editor. Safe to run again.
alter table public.rides add column if not exists max_lean_deg int;
alter table public.rides add column if not exists helmet_tilt_deg int;
notify pgrst, 'reload schema';
