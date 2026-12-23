-- The day that stands for each month in each shop: one real day, never an average.
-- The month takes the saved day with most retailers up to date. A shop that did not report on that
-- day uses its own closest day of the same month, and the receipt prints which one it was.
with alive as (
    select day, banner, strftime(day, '%Y-%m') as month
    from {{ ref('mart_coverage') }}
    where not stale
),

chosen as (
    select month, arg_max(day, banners * 100 + day(day)) as day
    from (select month, day, count(*) as banners from alive group by all)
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
