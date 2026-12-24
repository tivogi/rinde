-- Where each branch is. Regions are the six of INDEC.
with raw as (
    select
        date as day,
        id_comercio || '-' || id_bandera as banner,
        id_comercio || '-' || id_bandera || '-' || id_sucursal as branch,
        trim(sucursales_nombre) as name,
        trim(sucursales_calle) as street,
        trim(sucursales_numero) as number,
        trim(sucursales_localidad) as town,
        case when trim(sucursales_provincia) = 'Buenos Aires' then 'AR-B' else trim(sucursales_provincia) end
            as province,
        try_cast(sucursales_latitud as double) as lat,
        try_cast(sucursales_longitud as double) as lng
    from read_parquet('{{ var("raw") }}/date=*/sucursales.parquet', hive_partitioning = true)
),

measured as (
    select
        *,
        -- The 24 districts of Greater Buenos Aires lie within about 40 km of the Obelisk.
        111.2 * sqrt(
            power(lat + 34.6037, 2) + power((lng + 58.3816) * cos(radians(34.6)), 2)
        ) as km_to_centre
    from raw
)

select
    * exclude (km_to_centre),
    case
        when province in ('AR-C', 'AR-B') and km_to_centre <= 40 then 'GBA'
        -- One chain also writes the code of the capital in some thirty branches of other provinces. The map
        -- gave them away. They belong to no region, because their province cannot be trusted.
        when province in ('AR-B', 'AR-X', 'AR-E', 'AR-L', 'AR-S') then 'Pampeana'
        when province in ('AR-H', 'AR-W', 'AR-P', 'AR-N') then 'Noreste'
        when province in ('AR-K', 'AR-Y', 'AR-F', 'AR-A', 'AR-G', 'AR-T') then 'Noroeste'
        when province in ('AR-M', 'AR-J', 'AR-D') then 'Cuyo'
        when province in ('AR-U', 'AR-Q', 'AR-R', 'AR-Z', 'AR-V') then 'Patagonia'
    end as region
from measured
qualify row_number() over (partition by day, branch order by name) = 1
