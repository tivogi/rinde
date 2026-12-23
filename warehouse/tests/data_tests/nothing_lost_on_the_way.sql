-- Every price of a manufacturer's product, in a branch with an address, is behind one row of the shelf.
-- Checked on the last day, against the files as they came.
with last_day as (
    select max(day) as day from {{ ref('int_shelf') }}
),

came as (
    select count(*) as prices
    from {{ ref('stg_prices') }} as p
    inner join {{ ref('stg_branches') }} as b on p.day = b.day and p.branch = b.branch
    where p.day = (select day from last_day)
        and p.regular > 0 and p.from_maker and b.region is not null and {{ is_barcode('p.code') }}
),

kept as (
    select sum(branches) as prices from {{ ref('int_shelf') }} where day = (select day from last_day)
)

select came.prices as came, kept.prices as kept
from came, kept
where came.prices != kept.prices
