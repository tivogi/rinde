-- depends_on: {{ ref("stg_banners") }}
{% set days = days_to_read() %}
-- How much each barcode holds, in grams, millilitres or units. Retailers fill it in by hand, so they vote.
with written as (
    select
        trim(id_producto) as code,
        id_comercio as retailer,
        try_cast(productos_cantidad_presentacion as double) as amount,
        regexp_replace(lower(trim(productos_unidad_medida_presentacion)), '[^a-z0-9]', '', 'g') as unit
    from read_parquet('{{ var("raw") }}/date=*/productos.parquet', hive_partitioning = true)
    where date in ({{ days }}) and trim(productos_ean) = '1' and {{ is_barcode('trim(id_producto)') }}
    group by all
),

measured as (
    select
        code,
        retailer,
        case
            when unit in ('gr', 'g', 'grm', 'grs', 'gramos') then amount
            when unit in ('kg', 'kgm', 'kgr', 'kilo', 'kilos', 'kgs') then amount * 1000
        end as grams,
        case
            when unit in ('ml', 'cc', 'cm3', 'cmq', 'mlt') then amount
            when unit in ('l', 'lt', 'ltr', 'lts', 'litro', 'litros') then amount * 1000
        end as millilitres
    from written
    where amount > 0
),

votes as (
    select code, 'g' as unit, round(grams) as amount, count(distinct retailer) as votes
    from measured where grams > 1 group by all
    union all
    select code, 'ml', round(millilitres), count(distinct retailer)
    from measured where millilitres > 1 group by all
)

select
    code,
    arg_max(unit, votes * 1000000 - amount) as unit,
    arg_max(amount, votes * 1000000 - amount) as amount,
    max(votes)::usmallint as votes
from votes
group by code
