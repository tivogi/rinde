-- Every price of a manufacturer's product is behind one row of the shelf, or in a branch nobody can place:
-- the source gives prices for some branches it never describes. Those are counted, and may not pass 1%.
-- Checked on the last day, against the files as they came.
with last_day as (
    select max(day) as day from {{ ref('int_shelf') }}
),

came as (
    select
        count(*) as prices,
        count_if(b.region is null) as nowhere
    from {{ ref('stg_prices') }} as p
    left join {{ ref('stg_branches') }} as b on p.day = b.day and p.branch = b.branch
    where p.day = (select day from last_day)
        and p.regular > 0 and p.from_maker and {{ is_barcode('p.code') }}
),

kept as (
    select sum(branches) as prices from {{ ref('int_shelf') }} where day = (select day from last_day)
)

select came.prices as came, came.nowhere, kept.prices as kept
from came, kept
where came.prices != kept.prices + came.nowhere or came.nowhere > 0.01 * came.prices
