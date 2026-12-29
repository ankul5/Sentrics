-- =============================================================================
-- Helmet pairing codes (device_id + pairing_secret)
--
-- Each helmet we flash gets an ID and an 8-character pairing code. Both are
-- in firmware/Sentrics_Helmet/secrets.h and on the sticker inside the helmet.
-- Real codes are never committed: see supabase/seeds/helmets.example.sql.
-- claim_device() checks, in order:
--   1. the ID + code match a helmet we built        → else WRONG_CODE
--   2. nobody else owns it                          → else CLAIMED_BY_OTHER
--   3. this account doesn't already own a helmet    → else LIMIT_REACHED
-- The helmet itself also checks the code over Bluetooth (HMAC handshake), so
-- even a phone that finds the helmet can't use it without the code.
-- =============================================================================

alter table public.device_registry add column if not exists pairing_secret text;

-- The old one-argument version accepted any registered ID without a code.
drop function if exists public.claim_device(text);

create or replace function public.claim_device(p_device_id text, p_secret text)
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
  -- Same answer for "unknown ID" and "wrong code", so IDs can't be guessed.
  if not exists (
    select 1 from device_registry
    where device_id = upper(trim(p_device_id))
      and pairing_secret is not null
      and pairing_secret = upper(trim(p_secret))
  ) then
    return 'WRONG_CODE';
  end if;
  select owner_id into v_owner from devices where device_id = upper(trim(p_device_id));
  if v_owner = auth.uid() then
    return 'ALREADY_YOURS';
  elsif v_owner is not null then
    return 'CLAIMED_BY_OTHER';
  end if;
  if exists (select 1 from devices where owner_id = auth.uid()) then
    return 'LIMIT_REACHED';
  end if;
  insert into devices (device_id, owner_id) values (upper(trim(p_device_id)), auth.uid());
  return 'CLAIMED';
end;
$$;

revoke all on function public.claim_device(text, text) from public, anon;
grant execute on function public.claim_device(text, text) to authenticated;

-- Nobody can read pairing codes through the API (RLS is on, no select policy).
-- To register a helmet, see supabase/seeds/helmets.example.sql.
