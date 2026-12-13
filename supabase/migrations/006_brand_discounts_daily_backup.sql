-- 1. Inventory: brand name next to the product name
alter table public.inventory_items add column if not exists brand text;

-- 2. Discount on each bill line (₹ off that line); the line amount and visit totals reflect it
alter table public.visit_items add column if not exists discount numeric(10,2) not null default 0;
alter table public.visit_items add constraint visit_items_discount_ok check (discount >= 0 and discount <= rate * qty);
alter table public.visit_items alter column amount set expression as (rate * qty - discount);

-- 3. Automatic daily backup at 7:00 PM IST, kept 30 days, stored outside the API-exposed schema
create extension if not exists pg_cron;

create schema if not exists backup;
revoke all on schema backup from public, anon, authenticated;

create table if not exists backup.daily (
  day date primary key,
  created_at timestamptz not null default now(),
  tables jsonb not null,
  data jsonb not null
);

create or replace function backup.take_daily()
returns void language plpgsql security definer set search_path = '' as $$
declare
  d date := (now() at time zone 'Asia/Kolkata')::date;
  t text;
  rows jsonb;
  payload jsonb := '{}'::jsonb;
  counts jsonb := '{}'::jsonb;
begin
  foreach t in array array['patients','visits','visit_items','services','inventory_items','stock_movements','doctors','departments','clinic_settings','profiles','invites'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into rows;
    payload := payload || jsonb_build_object(t, rows);
    counts := counts || jsonb_build_object(t, jsonb_array_length(rows));
  end loop;
  insert into backup.daily (day, tables, data) values (d, counts, payload)
  on conflict (day) do update set created_at = now(), tables = excluded.tables, data = excluded.data;
  delete from backup.daily where day < d - 30;
end $$;
revoke execute on function backup.take_daily() from public, anon, authenticated;

-- Owner-only access from the app
create or replace function public.list_backups()
returns table (day date, created_at timestamptz, tables jsonb, size_kb integer)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can see backups'; end if;
  return query select b.day, b.created_at, b.tables, greatest(1, pg_column_size(b.data) / 1024)::int
  from backup.daily b order by b.day desc;
end $$;

create or replace function public.get_backup(p_day date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare out jsonb;
begin
  if not public.is_owner() then raise exception 'Only the owner can download backups'; end if;
  select jsonb_build_object('app', 'Zivanta', 'day', b.day, 'created', b.created_at, 'counts', b.tables) || b.data
  into out from backup.daily b where b.day = p_day;
  return out;
end $$;

revoke execute on function public.list_backups() from public, anon;
revoke execute on function public.get_backup(date) from public, anon;
grant execute on function public.list_backups() to authenticated;
grant execute on function public.get_backup(date) to authenticated;

-- 19:00 IST = 13:30 UTC
select cron.unschedule(jobid) from cron.job where jobname = 'zivanta-daily-backup';
select cron.schedule('zivanta-daily-backup', '30 13 * * *', 'select backup.take_daily()');

-- first backup straight away
select backup.take_daily();
