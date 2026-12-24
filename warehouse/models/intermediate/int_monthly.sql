-- The price of each product in each banner and region during a month: the geometric mean of its days.
with alive as (
    select f.*
    from {{ ref('int_food_shelf') }} as f
    inner join {{ ref('mart_coverage') }} as c on f.day = c.day and f.banner = c.banner
    where not c.stale
)

select
    strftime(day, '%Y-%m') as month,
    class,
    region,
    retailer,
    banner,
    code,
    avg(ln(regular)) as regular,
    avg(ln(with_promo)) as with_promo,
    avg(ln(regular)) filter (where day(day) <= 15) as early,
    count(*)::utinyint as days,
    max(branches)::usmallint as branches,
    bool_or(doubtful) as doubtful,
    -- What was known on the 15th, for the early estimate: nothing from the second half.
    max(branches) filter (where day(day) <= 15)::usmallint as early_branches,
    bool_or(doubtful) filter (where day(day) <= 15) as early_doubtful
from alive
group by all
