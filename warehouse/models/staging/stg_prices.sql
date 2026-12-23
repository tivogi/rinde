-- One row per product, branch and day, with types. Nothing is corrected here.
with raw as (
    select
        date as day,
        id_comercio || '-' || id_bandera as banner,
        id_comercio as retailer,
        id_comercio || '-' || id_bandera || '-' || id_sucursal as branch,
        trim(id_producto) as code,
        trim(productos_ean) = '1' as from_maker,
        trim(productos_descripcion) as description,
        trim(productos_marca) as brand,
        try_cast(productos_precio_lista as double) as regular,
        try_cast(productos_precio_unitario_promo1 as double) as promo,
        lower(productos_leyenda_promo1) as promo_text
    from read_parquet('{{ var("raw") }}/date=*/productos.parquet', hive_partitioning = true)
)

select
    * exclude (promo, promo_text),
    -- The price for whoever takes one unit. "Llevando 2" is a promotion for whoever takes two.
    case
        when promo > 0 and promo < regular and promo_text not like '%llevando%' then promo
        else regular
    end as with_promo,
    coalesce(promo > 0 and promo < regular and promo_text not like '%llevando%', false) as on_promo
from raw
