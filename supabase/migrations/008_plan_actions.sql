-- Atomic actions used by the app: start a treatment plan on a visit, and record a later sitting / installment.

create or replace function public.start_treatment_plan(
  p_visit uuid, p_service uuid, p_name text, p_stages jsonb, p_payment_type text,
  p_discount numeric, p_pay numeric, p_mode text, p_first_done boolean, p_next_due date)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v public.visits%rowtype;
  plan uuid;
  tot numeric;
  i int := 0;
  s jsonb;
begin
  if not public.is_member() then raise exception 'Not allowed'; end if;
  select * into v from public.visits where id = p_visit;
  if not found then raise exception 'Visit not found'; end if;
  if jsonb_array_length(coalesce(p_stages, '[]'::jsonb)) < 1 then raise exception 'Add at least one sitting'; end if;
  select coalesce(sum((x ->> 'price')::numeric), 0) into tot from jsonb_array_elements(p_stages) x;

  insert into public.treatment_plans (patient_id, dept, service_id, name, total, discount, payment_type, started_visit_id)
  values (v.patient_id, v.dept, p_service, p_name, tot,
          case when p_payment_type = 'upfront' then coalesce(p_discount, 0) else 0 end,
          p_payment_type, v.id)
  returning id into plan;

  for s in select * from jsonb_array_elements(p_stages) loop
    i := i + 1;
    insert into public.plan_sittings (plan_id, seq, name, price, done_visit_id, done_at, due_date)
    values (plan, i,
            coalesce(nullif(trim(s ->> 'name'), ''), 'Sitting ' || i),
            coalesce((s ->> 'price')::numeric, 0),
            case when i = 1 and p_first_done then v.id end,
            case when i = 1 and p_first_done then now() end,
            case when i = (case when p_first_done then 2 else 1 end) then p_next_due end);
  end loop;

  if coalesce(p_pay, 0) > 0 then
    insert into public.plan_payments (plan_id, visit_id, amount, mode) values (plan, v.id, p_pay, coalesce(p_mode, 'Cash'));
  end if;
  return plan;
end $$;

create or replace function public.record_plan_visit(
  p_plan uuid, p_visit uuid, p_mark_done boolean, p_next_due date, p_pay numeric, p_mode text)
returns void language plpgsql security invoker set search_path = public as $$
declare
  pl public.treatment_plans%rowtype;
  v public.visits%rowtype;
  nxt uuid;
begin
  if not public.is_member() then raise exception 'Not allowed'; end if;
  select * into pl from public.treatment_plans where id = p_plan;
  select * into v from public.visits where id = p_visit;
  if pl.id is null or v.id is null then raise exception 'Plan or visit not found'; end if;
  if pl.patient_id <> v.patient_id then raise exception 'This plan belongs to another patient'; end if;
  if pl.status = 'cancelled' then raise exception 'This plan was cancelled'; end if;

  if p_mark_done then
    select id into nxt from public.plan_sittings where plan_id = p_plan and done_at is null order by seq limit 1;
    if nxt is not null then
      update public.plan_sittings set done_at = now(), done_visit_id = p_visit where id = nxt;
    end if;
  end if;

  update public.plan_sittings set due_date = p_next_due
   where id = (select id from public.plan_sittings where plan_id = p_plan and done_at is null order by seq limit 1);

  if coalesce(p_pay, 0) > 0 then
    insert into public.plan_payments (plan_id, visit_id, amount, mode) values (p_plan, p_visit, p_pay, coalesce(p_mode, 'Cash'));
  end if;
end $$;

revoke execute on function public.start_treatment_plan(uuid, uuid, text, jsonb, text, numeric, numeric, text, boolean, date) from public, anon;
revoke execute on function public.record_plan_visit(uuid, uuid, boolean, date, numeric, text) from public, anon;
grant execute on function public.start_treatment_plan(uuid, uuid, text, jsonb, text, numeric, numeric, text, boolean, date) to authenticated;
grant execute on function public.record_plan_visit(uuid, uuid, boolean, date, numeric, text) to authenticated;
