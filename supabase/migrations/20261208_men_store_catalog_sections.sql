-- Tienda Men + sección Ropa/Productos en categorías.
-- El admin general (store_scope = 'all') podrá administrar Men.
-- Men no tendrá usuario propio; solo la tienda.

begin;

-- 1) Tienda Men
insert into public.stores (id, name)
values ('men', $$Elite Store Men's$$)
on conflict (id) do update set name = excluded.name;

-- 2) Sección de catálogo por categoría
alter table public.categories add column if not exists catalog_section text;
update public.categories set catalog_section = 'ropa' where catalog_section is null or catalog_section = '';
alter table public.categories alter column catalog_section set default 'ropa';
alter table public.categories alter column catalog_section set not null;

alter table public.categories drop constraint if exists categories_catalog_section_check;
alter table public.categories
  add constraint categories_catalog_section_check
  check (catalog_section in ('ropa', 'productos'));

-- Productos: comida, medicina, belleza, hogar, tecnología y cuidado personal
update public.categories
   set catalog_section = 'productos'
 where name in (
   'FOOD', 'MEDICAMENTOS', 'BEAUTY AND HOME', 'BATH & BODY',
   'Tecnologia', 'HOME LUXURY', 'Cepillo plancha',
   'Herramientas de Peinado', 'Maquillaje', 'SkinCare', 'Owala'
 );

-- Todo lo demás queda como ropa (Franelas, Jeans, Monos, Victoria Secret,
-- Interiores, Cartera, Calzado, Pantuflas, Blusas, etc.).

-- 3) Men como tienda válida en movimientos
alter table public.movements drop constraint if exists movements_store_id_check;
alter table public.movements
  add constraint movements_store_id_check
  check (store_id in ('elite', 'usa', 'men', 'mixed'));

commit;
