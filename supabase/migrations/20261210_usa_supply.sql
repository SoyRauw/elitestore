-- Abastecimiento USA: facturas de compra, cajas/envíos y cuenta Zelle.
-- Ejecutar completo en Supabase → SQL Editor.
-- El admin de USA (role = 'admin', store_scope = 'usa') y el superadmin tienen acceso.
-- Los vendedores no tienen acceso a este módulo.

begin;

-- 1) Helper de permisos del módulo
create or replace function public.is_usa_admin()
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
      and p.store_scope in ('all', 'usa')
  );
$$;

-- 2) Fecha del último costo aplicado desde una factura
alter table public.products
  add column if not exists cost_updated_at date;

-- 3) Facturas de compra
create table if not exists public.purchase_invoices (
  id uuid primary key default gen_random_uuid(),
  store_id text not null default 'usa' references public.stores(id),
  supplier text not null default 'Proveedor',
  invoice_number text,
  purchase_date date not null default current_date,
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  tax numeric(12,2) not null default 0 check (tax >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  total numeric(12,2) not null default 0 check (total >= 0),
  savings numeric(12,2) not null default 0 check (savings >= 0),
  currency text not null default 'USD',
  payment_method text not null default 'otro',
  payment_reference text,
  paid_by text,
  status text not null default 'confirmada' check (status in ('borrador','confirmada','anulada')),
  image_path text,
  ocr_text text,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_purchase_invoices_store_date
  on public.purchase_invoices(store_id, purchase_date desc);

create table if not exists public.purchase_invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.purchase_invoices(id) on delete cascade,
  description text not null,
  raw_description text,
  quantity numeric(12,3) not null default 1 check (quantity > 0),
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  savings numeric(12,2) not null default 0 check (savings >= 0),
  line_total numeric(12,2) not null default 0 check (line_total >= 0),
  unit_cost numeric(12,3) not null default 0 check (unit_cost >= 0),
  product_id text references public.products(id) on delete set null,
  variant_id uuid references public.product_variants(id) on delete set null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_purchase_invoice_items_invoice
  on public.purchase_invoice_items(invoice_id);

-- 4) Memoria de descripciones de proveedor -> producto
create table if not exists public.purchase_item_aliases (
  id uuid primary key default gen_random_uuid(),
  supplier text,
  raw_description text not null,
  normalized_description text not null unique,
  product_id text references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete set null,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5) Cajas / envíos
create sequence if not exists public.shipment_box_number_seq start 1;

create table if not exists public.shipment_boxes (
  id uuid primary key default gen_random_uuid(),
  box_number text not null unique
    default ('CAJA-' || lpad(nextval('public.shipment_box_number_seq')::text, 3, '0')),
  store_id text not null default 'usa' references public.stores(id),
  status text not null default 'armando'
    check (status in ('armando','enviada','recibida','cancelada')),
  carrier text,
  tracking_number text,
  shipped_at date,
  estimated_delivery date,
  received_at date,
  received_by text,
  shipping_cost numeric(12,2) not null default 0 check (shipping_cost >= 0),
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_shipment_boxes_status
  on public.shipment_boxes(store_id, status, created_at desc);

create table if not exists public.shipment_box_items (
  id uuid primary key default gen_random_uuid(),
  box_id uuid not null references public.shipment_boxes(id) on delete cascade,
  invoice_item_id uuid references public.purchase_invoice_items(id) on delete set null,
  product_id text references public.products(id) on delete set null,
  variant_id uuid references public.product_variants(id) on delete set null,
  description text not null,
  quantity numeric(12,3) not null default 1 check (quantity > 0),
  unit_cost numeric(12,3) not null default 0 check (unit_cost >= 0),
  line_total numeric(12,2) not null default 0 check (line_total >= 0),
  received_quantity numeric(12,3),
  stock_added_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_shipment_box_items_box
  on public.shipment_box_items(box_id);

create index if not exists idx_shipment_box_items_invoice_item
  on public.shipment_box_items(invoice_item_id);

-- 6) Cuenta Zelle
create table if not exists public.zelle_account (
  id text primary key default 'main',
  opening_balance numeric(12,2) not null default 0,
  opening_date date not null default current_date,
  notes text,
  updated_by uuid,
  updated_at timestamptz not null default now()
);

insert into public.zelle_account (id)
values ('main')
on conflict (id) do nothing;

create table if not exists public.zelle_ledger (
  id uuid primary key default gen_random_uuid(),
  entry_date date not null default current_date,
  type text not null
    check (type in ('purchase','transfer_elite','transfer_usa','reimbursement','fee','adjustment','other')),
  direction text not null check (direction in ('in','out')),
  amount numeric(12,2) not null check (amount > 0),
  store_id text references public.stores(id),
  description text,
  reference text,
  invoice_id uuid references public.purchase_invoices(id) on delete cascade,
  box_id uuid references public.shipment_boxes(id) on delete set null,
  created_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists idx_zelle_ledger_date
  on public.zelle_ledger(entry_date desc);

create index if not exists idx_zelle_ledger_invoice
  on public.zelle_ledger(invoice_id);

-- 7) RLS de las tablas nuevas
alter table public.purchase_invoices enable row level security;
alter table public.purchase_invoice_items enable row level security;
alter table public.purchase_item_aliases enable row level security;
alter table public.shipment_boxes enable row level security;
alter table public.shipment_box_items enable row level security;
alter table public.zelle_account enable row level security;
alter table public.zelle_ledger enable row level security;

do $$
declare
  t text;
  tables text[] := array[
    'purchase_invoices','purchase_invoice_items','purchase_item_aliases',
    'shipment_boxes','shipment_box_items','zelle_account','zelle_ledger'
  ];
begin
  foreach t in array tables loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);

    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_usa_admin())',
      t || '_select', t
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.is_usa_admin())',
      t || '_insert', t
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.is_usa_admin()) with check (public.is_usa_admin())',
      t || '_update', t
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.is_usa_admin())',
      t || '_delete', t
    );
  end loop;
end $$;

grant select, insert, update, delete on
  public.purchase_invoices,
  public.purchase_invoice_items,
  public.purchase_item_aliases,
  public.shipment_boxes,
  public.shipment_box_items,
  public.zelle_account,
  public.zelle_ledger
to authenticated;

grant usage, select on sequence public.shipment_box_number_seq to authenticated;

-- 8) Bucket privado para fotos de facturas
insert into storage.buckets (id, name, public)
values ('purchase-invoices', 'purchase-invoices', false)
on conflict (id) do update set public = excluded.public;

drop policy if exists purchase_invoices_storage_select on storage.objects;
drop policy if exists purchase_invoices_storage_insert on storage.objects;
drop policy if exists purchase_invoices_storage_update on storage.objects;
drop policy if exists purchase_invoices_storage_delete on storage.objects;

create policy purchase_invoices_storage_select on storage.objects
  for select to authenticated
  using (bucket_id = 'purchase-invoices' and public.is_usa_admin());

create policy purchase_invoices_storage_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'purchase-invoices' and public.is_usa_admin());

create policy purchase_invoices_storage_update on storage.objects
  for update to authenticated
  using (bucket_id = 'purchase-invoices' and public.is_usa_admin())
  with check (bucket_id = 'purchase-invoices' and public.is_usa_admin());

create policy purchase_invoices_storage_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'purchase-invoices' and public.is_usa_admin());

-- 9) Resumen de ventas Zelle (Elite + USA) para conciliar la cuenta.
-- El admin USA ve solo montos agregados, nunca clientes ni ventas detalladas.
create or replace function public.zelle_sales_summary(p_from date, p_to date)
returns table (entry_date date, store_id text, total numeric)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_usa_admin() then
    raise exception 'No autorizado';
  end if;

  return query
  select
    (m.created_at at time zone 'America/Caracas')::date as entry_date,
    coalesce(m.store_id, 'elite') as store_id,
    sum(mp.amount)::numeric as total
  from public.movement_payments mp
  join public.movements m on m.id = mp.movement_id
  where mp.method = 'zelle'
    and (
      (m.movement_type in ('venta','abono','giftcard') and m.status = 'pagado')
      or (m.movement_type = 'apartado' and m.status in ('pagado','activo'))
    )
    and (m.created_at at time zone 'America/Caracas')::date between p_from and p_to
  group by 1, 2
  order by 1 desc, 2;
end;
$$;

grant execute on function public.zelle_sales_summary(date, date) to authenticated;

-- 10) Recibir una caja y sumar stock de forma atómica
create or replace function public.receive_shipment_box(
  p_box_id uuid,
  p_received_by text,
  p_items jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_box public.shipment_boxes%rowtype;
  v_item jsonb;
  v_box_item public.shipment_box_items%rowtype;
  v_received numeric;
  v_stock_qty integer;
  v_add_stock boolean;
  v_variant_id uuid;
begin
  if not public.is_usa_admin() then
    raise exception 'No autorizado';
  end if;

  select * into v_box
  from public.shipment_boxes
  where id = p_box_id
  for update;

  if not found then
    raise exception 'Caja no encontrada';
  end if;
  if v_box.store_id <> 'usa' then
    raise exception 'La caja pertenece a otra tienda';
  end if;
  if v_box.status = 'recibida' then
    raise exception 'La caja ya fue recibida';
  end if;
  if v_box.status = 'cancelada' then
    raise exception 'La caja está cancelada';
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
  loop
    select * into v_box_item
    from public.shipment_box_items
    where id = (v_item->>'id')::uuid
      and box_id = p_box_id;

    if not found then
      continue;
    end if;

    v_received := coalesce((v_item->>'received_quantity')::numeric, v_box_item.quantity);
    if v_received < 0 then
      v_received := 0;
    end if;

    v_add_stock := coalesce((v_item->>'add_stock')::boolean, false);
    v_variant_id := nullif(v_item->>'variant_id', '')::uuid;

    if v_add_stock and v_variant_id is not null and v_received > 0 then
      v_stock_qty := greatest(0, round(v_received)::integer);
      update public.product_variants
        set stock = coalesce(stock, 0) + v_stock_qty
        where id = v_variant_id;

      update public.shipment_box_items
        set received_quantity = v_received,
            stock_added_at = now(),
            variant_id = v_variant_id
        where id = v_box_item.id;
    else
      update public.shipment_box_items
        set received_quantity = v_received
        where id = v_box_item.id;
    end if;
  end loop;

  update public.shipment_boxes
    set status = 'recibida',
        received_at = current_date,
        received_by = nullif(trim(p_received_by), ''),
        updated_at = now()
    where id = p_box_id;
end;
$$;

grant execute on function public.receive_shipment_box(uuid, text, jsonb) to authenticated;

commit;
