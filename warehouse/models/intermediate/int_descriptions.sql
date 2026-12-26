-- What each company writes about each product that can be compared, on its last day of the last week.
with latest as (
    select banner, max(day) as day
    from {{ ref('mart_coverage') }}
    where not stale and day > (select max(day) from {{ ref('mart_coverage') }}) - interval 7 day
    group by banner
)

select
    trim(p.id_producto) as code,
    p.id_comercio as retailer,
    mode(trim(p.productos_descripcion)) as description,
    mode(trim(p.productos_marca)) as brand,
    mode(try_cast(p.productos_cantidad_presentacion as double)) as amount,
    mode(regexp_replace(lower(trim(p.productos_unidad_medida_presentacion)), '[^a-z0-9]', '', 'g')) as unit
from read_parquet('{{ var("raw") }}/date=*/productos.parquet', hive_partitioning = true) as p
inner join latest as l on p.date = l.day and p.id_comercio || '-' || p.id_bandera = l.banner
where p.date > (select max(day) from {{ ref('mart_coverage') }}) - interval 7 day
    and trim(p.id_producto) in (select code from {{ ref('int_compared') }} where not doubtful)
group by all
