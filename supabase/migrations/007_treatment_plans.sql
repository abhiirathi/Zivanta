-- Multi-sitting treatments, treatment plans (upfront with discount, or installments),
-- follow-ups and the patient ledger. Also: the derma department is called just "Derma".

-- 1. Names
update public.departments set name = 'Derma' where code = 'derma';
alter table public.clinic_settings alter column tagline set default 'Dental · Derma';
update public.clinic_settings set tagline = 'Dental · Derma' where tagline = 'Dental · Derma · Hair';

-- 2. Services: how many sittings, and the price of each sitting
alter table public.services add column if not exists sittings integer not null default 1;
alter table public.services add constraint services_sittings_ok check (sittings between 1 and 30);
alter table public.services add column if not exists stages jsonb not null default '[]'::jsonb;

-- 3. Visits: general follow-up date, and plan money taken on this visit
alter table public.visits add column if not exists follow_up_date date;
alter table public.visits add column if not exists plan_total numeric(10,2) not null default 0;

-- 4. Treatment plans
create table if not exists public.treatment_plans (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete restrict,
  dept public.dept not null,
  service_id uuid references public.services(id) on delete set null,
  name text not null,
  total numeric(10,2) not null check (total >= 0),
  discount numeric(10,2) not null default 0,
  net numeric(10,2) generated always as (total - discount) stored,
  payment_type text not null check (payment_type in ('upfront', 'installments')),
  status text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
  started_visit_id uuid references public.visits(id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  constraint plans_discount_ok check (discount >= 0 and discount <= total and (payment_type = 'upfront' or discount = 0))
);
create index if not exists plans_patient_idx on public.treatment_plans (patient_id);
create index if not exists plans_status_idx on public.treatment_plans (status);

create table if not exists public.plan_sittings (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.treatment_plans(id) on delete cascade,
  seq integer not null,
  name text not null,
  price numeric(10,2) not null default 0 check (price >= 0),
  due_date date,
  done_visit_id uuid references public.visits(id) on delete set null,
  done_at timestamptz,
  unique (plan_id, seq)
);
create index if not exists plan_sittings_due_idx on public.plan_sittings (due_date) where done_at is null;

create table if not exists public.plan_payments (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.treatment_plans(id) on delete restrict,
  visit_id uuid references public.visits(id) on delete set null,
  amount numeric(10,2) not null check (amount > 0),
  mode text not null default 'Cash' check (mode in ('Cash', 'UPI', 'Card', 'Other')),
  note text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index if not exists plan_payments_plan_idx on public.plan_payments (plan_id);
create index if not exists plan_payments_visit_idx on public.plan_payments (visit_id);

-- 5. Totals: plan money taken on a visit is part of that visit's slip total
create or replace function public.recalc_visit(p_visit uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.visits v set
    services_total = coalesce((select sum(amount) from public.visit_items where visit_id = p_visit and kind = 'service'), 0),
    products_total = coalesce((select sum(amount) from public.visit_items where visit_id = p_visit and kind = 'product'), 0),
    plan_total = coalesce((select sum(amount) from public.plan_payments where visit_id = p_visit), 0)
  where v.id = p_visit;
end $$;

create or replace function public.visits_before_update()
returns trigger language plpgsql set search_path = public as $$
begin
  new.slip_no := old.slip_no;
  new.seq := old.seq;
  new.dept := old.dept;
  new.total := greatest(coalesce(new.consultation_fee, 0) + new.services_total + new.products_total + new.plan_total - new.discount, 0);
  return new;
end $$;

-- plan finished = every sitting done and nothing left to pay
create or replace function public.refresh_plan_status(p_plan uuid)
returns void language plpgsql security definer set search_path = public as $$
declare done_all boolean; bal numeric;
begin
  select not exists (select 1 from public.plan_sittings where plan_id = p_plan and done_at is null) into done_all;
  select p.net - coalesce((select sum(amount) from public.plan_payments where plan_id = p.id), 0) into bal
    from public.treatment_plans p where p.id = p_plan;
  update public.treatment_plans set status = case when done_all and bal <= 0 then 'completed' else 'active' end
   where id = p_plan and status <> 'cancelled';
end $$;

create or replace function public.plan_payments_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare bal numeric;
begin
  select p.net - coalesce((select sum(amount) from public.plan_payments where plan_id = p.id), 0) into bal
    from public.treatment_plans p where p.id = new.plan_id for update;
  if bal is null then raise exception 'Treatment plan not found'; end if;
  if new.amount > bal + 0.005 then
    raise exception 'Only ₹% is left to pay on this plan', bal;
  end if;
  return new;
end $$;

create or replace function public.plan_payments_after_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.visit_id is not null then perform public.recalc_visit(new.visit_id); end if;
    perform public.refresh_plan_status(new.plan_id);
    return new;
  else
    if old.visit_id is not null then perform public.recalc_visit(old.visit_id); end if;
    perform public.refresh_plan_status(old.plan_id);
    return old;
  end if;
end $$;

create or replace function public.plan_sittings_after_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.refresh_plan_status(new.plan_id);
  return new;
end $$;

drop trigger if exists plan_payments_bi on public.plan_payments;
create trigger plan_payments_bi before insert on public.plan_payments for each row execute function public.plan_payments_guard();
drop trigger if exists plan_payments_aid on public.plan_payments;
create trigger plan_payments_aid after insert or delete on public.plan_payments for each row execute function public.plan_payments_after_change();
drop trigger if exists plan_payments_no_update on public.plan_payments;
create trigger plan_payments_no_update before update on public.plan_payments for each row execute function public.block_update();
drop trigger if exists plan_sittings_au on public.plan_sittings;
create trigger plan_sittings_au after update on public.plan_sittings for each row execute function public.plan_sittings_after_update();

revoke execute on function public.refresh_plan_status(uuid) from public, anon, authenticated;
revoke execute on function public.plan_payments_guard() from public, anon, authenticated;
revoke execute on function public.plan_payments_after_change() from public, anon, authenticated;
revoke execute on function public.plan_sittings_after_update() from public, anon, authenticated;

-- 6. Overview of each plan: paid, balance, sittings done, next sitting
create or replace view public.plan_overview with (security_invoker = true) as
select p.*,
       coalesce(pay.paid, 0) as paid,
       p.net - coalesce(pay.paid, 0) as balance,
       s.sittings_total, s.sittings_done,
       nx.seq as next_seq, nx.name as next_name, nx.due_date as next_due
  from public.treatment_plans p
  left join lateral (select sum(amount) as paid from public.plan_payments where plan_id = p.id) pay on true
  left join lateral (select count(*)::int as sittings_total, count(*) filter (where done_at is not null)::int as sittings_done
                       from public.plan_sittings where plan_id = p.id) s on true
  left join lateral (select seq, name, due_date from public.plan_sittings
                      where plan_id = p.id and done_at is null order by seq limit 1) nx on true;

-- 7. Follow-ups: next sitting of every active plan, and visit follow-up dates not yet attended
create or replace view public.follow_ups with (security_invoker = true) as
select 'plan'::text as kind, o.id as ref_id, o.next_due as due_date, o.patient_id, o.dept,
       o.name || ' · ' || o.next_name as title, o.next_seq as seq, o.sittings_total, o.balance,
       pt.name as patient_name, pt.phone as patient_phone
  from public.plan_overview o join public.patients pt on pt.id = o.patient_id
 where o.status = 'active' and o.next_due is not null
union all
select 'visit', v.id, v.follow_up_date, v.patient_id, v.dept,
       'Follow-up after ' || v.slip_no, null, null, null,
       pt.name, pt.phone
  from public.visits v join public.patients pt on pt.id = v.patient_id
 where v.follow_up_date is not null
   and not exists (select 1 from public.visits w
                    where w.patient_id = v.patient_id and w.id <> v.id
                      and w.created_at > v.created_at and w.visit_date >= v.follow_up_date - 3);

-- 8. Row level security
alter table public.treatment_plans enable row level security;
alter table public.plan_sittings enable row level security;
alter table public.plan_payments enable row level security;

create policy plans_read on public.treatment_plans for select to authenticated using (public.is_member());
create policy plans_ins on public.treatment_plans for insert to authenticated with check (public.is_member());
create policy plans_upd on public.treatment_plans for update to authenticated using (public.is_member()) with check (public.is_member());
create policy plans_del on public.treatment_plans for delete to authenticated using (public.is_owner());

create policy sittings_read on public.plan_sittings for select to authenticated using (public.is_member());
create policy sittings_ins on public.plan_sittings for insert to authenticated with check (public.is_member());
create policy sittings_upd on public.plan_sittings for update to authenticated using (public.is_member()) with check (public.is_member());
create policy sittings_del on public.plan_sittings for delete to authenticated using (public.is_owner());

create policy ppay_read on public.plan_payments for select to authenticated using (public.is_member());
create policy ppay_ins on public.plan_payments for insert to authenticated with check (public.is_member());
create policy ppay_del on public.plan_payments for delete to authenticated using (public.is_owner());

grant select on public.plan_overview, public.follow_ups to authenticated;
revoke all on public.plan_overview, public.follow_ups from anon;

-- 9. Dashboard: plan payments count as treatment revenue on the day they are received
create or replace function public.dashboard_stats(p_from date, p_to date, p_dept public.dept default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  span integer := (p_to - p_from) + 1;
  prev_from date := p_from - ((p_to - p_from) + 1);
  prev_to date := p_from - 1;
  result jsonb;
begin
  if not public.is_owner() then
    raise exception 'Only the owner can view the dashboard';
  end if;
  if p_to < p_from then
    raise exception 'End date is before start date';
  end if;

  with v as (
    select * from public.visits
     where visit_date between p_from and p_to
       and (p_dept is null or dept = p_dept)
  ),
  pv as (
    select * from public.visits
     where visit_date between prev_from and prev_to
       and (p_dept is null or dept = p_dept)
  ),
  items as (
    select i.*, v.dept from public.visit_items i join v on v.id = i.visit_id
  ),
  first_visit as (
    select patient_id, min(visit_date) as first_date
      from public.visits
     where (p_dept is null or dept = p_dept)
     group by patient_id
  )
  select jsonb_build_object(
    'range', jsonb_build_object('from', p_from, 'to', p_to, 'days', span,
                                'prev_from', prev_from, 'prev_to', prev_to),
    'summary', (
      select jsonb_build_object(
        'visits', count(*),
        'patients', count(distinct patient_id),
        'new_patients', (select count(*) from first_visit f
                          where f.first_date between p_from and p_to),
        'revenue', coalesce(sum(total), 0),
        'collected', coalesce(sum(total) filter (where payment_status = 'paid'), 0)
                   + coalesce(sum(plan_total) filter (where payment_status = 'pending'), 0),
        'pending', coalesce(sum(total - plan_total) filter (where payment_status = 'pending'), 0),
        'plan_collected', coalesce(sum(plan_total), 0),
        'plan_outstanding', (select coalesce(sum(o.balance), 0) from public.plan_overview o
                              where o.status = 'active' and (p_dept is null or o.dept = p_dept)),
        'active_plans', (select count(*) from public.plan_overview o
                          where o.status = 'active' and (p_dept is null or o.dept = p_dept)),
        'consultation', coalesce(sum(consultation_fee), 0),
        'services', coalesce(sum(services_total + plan_total), 0),
        'products', coalesce(sum(products_total), 0),
        'discount', coalesce(sum(discount), 0),
        'avg_bill', coalesce(round(avg(total), 2), 0)
      ) from v
    ),
    'previous', (
      select jsonb_build_object(
        'visits', count(*),
        'revenue', coalesce(sum(total), 0)
      ) from pv
    ),
    'by_dept', coalesce((
      select jsonb_agg(jsonb_build_object(
        'dept', d.code, 'name', d.name,
        'visits', (select count(*) from v where v.dept = d.code),
        'revenue', (select coalesce(sum(total), 0) from v where v.dept = d.code),
        'services', (select coalesce(sum(services_total + plan_total), 0) from v where v.dept = d.code),
        'products', (select coalesce(sum(products_total), 0) from v where v.dept = d.code)
      ) order by d.code)
      from public.departments d
      where p_dept is null or d.code = p_dept
    ), '[]'::jsonb),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object(
        'day', g.day,
        'dental_visits', (select count(*) from v where v.visit_date = g.day and v.dept = 'dental'),
        'derma_visits', (select count(*) from v where v.visit_date = g.day and v.dept = 'derma'),
        'dental_revenue', (select coalesce(sum(total), 0) from v where v.visit_date = g.day and v.dept = 'dental'),
        'derma_revenue', (select coalesce(sum(total), 0) from v where v.visit_date = g.day and v.dept = 'derma')
      ) order by g.day)
      from (select generate_series(p_from, p_to, interval '1 day')::date as day) g
    ), '[]'::jsonb),
    'top_services', coalesce((
      select jsonb_agg(t order by t.revenue desc) from (
        select name, dept, sum(times) as times, sum(qty) as qty, sum(revenue) as revenue from (
          select name, dept, count(*) as times, sum(qty) as qty, sum(amount) as revenue
            from items where kind = 'service'
           group by name, dept
          union all
          select tp.name, v.dept, count(distinct tp.id), count(distinct tp.id), sum(pp.amount)
            from public.plan_payments pp
            join v on v.id = pp.visit_id
            join public.treatment_plans tp on tp.id = pp.plan_id
           group by tp.name, v.dept
        ) u
         group by name, dept
         order by sum(revenue) desc
         limit 10
      ) t
    ), '[]'::jsonb),
    'top_products', coalesce((
      select jsonb_agg(t order by t.revenue desc) from (
        select name, dept, count(*) as times, sum(qty) as qty, sum(amount) as revenue
          from items where kind = 'product'
         group by name, dept
         order by sum(amount) desc
         limit 10
      ) t
    ), '[]'::jsonb),
    'payment_modes', coalesce((
      select jsonb_agg(t order by t.amount desc) from (
        select mode, count(*) as visits, sum(amount) as amount from (
          select payment_mode as mode, total - plan_total as amount
            from v where payment_status = 'paid' and total - plan_total > 0
          union all
          select pp.mode, pp.amount from public.plan_payments pp join v on v.id = pp.visit_id
        ) m group by mode
      ) t
    ), '[]'::jsonb),
    'gender', coalesce((
      select jsonb_agg(t order by t.patients desc) from (
        select coalesce(p.gender, 'Not recorded') as gender, count(distinct p.id) as patients
          from v join public.patients p on p.id = v.patient_id
         group by coalesce(p.gender, 'Not recorded')
      ) t
    ), '[]'::jsonb),
    'age_bands', coalesce((
      select jsonb_agg(t order by t.sort) from (
        select band, min(sort) as sort, count(*) as patients from (
          select distinct p.id,
            case when p.age is null then 'Not recorded'
                 when p.age < 18 then 'Under 18'
                 when p.age < 30 then '18–29'
                 when p.age < 45 then '30–44'
                 when p.age < 60 then '45–59'
                 else '60+' end as band,
            case when p.age is null then 9
                 when p.age < 18 then 1
                 when p.age < 30 then 2
                 when p.age < 45 then 3
                 when p.age < 60 then 4
                 else 5 end as sort
          from v join public.patients p on p.id = v.patient_id
        ) x group by band
      ) t
    ), '[]'::jsonb),
    'inventory', (
      select jsonb_build_object(
        'items', count(*) filter (where active),
        'stock_value', coalesce(sum(greatest(stock_qty, 0) * cost_price) filter (where active), 0),
        'retail_value', coalesce(sum(greatest(stock_qty, 0) * sale_price) filter (where active), 0),
        'low_stock_count', count(*) filter (where active and stock_qty <= reorder_level),
        'low_stock', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', id, 'name', name, 'dept', dept, 'unit', unit,
            'stock_qty', stock_qty, 'reorder_level', reorder_level) order by stock_qty - reorder_level, name)
          from (select * from public.inventory_items
                 where active and stock_qty <= reorder_level
                   and (p_dept is null or dept is null or dept = p_dept)
                 order by stock_qty - reorder_level, name limit 15) li
        ), '[]'::jsonb)
      )
      from public.inventory_items
      where p_dept is null or dept is null or dept = p_dept
    ),
    'stock_used', coalesce((
      select jsonb_agg(t order by t.qty desc) from (
        select i.name, i.unit, -sum(m.qty) as qty
          from public.stock_movements m join public.inventory_items i on i.id = m.item_id
         where m.kind in ('sale', 'used', 'sale_return')
           and (m.created_at at time zone 'Asia/Kolkata')::date between p_from and p_to
           and (p_dept is null or i.dept is null or i.dept = p_dept)
         group by i.name, i.unit
        having -sum(m.qty) > 0
         order by -sum(m.qty) desc
         limit 10
      ) t
    ), '[]'::jsonb)
  ) into result;

  return result;
end $$;


revoke all on function public.dashboard_stats(date, date, public.dept) from public, anon;
grant execute on function public.dashboard_stats(date, date, public.dept) to authenticated;

-- 10. Daily backup includes the new tables
create or replace function backup.take_daily()
returns void language plpgsql security definer set search_path = '' as $$
declare
  d date := (now() at time zone 'Asia/Kolkata')::date;
  t text;
  rows jsonb;
  payload jsonb := '{}'::jsonb;
  counts jsonb := '{}'::jsonb;
begin
  foreach t in array array['patients','visits','visit_items','services','inventory_items','stock_movements','doctors','departments','clinic_settings','profiles','invites','treatment_plans','plan_sittings','plan_payments'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into rows;
    payload := payload || jsonb_build_object(t, rows);
    counts := counts || jsonb_build_object(t, jsonb_array_length(rows));
  end loop;
  insert into backup.daily (day, tables, data) values (d, counts, payload)
  on conflict (day) do update set created_at = now(), tables = excluded.tables, data = excluded.data;
  delete from backup.daily where day < d - 30;
end $$;
revoke execute on function backup.take_daily() from public, anon, authenticated;
