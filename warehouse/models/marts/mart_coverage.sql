-- Who reported each day, and whether their prices are alive.
with days as (
    select distinct day from {{ ref('int_shelf') }}
),

earlier as (
    -- The last stored day at least four weeks before.
    select
        d.day,
        max(e.day) as before
    from days as d
    inner join days as e on e.day <= d.day - interval 28 day
    group by d.day
),

tenth as materialized (
    -- One product in ten is plenty to know whether a retailer still changes prices.
    select day, banner, region, code, regular
    from {{ ref('int_shelf') }}
    where hash(code) % 10 = 0
),

-- Kept apart, or the planner joins every day with every other one.
pairs as materialized (
    select
        e.day,
        t.banner,
        t.region,
        t.code,
        t.regular
    from tenth as t
    inner join earlier as e on t.day = e.before
),

moved as (
    select
        t.day,
        t.banner,
        avg((abs(t.regular / b.regular - 1) > 0.0005)::int) as changed
    from tenth as t
    inner join pairs as b
        on t.day = b.day and t.banner = b.banner and t.region = b.region and t.code = b.code
    group by t.day, t.banner
),

reported as (
    select
        day,
        retailer,
        banner,
        approx_count_distinct(code)::integer as products,
        sum(branches)::bigint as prices,
        avg((with_promo < regular)::int) as with_promo
    from {{ ref('int_shelf') }}
    group by day, retailer, banner
),

open_branches as (
    select
        day,
        banner,
        count(*) as branches
    from {{ ref('stg_branches') }}
    group by day, banner
)

select
    r.*,
    o.branches,
    m.changed as changed_in_four_weeks,
    coalesce(m.changed < 0.01, false) as stale
from reported as r
left join moved as m on r.day = m.day and r.banner = m.banner
left join open_branches as o on r.day = o.day and r.banner = o.banner
