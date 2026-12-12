-- Dos cajas físicas:
--   elite = Elite Store Women
--   men   = Elite Store Men / USA Super Store
--
-- Los vendedores conservan store_scope = 'all' para seguir viendo y
-- filtrando todas las tiendas, pero solo pueden operar la caja asignada
-- en profiles.cash_box. El admin puede operar ambas.

begin;

-- 1) Caja asignada al vendedor
alter table public.profiles add column if not exists cash_box text;

update public.profiles
set cash_box = 'elite'
where role = 'seller'
  and cash_box is null;

alter table public.profiles drop constraint if exists profiles_cash_box_check;
alter table public.profiles
  add constraint profiles_cash_box_check
  check (cash_box is null or cash_box in ('elite', 'men'));

create index if not exists idx_profiles_cash_box
  on public.profiles(cash_box);

-- Si por algún motivo hay más de una caja abierta para el mismo local,
-- conservamos la más reciente y cerramos las anteriores.
with ranked as (
  select id,
         row_number() over (partition by store_id order by opened_at desc) as rn
  from public.cash_sessions
  where status = 'open'
)
update public.cash_sessions s
set status = 'closed',
    closed_at = coalesce(s.closed_at, now())
from ranked r
where s.id = r.id
  and r.rn > 1;

create unique index if not exists cash_sessions_one_open_per_store
  on public.cash_sessions(store_id)
  where status = 'open';

-- Billetes de transferencia entre cajas
alter table public.cash_bill_movements
  drop constraint if exists cash_bill_movements_type_check;
alter table public.cash_bill_movements
  add constraint cash_bill_movements_type_check
  check (type in (
    'apertura', 'venta', 'vuelto', 'ajuste', 'cierre',
    'transferencia_entrada', 'transferencia_salida'
  ));

-- 2) Helpers de permisos de caja
create or replace function public.current_cash_box()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.cash_box
  from public.profiles p
  where p.id = auth.uid();
$$;

create or replace function public.can_manage_cash_box(target text)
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
  )
  or exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'seller'
      and p.cash_box = target
  );
$$;

create or replace function public.can_manage_cash_session(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.cash_sessions s
    where s.id = p_session_id
      and public.can_manage_cash_box(s.store_id)
  );
$$;

-- 3) Políticas de caja: todos leen, solo su local o admin escribe.
drop policy if exists cash_sessions_global on public.cash_sessions;
drop policy if exists cash_bill_movements_global on public.cash_bill_movements;

drop policy if exists cash_sessions_select on public.cash_sessions;
drop policy if exists cash_sessions_insert on public.cash_sessions;
drop policy if exists cash_sessions_update on public.cash_sessions;
drop policy if exists cash_sessions_delete on public.cash_sessions;
drop policy if exists cash_bill_movements_select on public.cash_bill_movements;
drop policy if exists cash_bill_movements_insert on public.cash_bill_movements;
drop policy if exists cash_bill_movements_update on public.cash_bill_movements;
drop policy if exists cash_bill_movements_delete on public.cash_bill_movements;

create policy cash_sessions_select on public.cash_sessions
  for select to authenticated
  using (auth.uid() is not null);

create policy cash_sessions_insert on public.cash_sessions
  for insert to authenticated
  with check (public.can_manage_cash_box(store_id));

create policy cash_sessions_update on public.cash_sessions
  for update to authenticated
  using (public.can_manage_cash_box(store_id))
  with check (public.can_manage_cash_box(store_id));

create policy cash_sessions_delete on public.cash_sessions
  for delete to authenticated
  using (public.can_manage_cash_box(store_id));

create policy cash_bill_movements_select on public.cash_bill_movements
  for select to authenticated
  using (auth.uid() is not null);

create policy cash_bill_movements_insert on public.cash_bill_movements
  for insert to authenticated
  with check (public.can_manage_cash_session(session_id));

create policy cash_bill_movements_update on public.cash_bill_movements
  for update to authenticated
  using (public.can_manage_cash_session(session_id))
  with check (public.can_manage_cash_session(session_id));

create policy cash_bill_movements_delete on public.cash_bill_movements
  for delete to authenticated
  using (public.can_manage_cash_session(session_id));

-- 4) Solicitudes de efectivo entre cajas
create table if not exists public.cash_transfer_requests (
  id uuid primary key default gen_random_uuid(),
  from_store_id text not null references public.stores(id),
  to_store_id text not null references public.stores(id),
  from_session_id uuid references public.cash_sessions(id) on delete restrict,
  to_session_id uuid references public.cash_sessions(id) on delete restrict,
  requested_amount numeric(12,2) not null check (requested_amount > 0),
  approved_amount numeric(12,2),
  bills jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  note text,
  requested_by uuid references public.profiles(id) on delete set null,
  resolved_by uuid references public.profiles(id) on delete set null,
  requested_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists idx_cash_transfer_requests_source
  on public.cash_transfer_requests(from_store_id, status, requested_at desc);

create index if not exists idx_cash_transfer_requests_target
  on public.cash_transfer_requests(to_store_id, status, requested_at desc);

alter table public.cash_transfer_requests enable row level security;

drop policy if exists cash_transfer_requests_select on public.cash_transfer_requests;
drop policy if exists cash_transfer_requests_insert on public.cash_transfer_requests;
drop policy if exists cash_transfer_requests_update on public.cash_transfer_requests;
drop policy if exists cash_transfer_requests_delete on public.cash_transfer_requests;

create policy cash_transfer_requests_select on public.cash_transfer_requests
  for select to authenticated
  using (auth.uid() is not null);

create policy cash_transfer_requests_insert on public.cash_transfer_requests
  for insert to authenticated
  with check (
    public.can_manage_cash_box(to_store_id)
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

create policy cash_transfer_requests_update on public.cash_transfer_requests
  for update to authenticated
  using (public.can_manage_cash_box(from_store_id))
  with check (auth.uid() is not null);

create policy cash_transfer_requests_delete on public.cash_transfer_requests
  for delete to authenticated
  using (public.can_manage_cash_box(from_store_id) or requested_by = auth.uid());

-- 5) Aprobación atómica: mueve billetes entre las dos cajas
create or replace function public.approve_cash_transfer(
  p_request_id uuid,
  p_bills jsonb
)
returns public.cash_transfer_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_request public.cash_transfer_requests%rowtype;
  v_source public.cash_sessions%rowtype;
  v_target public.cash_sessions%rowtype;
  v_denom numeric;
  v_qty integer;
  v_available integer;
  v_total numeric := 0;
begin
  select * into v_request
  from public.cash_transfer_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'La solicitud no existe';
  end if;

  if v_request.status <> 'pending' then
    raise exception 'La solicitud ya fue resuelta';
  end if;

  if not public.can_manage_cash_box(v_request.from_store_id) then
    raise exception 'No tienes permiso para aprobar esta solicitud';
  end if;

  select * into v_source
  from public.cash_sessions
  where id = v_request.from_session_id
    and status = 'open';

  if not found then
    raise exception 'La caja de origen está cerrada';
  end if;

  select * into v_target
  from public.cash_sessions
  where id = v_request.to_session_id
    and status = 'open';

  if not found then
    raise exception 'La caja que solicitó el efectivo está cerrada';
  end if;

  if v_source.store_id <> v_request.from_store_id
     or v_target.store_id <> v_request.to_store_id then
    raise exception 'Las cajas de la solicitud no coinciden';
  end if;

  if p_bills is null or jsonb_typeof(p_bills) <> 'object' then
    raise exception 'Debes indicar los billetes que se van a transferir';
  end if;

  for v_denom, v_qty in
    select key::numeric, value::integer
    from jsonb_each_text(p_bills)
  loop
    if v_denom <= 0 or v_qty <= 0 then
      continue;
    end if;

    select coalesce(sum(
      case
        when type in ('apertura', 'venta', 'ajuste', 'transferencia_entrada')
          then quantity
        when type in ('vuelto', 'transferencia_salida')
          then -quantity
        else 0
      end
    ), 0)::integer
    into v_available
    from public.cash_bill_movements
    where session_id = v_source.id
      and denomination = v_denom;

    if v_available < v_qty then
      raise exception 'La caja de origen no tiene suficientes billetes de %', v_denom;
    end if;

    insert into public.cash_bill_movements
      (session_id, type, denomination, quantity, note)
    values
      (v_source.id, 'transferencia_salida', v_denom, v_qty,
       'Transferencia a ' || v_target.store_id),
      (v_target.id, 'transferencia_entrada', v_denom, v_qty,
       'Transferencia desde ' || v_source.store_id);

    v_total := v_total + (v_denom * v_qty);
  end loop;

  if v_total <= 0 then
    raise exception 'La transferencia debe tener al menos un billete';
  end if;

  update public.cash_transfer_requests
  set status = 'approved',
      approved_amount = v_total,
      bills = p_bills,
      resolved_by = auth.uid(),
      resolved_at = now()
  where id = p_request_id
  returning * into v_request;

  return v_request;
end;
$$;

revoke all on function public.approve_cash_transfer(uuid, jsonb) from public, anon;
grant execute on function public.approve_cash_transfer(uuid, jsonb) to authenticated;

create or replace function public.reject_cash_transfer(
  p_request_id uuid,
  p_note text default null
)
returns public.cash_transfer_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_request public.cash_transfer_requests%rowtype;
begin
  select * into v_request
  from public.cash_transfer_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'La solicitud no existe';
  end if;

  if v_request.status <> 'pending' then
    raise exception 'La solicitud ya fue resuelta';
  end if;

  if not public.can_manage_cash_box(v_request.from_store_id) then
    raise exception 'No tienes permiso para rechazar esta solicitud';
  end if;

  update public.cash_transfer_requests
  set status = 'rejected',
      note = coalesce(p_note, note),
      resolved_by = auth.uid(),
      resolved_at = now()
  where id = p_request_id
  returning * into v_request;

  return v_request;
end;
$$;

revoke all on function public.reject_cash_transfer(uuid, text) from public, anon;
grant execute on function public.reject_cash_transfer(uuid, text) to authenticated;

commit;
