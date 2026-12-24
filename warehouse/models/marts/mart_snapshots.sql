-- The day that stands for each month in each shop: one real day, never an average.
-- The month takes its last saved day with nearly as many shops up to date as on its best day: at least
-- nine out of ten. A shop that did not report on that day uses its own closest day of the same month,
-- and the receipt prints which one it was.
with alive as (
    select day, banner, strftime(day, '%Y-%m') as month
    from {{ ref('mart_coverage') }}
    where not stale
),

counted as (
    select month, day, count(*) as banners
    from alive
    group by all
),

chosen as (
    select month, max(day) as day
    from (select *, max(banners) over (partition by month) as best from counted)
    where banners >= 0.9 * best
    group by month
)

select
    a.month,
    any_value(c.day) as month_day,
    a.banner,
    arg_min(a.day, abs(a.day - c.day) * 100 - day(a.day)) as day
from alive as a
inner join chosen as c on a.month = c.month
group by a.month, a.banner
