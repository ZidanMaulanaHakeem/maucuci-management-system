-- =========================================================
-- MAUCUCI MANAGEMENT SYSTEM
-- Database schema + Row Level Security (RLS)
-- Login model:
--   1 shared Admin account (Zidan + Jausha)
--   1 shared Employee account (all staff)
--
-- Jalankan file ini SATU KALI di Supabase SQL Editor.
-- Jangan masukkan service_role key ke frontend.
-- =========================================================

create extension if not exists pgcrypto;

-- 1. MASTER DATA
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null,
  whatsapp text,
  pickup_address text,
  delivery_address text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  role text,
  employment_status text not null default 'active'
    check (employment_status in ('active','inactive')),
  created_at timestamptz not null default now()
);

create table if not exists public.treatments (
  id uuid primary key default gen_random_uuid(),
  treatment_name text not null unique,
  base_price numeric(14,2) not null default 0 check (base_price >= 0),
  min_price numeric(14,2) check (min_price is null or min_price >= 0),
  max_price numeric(14,2) check (max_price is null or max_price >= 0),
  estimated_days_min integer,
  estimated_days_max integer,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (min_price is null or max_price is null or max_price >= min_price)
);

-- 2. ORDERS & SHOE ITEMS
create table if not exists public.shoe_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_id uuid not null references public.customers(id),
  order_date date not null default current_date,
  pickup_date date,
  estimated_completion_date date,
  delivery_date date,
  order_status text not null default 'received'
    check (order_status in (
      'received','processing','quality_control','ready',
      'out_for_delivery','delivered','cancelled'
    )),
  pickup_required boolean not null default true,
  delivery_required boolean not null default true,
  tote_bag_received boolean not null default false,
  tote_bag_notes text,
  notes text,
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  discount numeric(14,2) not null default 0 check (discount >= 0),
  pickup_delivery_fee numeric(14,2) not null default 0 check (pickup_delivery_fee >= 0),
  total_amount numeric(14,2) not null default 0 check (total_amount >= 0),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid','partial','paid','refunded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.shoe_orders(id) on delete cascade,
  shoe_brand text,
  shoe_model text not null,
  shoe_material text,
  shoe_color text,
  condition_on_receipt text,
  before_photo_urls text[],
  after_photo_urls text[],
  item_status text not null default 'received'
    check (item_status in ('received','processing','quality_control','ready','delivered','issue')),
  assigned_employee_id uuid references public.employees(id),
  employee_wage numeric(14,2) not null default 0 check (employee_wage >= 0),
  item_notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.order_item_treatments (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  treatment_id uuid not null references public.treatments(id),
  agreed_price numeric(14,2) not null default 0 check (agreed_price >= 0),
  treatment_notes text,
  created_at timestamptz not null default now()
);

-- 3. FINANCE
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.shoe_orders(id),
  payment_date timestamptz not null default now(),
  amount numeric(14,2) not null check (amount > 0),
  payment_method text check (payment_method in ('cash','bank_transfer','qris','other')),
  reference_number text,
  notes text
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  category text not null,
  description text not null,
  amount numeric(14,2) not null check (amount > 0),
  payment_method text,
  created_at timestamptz not null default now()
);

create table if not exists public.payroll_records (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id),
  period_start date not null,
  period_end date not null,
  amount numeric(14,2) not null default 0 check (amount >= 0),
  payment_date date,
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','paid')),
  notes text,
  created_at timestamptz not null default now(),
  check (period_end >= period_start)
);

-- 4. AUTH PROFILE
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','employee')),
  display_name text not null,
  created_at timestamptz not null default now()
);

-- 5. INDEXES
create index if not exists idx_orders_customer on public.shoe_orders(customer_id);
create index if not exists idx_orders_status on public.shoe_orders(order_status);
create index if not exists idx_order_items_order on public.order_items(order_id);
create index if not exists idx_order_items_assigned on public.order_items(assigned_employee_id);
create index if not exists idx_item_treatments_item on public.order_item_treatments(order_item_id);
create index if not exists idx_payments_order on public.payments(order_id);

-- 6. ENABLE RLS
alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.employees enable row level security;
alter table public.treatments enable row level security;
alter table public.shoe_orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_item_treatments enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.payroll_records enable row level security;

-- 7. SECURITY HELPERS
-- SECURITY DEFINER avoids recursive RLS checks when helper functions
-- inspect related tables. Fixed search_path reduces object-shadowing risk.
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.user_id = (select auth.uid())
  limit 1;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() = 'admin', false);
$$;

create or replace function public.is_employee()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() = 'employee', false);
$$;

create or replace function public.employee_can_access_order(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.shoe_orders o
    join public.order_items i on i.order_id = o.id
    where o.id = p_order_id
      and o.order_status <> 'cancelled'
      and i.assigned_employee_id is not null
  );
$$;

create or replace function public.employee_can_access_customer(p_customer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.shoe_orders o
    join public.order_items i on i.order_id = o.id
    where o.customer_id = p_customer_id
      and o.order_status <> 'cancelled'
      and i.assigned_employee_id is not null
  );
$$;

create or replace function public.employee_can_access_item(p_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.order_items i
    join public.shoe_orders o on o.id = i.order_id
    where i.id = p_item_id
      and i.assigned_employee_id is not null
      and o.order_status <> 'cancelled'
  );
$$;

-- 8. REMOVE POLICIES WITH THESE NAMES BEFORE RECREATING (safe rerun)
drop policy if exists "profile_select_own" on public.profiles;
drop policy if exists "profile_admin_all" on public.profiles;
drop policy if exists "admin_all_customers" on public.customers;
drop policy if exists "employee_read_assigned_customers" on public.customers;
drop policy if exists "admin_all_employees" on public.employees;
drop policy if exists "admin_all_treatments" on public.treatments;
drop policy if exists "employee_read_active_treatments" on public.treatments;
drop policy if exists "admin_all_orders" on public.shoe_orders;
drop policy if exists "employee_read_assigned_orders" on public.shoe_orders;
drop policy if exists "admin_all_order_items" on public.order_items;
drop policy if exists "employee_read_assigned_items" on public.order_items;
drop policy if exists "admin_all_item_treatments" on public.order_item_treatments;
drop policy if exists "employee_read_item_treatments" on public.order_item_treatments;
drop policy if exists "admin_all_payments" on public.payments;
drop policy if exists "admin_all_expenses" on public.expenses;
drop policy if exists "admin_all_payroll" on public.payroll_records;

-- 9. PROFILE POLICIES
create policy "profile_select_own"
on public.profiles for select to authenticated
using (user_id = (select auth.uid()) or public.is_admin());

create policy "profile_admin_all"
on public.profiles for all to authenticated
using (public.is_admin())
with check (public.is_admin());

-- 10. ADMIN FULL ACCESS
create policy "admin_all_customers" on public.customers
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "admin_all_employees" on public.employees
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "admin_all_treatments" on public.treatments
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "admin_all_orders" on public.shoe_orders
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "admin_all_order_items" on public.order_items
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "admin_all_item_treatments" on public.order_item_treatments
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "admin_all_payments" on public.payments
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "admin_all_expenses" on public.expenses
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "admin_all_payroll" on public.payroll_records
for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 11. EMPLOYEE READ ACCESS
-- Shared employee login sees all currently assigned work.
-- It cannot distinguish which staff member is operating the shared account.
create policy "employee_read_active_treatments" on public.treatments
for select to authenticated
using (public.is_employee() and is_active = true);

create policy "employee_read_assigned_customers" on public.customers
for select to authenticated
using (public.is_employee() and public.employee_can_access_customer(id));

create policy "employee_read_assigned_orders" on public.shoe_orders
for select to authenticated
using (public.is_employee() and public.employee_can_access_order(id));

create policy "employee_read_assigned_items" on public.order_items
for select to authenticated
using (public.is_employee() and assigned_employee_id is not null
       and public.employee_can_access_order(order_id));

create policy "employee_read_item_treatments" on public.order_item_treatments
for select to authenticated
using (public.is_employee() and public.employee_can_access_item(order_item_id));

-- There are deliberately NO employee policies for payments, expenses,
-- payroll_records, or employees. Employees cannot read those tables.

-- 12. EMPLOYEE PROGRESS RPC
-- Employee may update only status, notes, and after-cleaning photo URLs.
-- No direct UPDATE policy is given to employee role.
create or replace function public.update_employee_item_progress(
  p_item_id uuid,
  p_status text,
  p_notes text default null,
  p_after_photo_urls text[] default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_employee() then
    raise exception 'Employee account required';
  end if;

  if p_status not in ('processing','quality_control','ready') then
    raise exception 'Invalid item status';
  end if;

  update public.order_items i
  set item_status = p_status,
      item_notes = coalesce(p_notes, i.item_notes),
      after_photo_urls = coalesce(p_after_photo_urls, i.after_photo_urls)
  where i.id = p_item_id
    and i.assigned_employee_id is not null
    and exists (
      select 1
      from public.shoe_orders o
      where o.id = i.order_id
        and o.order_status <> 'cancelled'
    );

  if not found then
    raise exception 'Assigned item not found or unavailable';
  end if;
end;
$$;

-- 13. GRANTS
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles,
  public.customers,
  public.employees,
  public.treatments,
  public.shoe_orders,
  public.order_items,
  public.order_item_treatments,
  public.payments,
  public.expenses,
  public.payroll_records
to authenticated;

revoke all on function public.current_user_role() from public, anon;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_employee() from public, anon;
revoke all on function public.employee_can_access_order(uuid) from public, anon;
revoke all on function public.employee_can_access_customer(uuid) from public, anon;
revoke all on function public.employee_can_access_item(uuid) from public, anon;
revoke all on function public.update_employee_item_progress(uuid,text,text,text[]) from public, anon;

grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_employee() to authenticated;
grant execute on function public.employee_can_access_order(uuid) to authenticated;
grant execute on function public.employee_can_access_customer(uuid) to authenticated;
grant execute on function public.employee_can_access_item(uuid) to authenticated;
grant execute on function public.update_employee_item_progress(uuid,text,text,text[]) to authenticated;

-- 14. INITIAL TREATMENT CATALOG
insert into public.treatments
  (treatment_name, base_price, min_price, max_price,
   estimated_days_min, estimated_days_max, description)
values
  ('Fast Clean', 25000, 25000, 25000, 2, 3, 'Upper cleaning and fragrance'),
  ('Deep Clean Regular', 35000, 35000, 35000, 3, 4, 'Complete regular deep cleaning'),
  ('Deep Clean Hard', 40000, 40000, 40000, 4, 5, 'For suede, canvas, leather, nubuck and flyknit'),
  ('DC Hiking/Boots', 50000, 50000, 60000, 4, 6, 'Deep cleaning for hiking shoes and boots'),
  ('Express', 40000, 40000, 70000, 1, 1, 'One-day deep cleaning'),
  ('Unyellowing/Whitening', 70000, 70000, 70000, 5, 6, 'Includes deep clean; whitening treatment'),
  ('Reglue Regular', 70000, 70000, 70000, 4, 5, 'Regular sole reglue'),
  ('Reglue Hard', 120000, 120000, 120000, 7, 7, 'Full sole reglue'),
  ('Extra Treatment', 5000, 5000, 10000, null, null, 'Additional treatment for stubborn stains')
on conflict (treatment_name) do nothing;

-- END OF SCHEMA
-- Next: create Auth users, then insert their profiles with role admin/employee.
