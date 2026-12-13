-- Zivanta clinic: initial schema
-- Departments: dental, derma (hair care lives under derma)

create extension if not exists pgcrypto;

do $$ begin
  create type public.dept as enum ('dental', 'derma');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.app_role as enum ('owner', 'staff');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------
-- Departments + slip counters
-- ---------------------------------------------------------------
create table public.departments (
  code public.dept primary key,
  name text not null,
  prefix text not null,
  consultation_fee numeric(10,2) not null default 300,
  last_seq integer not null default 0
);

insert into public.departments (code, name, prefix, consultation_fee) values
  ('dental', 'Dental', 'dental', 300),
  ('derma', 'Derma & Hair', 'derma', 300);

-- ---------------------------------------------------------------
-- Clinic settings (single row) and doctors
-- ---------------------------------------------------------------
create table public.clinic_settings (
  id smallint primary key default 1 check (id = 1),
  clinic_name text not null default 'Zivanta',
  tagline text default 'Dental · Derma · Hair',
  address text default '',
  phone text default '',
  email text default '',
  gstin text default '',
  receipt_footer text default 'Thank you for visiting Zivanta. Get well soon.',
  updated_at timestamptz not null default now()
);
insert into public.clinic_settings (id) values (1);

create table public.doctors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  dept public.dept not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------
-- Users, roles, invites
-- ---------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role public.app_role,           -- null = no access yet
  created_at timestamptz not null default now()
);

create table public.invites (
  email text primary key,
  role public.app_role not null default 'staff',
  full_name text,
  created_at timestamptz not null default now(),
  used_at timestamptz
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare inv public.invites%rowtype;
begin
  select * into inv from public.invites where lower(email) = lower(new.email);
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email,
          coalesce(inv.full_name, new.raw_user_meta_data->>'full_name'),
          inv.role);
  if found then
    update public.invites set used_at = now() where lower(email) = lower(new.email);
  end if;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.my_role()
returns public.app_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role is not null)
$$;

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'owner')
$$;

-- ---------------------------------------------------------------
-- Catalog: services and inventory
-- ---------------------------------------------------------------
create table public.services (
  id uuid primary key default gen_random_uuid(),
  dept public.dept not null,
  name text not null,
  category text,
  rate numeric(10,2) not null check (rate >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index services_dept_name_uq on public.services (dept, lower(name));

create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  dept public.dept,               -- null = shared by both departments
  name text not null,
  category text,
  unit text not null default 'pcs',
  sku text,
  cost_price numeric(10,2) not null default 0 check (cost_price >= 0),
  sale_price numeric(10,2) not null default 0 check (sale_price >= 0),
  stock_qty numeric(12,2) not null default 0,
  reorder_level numeric(12,2) not null default 5,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index inventory_name_dept_uq on public.inventory_items (dept, lower(name)) where dept is not null;
create unique index inventory_name_shared_uq on public.inventory_items (lower(name)) where dept is null;

-- ---------------------------------------------------------------
-- Patients and visits (OPD slips)
-- ---------------------------------------------------------------
create table public.patients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  age integer check (age between 0 and 130),
  gender text check (gender in ('Male', 'Female', 'Other')),
  phone text,
  address text,
  allergies text,
  medical_history text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index patients_phone_idx on public.patients (phone);
create index patients_name_idx on public.patients (lower(name));

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  slip_no text unique,
  seq integer,
  dept public.dept not null,
  patient_id uuid not null references public.patients(id) on delete restrict,
  visit_date date not null default (now() at time zone 'Asia/Kolkata')::date,
  created_at timestamptz not null default now(),
  doctor_name text,
  chief_complaint text,
  consultation_fee numeric(10,2),
  services_total numeric(10,2) not null default 0,
  products_total numeric(10,2) not null default 0,
  discount numeric(10,2) not null default 0 check (discount >= 0),
  total numeric(10,2) not null default 0,
  payment_mode text not null default 'Cash' check (payment_mode in ('Cash', 'UPI', 'Card', 'Other')),
  payment_status text not null default 'paid' check (payment_status in ('paid', 'pending')),
  notes text,
  created_by uuid default auth.uid()
);
create index visits_date_idx on public.visits (visit_date);
create index visits_patient_idx on public.visits (patient_id);
create index visits_dept_date_idx on public.visits (dept, visit_date);

create or replace function public.visits_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare d public.departments%rowtype;
begin
  update public.departments set last_seq = last_seq + 1
   where code = new.dept
  returning * into d;
  new.seq := d.last_seq;
  new.slip_no := d.prefix || '_' || lpad(d.last_seq::text, 3, '0');
  if new.consultation_fee is null then
    new.consultation_fee := d.consultation_fee;
  end if;
  new.services_total := 0;
  new.products_total := 0;
  new.total := greatest(new.consultation_fee - new.discount, 0);
  return new;
end $$;

create trigger visits_bi before insert on public.visits
  for each row execute function public.visits_before_insert();

create or replace function public.visits_before_update()
returns trigger language plpgsql set search_path = public as $$
begin
  -- slip number and department are fixed once issued
  new.slip_no := old.slip_no;
  new.seq := old.seq;
  new.dept := old.dept;
  new.total := greatest(coalesce(new.consultation_fee, 0) + new.services_total + new.products_total - new.discount, 0);
  return new;
end $$;

create trigger visits_bu before update on public.visits
  for each row execute function public.visits_before_update();

-- @@SPLIT@@
-- Line items on a visit: services done or products sold
create table public.visit_items (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.visits(id) on delete cascade,
  kind text not null check (kind in ('service', 'product')),
  service_id uuid references public.services(id) on delete set null,
  item_id uuid references public.inventory_items(id) on delete set null,
  name text not null,
  rate numeric(10,2) not null check (rate >= 0),
  qty numeric(10,2) not null default 1 check (qty > 0),
  amount numeric(12,2) generated always as (rate * qty) stored,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index visit_items_visit_idx on public.visit_items (visit_id);
create index visit_items_service_idx on public.visit_items (service_id);
create index visit_items_item_idx on public.visit_items (item_id);

-- Stock ledger: every change to stock goes through here
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.inventory_items(id) on delete cascade,
  kind text not null check (kind in ('opening', 'purchase', 'sale', 'sale_return', 'used', 'adjust')),
  qty numeric(12,2) not null,      -- signed: + adds stock, - removes stock
  unit_cost numeric(10,2),
  note text,
  visit_id uuid references public.visits(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index stock_movements_item_idx on public.stock_movements (item_id, created_at desc);

create or replace function public.stock_movements_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.inventory_items
     set stock_qty = stock_qty + new.qty, updated_at = now()
   where id = new.item_id;
  return new;
end $$;

create trigger stock_movements_ai after insert on public.stock_movements
  for each row execute function public.stock_movements_after_insert();

create or replace function public.recalc_visit(p_visit uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.visits v set
    services_total = coalesce((select sum(amount) from public.visit_items where visit_id = p_visit and kind = 'service'), 0),
    products_total = coalesce((select sum(amount) from public.visit_items where visit_id = p_visit and kind = 'product'), 0)
  where v.id = p_visit;
end $$;

create or replace function public.visit_items_after_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.kind = 'product' and new.item_id is not null then
      insert into public.stock_movements (item_id, kind, qty, visit_id, note)
      values (new.item_id, 'sale', -new.qty, new.visit_id, 'Sold on visit');
    end if;
    perform public.recalc_visit(new.visit_id);
    return new;
  elsif tg_op = 'DELETE' then
    if old.kind = 'product' and old.item_id is not null then
      insert into public.stock_movements (item_id, kind, qty, note)
      values (old.item_id, 'sale_return', old.qty, 'Removed from visit');
    end if;
    perform public.recalc_visit(old.visit_id);
    return old;
  end if;
  return null;
end $$;

create trigger visit_items_aiud after insert or delete on public.visit_items
  for each row execute function public.visit_items_after_change();

-- line items are insert/delete only (edit = remove + add again)
create or replace function public.block_update()
returns trigger language plpgsql set search_path = public as $$
begin
  raise exception 'Line items cannot be edited; remove and add again';
end $$;
create trigger visit_items_no_update before update on public.visit_items
  for each row execute function public.block_update();
create or replace function public.stock_movements_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  -- only allow the FK "on delete set null" of visit_id
  if new.visit_id is null and old.visit_id is not null
     and (new.item_id, new.kind, new.qty, new.created_at) is not distinct from (old.item_id, old.kind, old.qty, old.created_at) then
    return new;
  end if;
  raise exception 'Stock ledger entries cannot be edited; add a correcting entry';
end $$;
create trigger stock_movements_no_update before update on public.stock_movements
  for each row execute function public.stock_movements_guard();

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
create trigger services_touch before update on public.services for each row execute function public.touch_updated_at();
create trigger inventory_touch before update on public.inventory_items for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------
-- Column-level protection: totals, counters, stock are trigger-managed
-- ---------------------------------------------------------------
revoke insert, update on public.visits from authenticated, anon;
grant insert (dept, patient_id, visit_date, doctor_name, chief_complaint, consultation_fee, discount, payment_mode, payment_status, notes)
  on public.visits to authenticated;
grant update (visit_date, doctor_name, chief_complaint, consultation_fee, discount, payment_mode, payment_status, notes)
  on public.visits to authenticated;

revoke insert, update on public.inventory_items from authenticated, anon;
grant insert (dept, name, category, unit, sku, cost_price, sale_price, reorder_level, active)
  on public.inventory_items to authenticated;
grant update (dept, name, category, unit, sku, cost_price, sale_price, reorder_level, active)
  on public.inventory_items to authenticated;

revoke update on public.departments from authenticated, anon;
grant update (name, consultation_fee) on public.departments to authenticated;

revoke update on public.profiles from authenticated, anon;
grant update (full_name, role) on public.profiles to authenticated;

-- ---------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------
alter table public.departments enable row level security;
alter table public.clinic_settings enable row level security;
alter table public.doctors enable row level security;
alter table public.profiles enable row level security;
alter table public.invites enable row level security;
alter table public.services enable row level security;
alter table public.inventory_items enable row level security;
alter table public.patients enable row level security;
alter table public.visits enable row level security;
alter table public.visit_items enable row level security;
alter table public.stock_movements enable row level security;

-- departments / settings / doctors: everyone on staff reads, owner edits
create policy dept_read on public.departments for select to authenticated using (public.is_member());
create policy dept_owner on public.departments for update to authenticated using (public.is_owner()) with check (public.is_owner());

create policy settings_read on public.clinic_settings for select to authenticated using (public.is_member());
create policy settings_owner on public.clinic_settings for update to authenticated using (public.is_owner()) with check (public.is_owner());

create policy doctors_read on public.doctors for select to authenticated using (public.is_member());
create policy doctors_owner_ins on public.doctors for insert to authenticated with check (public.is_owner());
create policy doctors_owner_upd on public.doctors for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy doctors_owner_del on public.doctors for delete to authenticated using (public.is_owner());

-- profiles: see yourself; owner sees and manages everyone
create policy profiles_self on public.profiles for select to authenticated using (id = auth.uid() or public.is_owner());
create policy profiles_owner_upd on public.profiles for update to authenticated using (public.is_owner()) with check (public.is_owner());

create policy invites_owner_sel on public.invites for select to authenticated using (public.is_owner());
create policy invites_owner_ins on public.invites for insert to authenticated with check (public.is_owner());
create policy invites_owner_upd on public.invites for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy invites_owner_del on public.invites for delete to authenticated using (public.is_owner());

-- services: staff read, owner manages
create policy services_read on public.services for select to authenticated using (public.is_member());
create policy services_owner_ins on public.services for insert to authenticated with check (public.is_owner());
create policy services_owner_upd on public.services for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy services_owner_del on public.services for delete to authenticated using (public.is_owner());

-- inventory: staff read, owner manages catalog
create policy inv_read on public.inventory_items for select to authenticated using (public.is_member());
create policy inv_owner_ins on public.inventory_items for insert to authenticated with check (public.is_owner());
create policy inv_owner_upd on public.inventory_items for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy inv_owner_del on public.inventory_items for delete to authenticated using (public.is_owner());

-- stock ledger: staff can record stock in / used / adjust, owner deletes nothing (ledger is append-only)
create policy stock_read on public.stock_movements for select to authenticated using (public.is_member());
create policy stock_ins on public.stock_movements for insert to authenticated
  with check (public.is_member() and kind in ('opening', 'purchase', 'used', 'adjust'));

-- patients & visits: staff create and update, owner deletes
create policy patients_read on public.patients for select to authenticated using (public.is_member());
create policy patients_ins on public.patients for insert to authenticated with check (public.is_member());
create policy patients_upd on public.patients for update to authenticated using (public.is_member()) with check (public.is_member());
create policy patients_del on public.patients for delete to authenticated using (public.is_owner());

create policy visits_read on public.visits for select to authenticated using (public.is_member());
create policy visits_ins on public.visits for insert to authenticated with check (public.is_member());
create policy visits_upd on public.visits for update to authenticated using (public.is_member()) with check (public.is_member());
create policy visits_del on public.visits for delete to authenticated using (public.is_owner());

create policy vitems_read on public.visit_items for select to authenticated using (public.is_member());
create policy vitems_ins on public.visit_items for insert to authenticated with check (public.is_member());
create policy vitems_del on public.visit_items for delete to authenticated using (public.is_member());
