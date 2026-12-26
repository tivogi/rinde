-- What can be compared: a barcode that at least two companies sell in the same region today, for a similar price.
-- Banners of one company do not count twice. They share their own brands, and often their prices.
with asked as (
    select
        s.region,
        s.code,
        s.retailer,
        median(s.regular) as price,
        count(*) as shops
    from {{ ref('int_shelf') }} as s
    inner join {{ ref('mart_snapshots') }} as d on s.day = d.day and s.banner = d.banner
    inner join {{ ref('mart_shops') }} as h on s.region = h.region and s.banner = h.banner
    where d.month = (select max(month) from {{ ref('mart_snapshots') }})
        and s.day in (select day from {{ ref('mart_snapshots') }})
    group by s.region, s.code, s.retailer
),

placed as (
    select
        *,
        count(*) over same as sellers,
        price between median(price) over same / {{ var('same_thing') }}
        and median(price) over same * {{ var('same_thing') }} as agrees
    from asked
    window same as (partition by region, code)
)

select
    region,
    code,
    count_if(agrees)::usmallint as companies,
    sum(shops) filter (agrees)::usmallint as shops,
    max(price) / min(price) as apart,
    -- With three companies or more, the one that is far from the rest is wrong, and only its price leaves.
    -- With two, one of them sells the unit and the other one the box, or somebody typed it wrong. Nobody can
    -- tell which, so the product leaves.
    count_if(agrees) < 2 or (any_value(sellers) = 2 and max(price) / min(price) > {{ var('same_thing') }}) as doubtful
from placed
group by region, code
having count(*) >= 2
