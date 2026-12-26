-- The shops whose receipts hang in each region: the ten with most branches, out of those that sell at least
-- half of the first products of the page.
with latest as (
    select * from {{ ref('mart_ticket') }}
    where month = (select max(month) from {{ ref('mart_snapshots') }}) and not doubtful
),

enough as (
    select
        t.region,
        t.banner,
        any_value(t.retailer) as retailer,
        any_value(s.name) as name,
        max(t.branches)::integer as branches
    from latest as t
    inner join {{ ref('shops') }} as s on t.banner = s.banner
    group by t.region, t.banner
    having
        count(*) >= {{ var('enough_products') }} * (select count(*) from {{ ref('catalogue') }})
        and max(t.branches) >= {{ var('enough_branches') }}
)

select
    *,
    row_number() over (partition by region order by branches desc, banner) as place
from enough
qualify place <= 10
