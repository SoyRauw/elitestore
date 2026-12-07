-- Alcance por tienda (USA / Elite) + cierre de RLS abiertas.
-- Ejecutar completo en Supabase → SQL Editor.
-- El admin actual queda con store_scope = 'all' y no pierde acceso.
-- El socio de USA se crea después con role = 'admin' y store_scope = 'usa'.

begin;

-- 1) Alcance por tienda en perfiles
alter table public.profiles add column if not exists store_scope text;
update public.profiles set store_scope = 'all' where store_scope is null or store_scope = '';
alter table public.profiles alter column store_scope set default 'all';
alter table public.profiles alter column store_scope set not null;

alter table public.profiles drop constraint if exists profiles_store_scope_check;
alter table public.profiles
  add constraint profiles_store_scope_check
  check (store_scope in ('all', 'elite', 'usa'));

-- 2) Caja por tienda (antes de las funciones que la usan)
alter table public.cash_sessions add column if not exists store_id text;
update public.cash_sessions set store_id = 'elite' where store_id is null;
alter table public.cash_sessions alter column store_id set default 'elite';
alter table public.cash_sessions alter column store_id set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'cash_sessions_store_id_fkey'
  ) then
    alter table public.cash_sessions
      add constraint cash_sessions_store_id_fkey
      foreign key (store_id) references public.stores(id);
  end if;
end $$;

create index if not exists idx_cash_sessions_store
  on public.cash_sessions(store_id);

-- 3) Helpers de permisos
create or replace function public.current_store_scope()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select p.store_scope from public.profiles p where p.id = auth.uid()),
    'none'
  );
$$;

create or replace function public.is_superadmin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.store_scope = 'all'
  );
$$;

create or replace function public.can_access_store(target text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role in ('admin', 'seller')
      and (
        p.store_scope = 'all'
        or p.store_scope = target
        or target in ('both', 'ambos')
      )
  );
$$;

create or replace function public.can_write_store(target text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role in ('admin', 'seller')
      and (p.store_scope = 'all' or p.store_scope = target)
  );
$$;

create or replace function public.can_access_movement(p_movement_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.movements m
    where m.id = p_movement_id
      and public.can_access_store(m.store_id)
  );
$$;

create or replace function public.can_write_movement(p_movement_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.movements m
    where m.id = p_movement_id
      and public.can_write_store(m.store_id)
  );
$$;

create or replace function public.can_access_cash_session(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.cash_sessions s
    where s.id = p_session_id
      and public.can_access_store(s.store_id)
  );
$$;

create or replace function public.can_write_cash_session(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.cash_sessions s
    where s.id = p_session_id
      and public.can_write_store(s.store_id)
  );
$$;

-- 4) Eliminar políticas anteriores de las tablas que vamos a controlar
do $$
declare
  r record;
  t text;
  tables text[] := array[
    'profiles', 'stores', 'categories', 'products', 'product_variants',
    'movements', 'movement_items', 'movement_payments',
    'cash_sessions', 'cash_bill_movements',
    'expenses', 'expense_categories',
    'gift_movements', 'gift_items', 'gift_cards',
    'inventory_adjustments',
    'day_discounts', 'day_discount_categories', 'day_discount_products',
    'customers', 'customer_credit_history', 'customer_points_history',
    'reward_coupons', 'customer_coupons'
  ];
begin
  foreach t in array tables loop
    if to_regclass('public.' || t) is not null then
      for r in
        select policyname
        from pg_policies
        where schemaname = 'public' and tablename = t
      loop
        execute format('drop policy if exists %I on public.%I', r.policyname, t);
      end loop;
      execute format('alter table public.%I enable row level security', t);
    end if;
  end loop;
end $$;

-- 5) Perfiles: cada uno ve el suyo; solo superadmin administra usuarios
create policy profiles_select_self on public.profiles
  for select to authenticated using (auth.uid() = id);

create policy profiles_select_superadmin on public.profiles
  for select to authenticated using (public.is_superadmin());

create policy profiles_insert_superadmin on public.profiles
  for insert to authenticated with check (public.is_superadmin());

create policy profiles_update_superadmin on public.profiles
  for update to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

create policy profiles_delete_superadmin on public.profiles
  for delete to authenticated using (public.is_superadmin());

-- 6) Tiendas y catálogo público
create policy stores_read on public.stores
  for select to anon, authenticated using (true);

create policy categories_anon_read on public.categories
  for select to anon using (true);

create policy categories_auth_read on public.categories
  for select to authenticated using (public.can_access_store(store_id));

create policy categories_auth_insert on public.categories
  for insert to authenticated with check (public.can_write_store(store_id));

create policy categories_auth_update on public.categories
  for update to authenticated
  using (public.can_write_store(store_id))
  with check (public.can_write_store(store_id));

create policy categories_auth_delete on public.categories
  for delete to authenticated using (public.can_write_store(store_id));

create policy products_anon_read on public.products
  for select to anon using (active = true);

create policy products_auth_read on public.products
  for select to authenticated using (public.can_access_store(store_id));

create policy products_auth_insert on public.products
  for insert to authenticated with check (public.can_write_store(store_id));

create policy products_auth_update on public.products
  for update to authenticated
  using (public.can_write_store(store_id))
  with check (public.can_write_store(store_id));

create policy products_auth_delete on public.products
  for delete to authenticated using (public.can_write_store(store_id));

create policy product_variants_anon_read on public.product_variants
  for select to anon using (active = true);

create policy product_variants_auth_read on public.product_variants
  for select to authenticated using (public.can_access_store(store_id));

create policy product_variants_auth_insert on public.product_variants
  for insert to authenticated with check (public.can_write_store(store_id));

create policy product_variants_auth_update on public.product_variants
  for update to authenticated
  using (public.can_write_store(store_id))
  with check (public.can_write_store(store_id));

create policy product_variants_auth_delete on public.product_variants
  for delete to authenticated using (public.can_write_store(store_id));

-- 7) Ventas, items y pagos
create policy movements_select on public.movements
  for select to authenticated using (public.can_access_store(store_id));

create policy movements_insert on public.movements
  for insert to authenticated with check (public.can_write_store(store_id));

create policy movements_update on public.movements
  for update to authenticated
  using (public.can_write_store(store_id))
  with check (public.can_write_store(store_id));

create policy movements_delete on public.movements
  for delete to authenticated using (public.can_write_store(store_id));

create policy movement_items_select on public.movement_items
  for select to authenticated using (public.can_access_store(store_id));

create policy movement_items_insert on public.movement_items
  for insert to authenticated with check (public.can_write_store(store_id));

create policy movement_items_update on public.movement_items
  for update to authenticated
  using (public.can_write_store(store_id))
  with check (public.can_write_store(store_id));

create policy movement_items_delete on public.movement_items
  for delete to authenticated using (public.can_write_store(store_id));

create policy movement_payments_select on public.movement_payments
  for select to authenticated using (public.can_access_movement(movement_id));

create policy movement_payments_insert on public.movement_payments
  for insert to authenticated with check (public.can_write_movement(movement_id));

create policy movement_payments_update on public.movement_payments
  for update to authenticated
  using (public.can_write_movement(movement_id))
  with check (public.can_write_movement(movement_id));

create policy movement_payments_delete on public.movement_payments
  for delete to authenticated using (public.can_write_movement(movement_id));

-- 8) Caja
create policy cash_sessions_select on public.cash_sessions
  for select to authenticated using (public.can_access_store(store_id));

create policy cash_sessions_insert on public.cash_sessions
  for insert to authenticated with check (public.can_write_store(store_id));

create policy cash_sessions_update on public.cash_sessions
  for update to authenticated
  using (public.can_write_store(store_id))
  with check (public.can_write_store(store_id));

create policy cash_sessions_delete on public.cash_sessions
  for delete to authenticated using (public.can_write_store(store_id));

create policy cash_bill_movements_select on public.cash_bill_movements
  for select to authenticated using (public.can_access_cash_session(session_id));

create policy cash_bill_movements_insert on public.cash_bill_movements
  for insert to authenticated with check (public.can_write_cash_session(session_id));

create policy cash_bill_movements_update on public.cash_bill_movements
  for update to authenticated
  using (public.can_write_cash_session(session_id))
  with check (public.can_write_cash_session(session_id));

create policy cash_bill_movements_delete on public.cash_bill_movements
  for delete to authenticated using (public.can_write_cash_session(session_id));

-- 9) Gastos
create policy expenses_select on public.expenses
  for select to authenticated using (public.can_access_store(store_id));

create policy expenses_insert on public.expenses
  for insert to authenticated with check (public.can_write_store(store_id));

create policy expenses_update on public.expenses
  for update to authenticated
  using (public.can_write_store(store_id))
  with check (public.can_write_store(store_id));

create policy expenses_delete on public.expenses
  for delete to authenticated using (public.can_write_store(store_id));

create policy expense_categories_select on public.expense_categories
  for select to authenticated using (true);

create policy expense_categories_insert on public.expense_categories
  for insert to authenticated with check (true);

create policy expense_categories_update on public.expense_categories
  for update to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

create policy expense_categories_delete on public.expense_categories
  for delete to authenticated using (public.is_superadmin());

-- 10) Regalos: lectura por tienda y escritura solo por las RPC
create policy gift_movements_select on public.gift_movements
  for select to authenticated using (public.can_access_store(store_id));

create policy gift_items_select on public.gift_items
  for select to authenticated using (public.can_access_store(store_id));

revoke all on table public.gift_movements from anon, authenticated;
revoke all on table public.gift_items from anon, authenticated;
grant select on table public.gift_movements to authenticated;
grant select on table public.gift_items to authenticated;

-- 11) Giftcards compartidas: sin anon, autenticados pueden usarlas
create policy gift_cards_select on public.gift_cards
  for select to authenticated using (true);

create policy gift_cards_insert on public.gift_cards
  for insert to authenticated with check (true);

create policy gift_cards_update on public.gift_cards
  for update to authenticated using (true) with check (true);

create policy gift_cards_delete on public.gift_cards
  for delete to authenticated using (public.is_superadmin());

-- 12) Inventario: ajustes por tienda (si la tabla existe)
do $$
begin
  if to_regclass('public.inventory_adjustments') is not null then
    execute 'alter table public.inventory_adjustments add column if not exists store_id text';
    execute 'update public.inventory_adjustments set store_id = ''elite'' where store_id is null';
    execute 'alter table public.inventory_adjustments alter column store_id set default ''elite''';
    execute 'alter table public.inventory_adjustments alter column store_id set not null';

    execute 'create policy inventory_adjustments_select on public.inventory_adjustments for select to authenticated using (public.can_access_store(store_id))';
    execute 'create policy inventory_adjustments_insert on public.inventory_adjustments for insert to authenticated with check (public.can_write_store(store_id))';
    execute 'create policy inventory_adjustments_update on public.inventory_adjustments for update to authenticated using (public.can_write_store(store_id)) with check (public.can_write_store(store_id))';
    execute 'create policy inventory_adjustments_delete on public.inventory_adjustments for delete to authenticated using (public.can_write_store(store_id))';
  end if;
end $$;

-- 13) Descuentos por día: lectura pública, escritura solo superadmin
create policy day_discounts_read on public.day_discounts
  for select to anon, authenticated using (true);

create policy day_discounts_write on public.day_discounts
  for all to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

create policy day_discount_categories_read on public.day_discount_categories
  for select to anon, authenticated using (true);

create policy day_discount_categories_write on public.day_discount_categories
  for all to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

create policy day_discount_products_read on public.day_discount_products
  for select to anon, authenticated using (true);

create policy day_discount_products_write on public.day_discount_products
  for all to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

-- 14) Clientes, crédito, puntos y cupones: compartidos, sin anon
create policy customers_select on public.customers
  for select to authenticated using (true);

create policy customers_insert on public.customers
  for insert to authenticated with check (true);

create policy customers_update on public.customers
  for update to authenticated using (true) with check (true);

create policy customers_delete on public.customers
  for delete to authenticated using (public.is_superadmin());

create policy customer_credit_history_select on public.customer_credit_history
  for select to authenticated using (true);

create policy customer_credit_history_insert on public.customer_credit_history
  for insert to authenticated with check (true);

create policy customer_credit_history_update on public.customer_credit_history
  for update to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

create policy customer_credit_history_delete on public.customer_credit_history
  for delete to authenticated using (public.is_superadmin());

create policy customer_points_history_select on public.customer_points_history
  for select to authenticated using (true);

create policy customer_points_history_insert on public.customer_points_history
  for insert to authenticated with check (true);

create policy customer_points_history_update on public.customer_points_history
  for update to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

create policy customer_points_history_delete on public.customer_points_history
  for delete to authenticated using (public.is_superadmin());

create policy reward_coupons_select on public.reward_coupons
  for select to authenticated using (true);

create policy reward_coupons_insert on public.reward_coupons
  for insert to authenticated
  with check (
    public.is_superadmin()
    or (public.is_admin() and public.current_store_scope() = 'usa' and store_scope = 'usa')
  );

create policy reward_coupons_update on public.reward_coupons
  for update to authenticated
  using (
    public.is_superadmin()
    or (public.is_admin() and public.current_store_scope() = 'usa' and store_scope = 'usa')
  )
  with check (
    public.is_superadmin()
    or (public.is_admin() and public.current_store_scope() = 'usa' and store_scope = 'usa')
  );

create policy reward_coupons_delete on public.reward_coupons
  for delete to authenticated
  using (
    public.is_superadmin()
    or (public.is_admin() and public.current_store_scope() = 'usa' and store_scope = 'usa')
  );

create policy customer_coupons_select on public.customer_coupons
  for select to authenticated using (true);

create policy customer_coupons_insert on public.customer_coupons
  for insert to authenticated with check (true);

create policy customer_coupons_update on public.customer_coupons
  for update to authenticated using (true) with check (true);

create policy customer_coupons_delete on public.customer_coupons
  for delete to authenticated using (public.is_superadmin());

-- 15) Regalos: envolver las RPC existentes para validar y guardar la tienda
do $$
begin
  if to_regprocedure('public.admin_register_gift_legacy(jsonb,text,text,text,text,date)') is null then
    execute 'alter function public.admin_register_gift(jsonb, text, text, text, text, date) rename to admin_register_gift_legacy';
  end if;
  if to_regprocedure('public.admin_void_gift_legacy(uuid)') is null then
    execute 'alter function public.admin_void_gift(uuid) rename to admin_void_gift_legacy';
  end if;
end $$;

revoke all on function public.admin_register_gift_legacy(jsonb, text, text, text, text, date) from public, anon, authenticated;
revoke all on function public.admin_void_gift_legacy(uuid) from public, anon, authenticated;

create or replace function public.admin_register_gift(
  p_items jsonb,
  p_recipient_name text DEFAULT NULL,
  p_recipient_phone text DEFAULT NULL,
  p_reason text DEFAULT 'Cortesía',
  p_notes text DEFAULT NULL,
  p_gift_date date DEFAULT current_date
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_gift_id uuid;
  v_store_id text;
  v_store_count bigint;
begin
  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'Agrega al menos una prenda al regalo';
  end if;

  select count(distinct p.store_id), min(p.store_id)
    into v_store_count, v_store_id
    from jsonb_array_elements(p_items) as item(value)
    join public.product_variants pv
      on pv.id = nullif(item.value->>'variant_id', '')::uuid
    join public.products p on p.id = pv.product_id;

  if v_store_id is null then
    raise exception 'No se encontraron productos válidos para el regalo';
  end if;

  if v_store_count <> 1 then
    raise exception 'No se pueden mezclar tiendas en un mismo regalo';
  end if;

  if not public.can_write_store(v_store_id) then
    raise exception 'No tienes permiso para registrar regalos de esta tienda';
  end if;

  v_gift_id := public.admin_register_gift_legacy(
    p_items, p_recipient_name, p_recipient_phone, p_reason, p_notes, p_gift_date
  );

  update public.gift_movements
     set store_id = v_store_id
   where id = v_gift_id;

  update public.gift_items
     set store_id = v_store_id
   where gift_id = v_gift_id;

  update public.expenses e
     set store_id = v_store_id
    from public.gift_movements gm
   where gm.id = v_gift_id and e.id = gm.expense_id;

  return v_gift_id;
end;
$$;

create or replace function public.admin_void_gift(p_gift_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_store_id text;
begin
  select store_id into v_store_id
    from public.gift_movements
   where id = p_gift_id;

  if not found then
    raise exception 'Regalo no encontrado';
  end if;

  if not public.can_write_store(v_store_id) then
    raise exception 'No tienes permiso para anular regalos de esta tienda';
  end if;

  perform public.admin_void_gift_legacy(p_gift_id);
end;
$$;

revoke all on function public.admin_register_gift(jsonb, text, text, text, text, date) from public, anon;
revoke all on function public.admin_void_gift(uuid) from public, anon;
grant execute on function public.admin_register_gift(jsonb, text, text, text, text, date) to authenticated;
grant execute on function public.admin_void_gift(uuid) to authenticated;

-- 16) Corregir regalos históricos que quedaron como Elite
update public.gift_movements gm
   set store_id = sub.store_id
  from (
    select gift_id, min(store_id) as store_id
    from public.gift_items
    group by gift_id
    having count(distinct store_id) = 1
  ) sub
 where gm.id = sub.gift_id
   and gm.store_id <> sub.store_id;

update public.expenses e
   set store_id = gm.store_id
  from public.gift_movements gm
 where gm.expense_id = e.id
   and e.store_id <> gm.store_id;

commit;
