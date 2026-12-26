-- What each shop of the page asked for each product that can be compared, on its day of each month.
with goods as (
    select region, code from {{ ref('int_compared') }}
    where not doubtful and code not in (select code from {{ ref('catalogue') }})
),

asked as (
    select
        d.month,
        s.region,
        s.banner,
        s.retailer,
        s.code,
        s.regular,
        s.with_promo
    from {{ ref('int_shelf') }} as s
    inner join {{ ref('mart_snapshots') }} as d on s.day = d.day and s.banner = d.banner
    inner join {{ ref('mart_shops') }} as h on s.region = h.region and s.banner = h.banner
    inner join goods as g on s.region = g.region and s.code = g.code
    where s.day in (select day from {{ ref('mart_snapshots') }})
),

-- One voice for each company and month, so a chain with four banners does not decide what is usual.
voices as (
    select month, code, retailer, median(regular) as price
    from asked
    group by month, code, retailer
),

monthly as (
    select month, code, median(price) as usual, count(*) as companies, max(price) / min(price) as apart
    from voices
    group by month, code
),

ever as (
    select code, median(usual) as usual from monthly group by code
)

select
    a.*,
    -- A price far from everybody else's that month, or from the product's own, is a mistake: another unit,
    -- a lost zero. It is left out, never corrected. Between two companies that far apart, nobody can tell which
    -- one is wrong, and both leave.
    (m.companies >= 2 and a.regular not between m.usual / {{ var('same_thing') }} and m.usual * {{ var('same_thing') }})
    or (m.companies = 2 and m.apart > {{ var('same_thing') }})
    or a.regular not between e.usual / {{ var('ever_same') }} and e.usual * {{ var('ever_same') }} as doubtful
from asked as a
inner join monthly as m on a.month = m.month and a.code = m.code
inner join ever as e on a.code = e.code
