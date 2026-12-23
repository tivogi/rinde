-- The same products in every branch, on the last day each shop reported in the last week. This is the map.
with latest as (
    select banner, max(day) as day
    from {{ ref('mart_coverage') }}
    where not stale and day > (select max(day) from {{ ref('mart_coverage') }}) - interval 7 day
    group by banner
)

select
    b.branch,
    b.banner,
    b.region,
    any_value(p.day) as day,
    any_value(b.name) as name,
    any_value(b.street || ' ' || coalesce(b.number, '')) as address,
    any_value(b.town) as town,
    any_value(b.lat) as lat,
    any_value(b.lng) as lng,
    p.code,
    any_value(p.regular) as regular,
    any_value(p.with_promo) as with_promo
from {{ ref('stg_prices') }} as p
inner join latest as l on p.day = l.day and p.banner = l.banner
inner join {{ ref('catalogue') }} as k on p.code = k.code
inner join {{ ref('stg_branches') }} as b on p.day = b.day and p.branch = b.branch
where p.day > (select max(day) from {{ ref('mart_coverage') }}) - interval 7 day
    and p.regular > 10
    and b.region is not null
group by b.branch, b.banner, b.region, p.code
