-- Owner dashboard statistics for a date range (IST dates), optional department filter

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
        'collected', coalesce(sum(total) filter (where payment_status = 'paid'), 0),
        'pending', coalesce(sum(total) filter (where payment_status = 'pending'), 0),
        'consultation', coalesce(sum(consultation_fee), 0),
        'services', coalesce(sum(services_total), 0),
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
        'services', (select coalesce(sum(services_total), 0) from v where v.dept = d.code),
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
        select name, dept, count(*) as times, sum(qty) as qty, sum(amount) as revenue
          from items where kind = 'service'
         group by name, dept
         order by sum(amount) desc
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
        select payment_mode as mode, count(*) as visits, sum(total) as amount
          from v group by payment_mode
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
