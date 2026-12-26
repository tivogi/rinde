-- The products that can be compared, in every branch, on the last day each shop reported in the last week.
with latest as (
    select banner, max(day) as day
    from {{ ref('mart_coverage') }}
    where not stale and day > (select max(day) from {{ ref('mart_coverage') }}) - interval 7 day
    group by banner
)

select
    p.branch,
    p.code,
    any_value(p.regular) as regular,
    any_value(p.with_promo) as with_promo
from {{ ref('stg_prices') }} as p
inner join latest as l on p.day = l.day and p.banner = l.banner
where p.day > (select max(day) from {{ ref('mart_coverage') }}) - interval 7 day
    and p.regular > 10
    and p.code in (select code from {{ ref('mart_goods') }} where not doubtful)
    and p.branch in (select branch from {{ ref('mart_branch_ticket') }})
group by p.branch, p.code
