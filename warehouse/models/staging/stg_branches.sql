{{ config(materialized='table') }}
-- Where each branch is. Regions are the six of INDEC.
{% set columns = [
    'id_comercio', 'id_bandera', 'id_sucursal', 'sucursales_nombre', 'sucursales_tipo', 'sucursales_calle',
    'sucursales_numero', 'sucursales_latitud', 'sucursales_longitud', 'sucursales_observaciones',
    'sucursales_barrio', 'sucursales_codigo_postal', 'sucursales_localidad', 'sucursales_provincia'
] %}
with whole as (
    select date as day, {{ columns | join(', ') }}
    from read_parquet('{{ var("raw") }}/date=*/sucursales.parquet', hive_partitioning = true)
),

-- One retailer writes line breaks inside its records. Every piece after the first starts with a pipe,
-- so putting them back together loses nothing. A record has 21 fields.
pieces as (
    select
        regexp_extract(filename, 'date=(\d{4}-\d\d-\d\d)', 1)::date as day,
        unnest(string_split(
            regexp_replace(content, '\nsucursales\t\|', '|', 'g'), chr(10)
        )) as line
    from read_text('{{ var("raw") }}/date=*/rejected.txt')
),

mended as (
    select day, string_split(replace(line, 'sucursales' || chr(9), ''), '|') as field
    from pieces
    where starts_with(line, 'sucursales' || chr(9)) and length(line) - length(replace(line, '|', '')) = 20
),

raw as (
    select * from whole
    union all
    select
        day,
        {% for name in columns -%}
        field[{{ loop.index }}] as {{ name }}{{ ',' if not loop.last }}
        {% endfor %}
    from mended
),

typed as (
    select
        day,
        id_comercio || '-' || id_bandera as banner,
        id_comercio || '-' || id_bandera || '-' || id_sucursal as branch,
        trim(sucursales_nombre) as name,
        trim(sucursales_calle) as street,
        trim(sucursales_numero) as number,
        trim(sucursales_localidad) as town,
        case when trim(sucursales_provincia) = 'Buenos Aires' then 'AR-B' else trim(sucursales_provincia) end
            as written,
        try_cast(sucursales_latitud as double) as lat,
        try_cast(sucursales_longitud as double) as lng
    from raw
    qualify row_number() over (partition by day, id_comercio, id_bandera, id_sucursal
        order by sucursales_nombre) = 1
),

measured as (
    select
        *,
        -- The 24 districts of Greater Buenos Aires lie within about 40 km of the Obelisk.
        {{ km_between('lat', 'lng', '-34.6037', '-58.3816') }} as km_to_centre
    from typed
),

-- One chain leaves the province of some branches blank, and another writes the code of the capital in
-- branches a thousand kilometres away. The map gave them away.
known as (
    select *, written like 'AR-_' and not (written = 'AR-C' and km_to_centre > 40) as sound
    from measured
),

-- They take the province of the nearest branch that has a sound one, if there is one within 30 km.
neighbours as (
    select
        lost.day,
        lost.branch,
        arg_min(near.written, {{ km_between('near.lat', 'near.lng', 'lost.lat', 'lost.lng') }}) as province
    from known as lost
    inner join known as near
        on lost.day = near.day
        and near.lat between lost.lat - 0.3 and lost.lat + 0.3
        and near.lng between lost.lng - 0.35 and lost.lng + 0.35
    where not coalesce(lost.sound, false) and near.sound
        and {{ km_between('near.lat', 'near.lng', 'lost.lat', 'lost.lng') }} <= 30
    group by lost.day, lost.branch
),

placed as (
    select
        k.* exclude (written, sound),
        case when k.sound then k.written else n.province end as province,
        not coalesce(k.sound, false) as province_from_neighbour
    from known as k
    left join neighbours as n on k.day = n.day and k.branch = n.branch
)

select
    * exclude (km_to_centre),
    case
        when province in ('AR-C', 'AR-B') and km_to_centre <= 40 then 'GBA'
        when province in ('AR-B', 'AR-X', 'AR-E', 'AR-L', 'AR-S') then 'Pampeana'
        when province in ('AR-H', 'AR-W', 'AR-P', 'AR-N') then 'Noreste'
        when province in ('AR-K', 'AR-Y', 'AR-F', 'AR-A', 'AR-G', 'AR-T') then 'Noroeste'
        when province in ('AR-M', 'AR-J', 'AR-D') then 'Cuyo'
        when province in ('AR-U', 'AR-Q', 'AR-R', 'AR-Z', 'AR-V') then 'Patagonia'
    end as region
from placed
