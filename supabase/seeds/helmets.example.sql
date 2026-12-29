-- Registers the helmets you have built. Copy to helmets.sql (never committed) and set real codes.
-- The ID and code must match firmware/Sentrics_Helmet/secrets.h. Safe to run again.
insert into public.device_registry (device_id, pairing_secret, note) values
  ('SX-0001', 'CHANGEME', 'Helmet #1')
on conflict (device_id) do update set pairing_secret = excluded.pairing_secret;
