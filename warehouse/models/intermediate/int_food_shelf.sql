-- Packaged food only, with a mark on the prices nobody should believe.
with food as (
    select
        s.*,
        p.class
    from {{ ref('int_shelf') }} as s
    inner join {{ ref('int_products') }} as p on s.code = p.code
    where p.class in ('01.1.1', '01.1.4', '01.1.5', '01.1.8', '01.2.1', '01.2.2')
),

elsewhere as (
    select
        day,
        code,
        median(regular) as usual,
        count(distinct retailer) as retailers
    from food
    group by day, code
)

select
    f.*,
    f.regular <= 10
    or (e.retailers >= 2 and (f.regular > 5 * e.usual or f.regular < e.usual / 5)) as doubtful
from food as f
inner join elsewhere as e on f.day = e.day and f.code = e.code
