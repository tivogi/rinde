-- What each shop asked for each product of the catalogue in each region, on its day of each month.
with asked as (
    select
        d.month,
        s.day,
        s.region,
        s.banner,
        s.retailer,
        s.code,
        s.regular,
        s.with_promo,
        s.branches
    from {{ ref('int_shelf') }} as s
    inner join {{ ref('mart_snapshots') }} as d on s.day = d.day and s.banner = d.banner
    where s.code in (select code from {{ ref('catalogue') }})
        and s.day in (select day from {{ ref('mart_snapshots') }})
),

typical as (
    select month, code, median(regular) as usual, count(distinct retailer) as retailers
    from asked
    group by month, code
)

select
    a.*,
    -- A price five times away from everybody else's is a typing mistake. It is left out, never corrected.
    t.retailers >= 2 and a.regular not between t.usual / 5 and t.usual * 5 as doubtful
from asked as a
inner join typical as t on a.month = t.month and a.code = t.code
