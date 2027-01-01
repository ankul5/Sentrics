-- How often each rider can use the online part of Sentrics in a day, so one person
-- (or someone misusing an account) can't use up the free plans for everybody.
-- Run once in the Supabase SQL Editor. Safe to run again.
create table if not exists public.assistant_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('ask', 'route', 'hear')),
  used int not null default 0,
  primary key (user_id, day, kind)
);
create index if not exists assistant_usage_day on public.assistant_usage (day, kind);

-- Closed to everyone: only the function below touches it. It holds counts, never questions or places.
alter table public.assistant_usage enable row level security;
revoke all on public.assistant_usage from anon, authenticated;

-- Counts one use. False when today's limit is reached, for this rider or for everyone together.
create or replace function public.assistant_take(p_kind text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'Asia/Kolkata')::date;
  mine int := case p_kind when 'ask' then 60 when 'route' then 80 when 'hear' then 40 end;
  everyone int := case p_kind when 'ask' then 1000 when 'route' then 1500 when 'hear' then 100 end;
  n int;
begin
  if me is null or mine is null then
    return false;
  end if;
  if (select coalesce(sum(used), 0) from assistant_usage where day = today and kind = p_kind) >= everyone then
    return false;
  end if;
  insert into assistant_usage as u (user_id, day, kind, used)
  values (me, today, p_kind, 1)
  on conflict (user_id, day, kind) do update set used = u.used + 1 where u.used < mine
  returning used into n;
  if n = 1 then
    delete from assistant_usage where user_id = me and day < today - 7;
  end if;
  return n is not null;
end;
$$;

revoke all on function public.assistant_take(text) from public, anon;
grant execute on function public.assistant_take(text) to authenticated;
notify pgrst, 'reload schema';

-- Check: this should say true, true.
select has_function_privilege('authenticated', 'public.assistant_take(text)', 'execute') as app_can_use_it,
       not has_table_privilege('authenticated', 'public.assistant_usage', 'select') as counts_are_private;
