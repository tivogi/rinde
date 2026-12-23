-- The goods of INDEC in each banner and region, by month. Prices are already at the size of INDEC.
with sold as (
    select
        s.day,
        s.region,
        s.retailer,
        s.banner,
        s.code,
        g.good,
        s.regular,
        s.regular * g.factor as price,
        s.with_promo * g.factor as with_promo,
        s.branches
    from {{ ref('int_shelf') }} as s
    inner join {{ ref('int_goods') }} as g on s.code = g.code
    inner join {{ ref('mart_coverage') }} as c on s.day = c.day and s.banner = c.banner
    where not c.stale
),

usual as (
    select day, code, median(regular) as usual, count(distinct retailer) as retailers
    from sold
    group by day, code
)

select
    strftime(s.day, '%Y-%m') as month,
    s.good,
    s.region,
    s.retailer,
    s.banner,
    s.code,
    avg(ln(s.price)) as price,
    avg(ln(s.with_promo)) as with_promo,
    max(s.branches)::usmallint as branches,
    count(*)::utinyint as days
from sold as s
inner join usual as u on s.day = u.day and s.code = u.code
where s.regular > 10
    and (u.retailers < 2 or s.regular between u.usual / 5 and u.usual * 5)
group by all
