-- Reversión: caja global, cupones/descuentos/regalos compartidos.
-- Caja y POS quedan solo para usuarios con store_scope = 'all'.
-- El socio USA (store_scope = 'usa') no ve Caja ni POS.

begin;

-- 1) Caja global (solo usuarios con acceso a todas las tiendas)
do $$
declare
  r record;
  t text;
begin
  foreach t in array array['cash_sessions', 'cash_bill_movements'] loop
    for r in
      select policyname
      from pg_policies
      where schemaname = 'public' and tablename = t
    loop
      execute format('drop policy if exists %I on public.%I', r.policyname, t);
    end loop;
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create policy cash_sessions_global on public.cash_sessions
  for all to authenticated
  using (public.current_store_scope() = 'all')
  with check (public.current_store_scope() = 'all');

create policy cash_bill_movements_global on public.cash_bill_movements
  for all to authenticated
  using (public.current_store_scope() = 'all')
  with check (public.current_store_scope() = 'all');

-- 2) Cupones compartidos como antes
drop policy if exists reward_coupons_select on public.reward_coupons;
drop policy if exists reward_coupons_insert on public.reward_coupons;
drop policy if exists reward_coupons_update on public.reward_coupons;
drop policy if exists reward_coupons_delete on public.reward_coupons;

create policy reward_coupons_select on public.reward_coupons
  for select to authenticated using (true);

create policy reward_coupons_insert on public.reward_coupons
  for insert to authenticated with check (auth.uid() is not null);

create policy reward_coupons_update on public.reward_coupons
  for update to authenticated
  using (auth.uid() is not null)
  with check (auth.uid() is not null);

create policy reward_coupons_delete on public.reward_coupons
  for delete to authenticated using (auth.uid() is not null);

drop policy if exists customer_coupons_select on public.customer_coupons;
drop policy if exists customer_coupons_insert on public.customer_coupons;
drop policy if exists customer_coupons_update on public.customer_coupons;
drop policy if exists customer_coupons_delete on public.customer_coupons;

create policy customer_coupons_select on public.customer_coupons
  for select to authenticated using (true);

create policy customer_coupons_insert on public.customer_coupons
  for insert to authenticated with check (auth.uid() is not null);

create policy customer_coupons_update on public.customer_coupons
  for update to authenticated
  using (auth.uid() is not null)
  with check (auth.uid() is not null);

-- 3) Descuentos por día compartidos
drop policy if exists day_discounts_read on public.day_discounts;
drop policy if exists day_discounts_write on public.day_discounts;

create policy day_discounts_select on public.day_discounts
  for select to anon, authenticated using (true);

create policy day_discounts_insert on public.day_discounts
  for insert to authenticated with check (auth.uid() is not null);

create policy day_discounts_update on public.day_discounts
  for update to authenticated
  using (auth.uid() is not null)
  with check (auth.uid() is not null);

create policy day_discounts_delete on public.day_discounts
  for delete to authenticated using (auth.uid() is not null);

drop policy if exists day_discount_categories_read on public.day_discount_categories;
drop policy if exists day_discount_categories_write on public.day_discount_categories;

create policy day_discount_categories_select on public.day_discount_categories
  for select to anon, authenticated using (true);

create policy day_discount_categories_insert on public.day_discount_categories
  for insert to authenticated with check (auth.uid() is not null);

create policy day_discount_categories_update on public.day_discount_categories
  for update to authenticated
  using (auth.uid() is not null)
  with check (auth.uid() is not null);

create policy day_discount_categories_delete on public.day_discount_categories
  for delete to authenticated using (auth.uid() is not null);

drop policy if exists day_discount_products_read on public.day_discount_products;
drop policy if exists day_discount_products_write on public.day_discount_products;

create policy day_discount_products_select on public.day_discount_products
  for select to anon, authenticated using (true);

create policy day_discount_products_insert on public.day_discount_products
  for insert to authenticated with check (auth.uid() is not null);

create policy day_discount_products_update on public.day_discount_products
  for update to authenticated
  using (auth.uid() is not null)
  with check (auth.uid() is not null);

create policy day_discount_products_delete on public.day_discount_products
  for delete to authenticated using (auth.uid() is not null);

-- 4) Categorías de gastos compartidas
drop policy if exists expense_categories_select on public.expense_categories;
drop policy if exists expense_categories_insert on public.expense_categories;
drop policy if exists expense_categories_update on public.expense_categories;
drop policy if exists expense_categories_delete on public.expense_categories;

create policy expense_categories_auth on public.expense_categories
  for all to authenticated using (true) with check (true);

-- 5) Regalos compartidos como antes: lectura admin, escritura por RPC
drop policy if exists gift_movements_select on public.gift_movements;
drop policy if exists gift_items_select on public.gift_items;

create policy gift_movements_admin_select on public.gift_movements
  for select to authenticated using (public.is_admin());

create policy gift_items_admin_select on public.gift_items
  for select to authenticated using (public.is_admin());

do $$
begin
  if to_regprocedure('public.admin_register_gift_legacy(jsonb,text,text,text,text,date)') is not null then
    execute 'drop function if exists public.admin_register_gift(jsonb, text, text, text, text, date)';
    execute 'alter function public.admin_register_gift_legacy(jsonb, text, text, text, text, date) rename to admin_register_gift';
  end if;

  if to_regprocedure('public.admin_void_gift_legacy(uuid)') is not null then
    execute 'drop function if exists public.admin_void_gift(uuid)';
    execute 'alter function public.admin_void_gift_legacy(uuid) rename to admin_void_gift';
  end if;
end $$;

revoke all on function public.admin_register_gift(jsonb, text, text, text, text, date) from public, anon;
revoke all on function public.admin_void_gift(uuid) from public, anon;
grant execute on function public.admin_register_gift(jsonb, text, text, text, text, date) to authenticated;
grant execute on function public.admin_void_gift(uuid) to authenticated;

commit;
