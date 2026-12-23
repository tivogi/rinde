{{ config(
    materialized='incremental',
    incremental_strategy='microbatch',
    event_time='day',
    batch_size='day',
    begin='2024-08-21',
    lookback=0
) }}
-- The shelf of a banner in a region on one day: the median price over its branches.
-- 14 million rows a day become about half a million.
select
    p.day,
    p.retailer,
    p.banner,
    b.region,
    p.code,
    median(p.regular) as regular,
    median(p.with_promo) as with_promo,
    count(*)::usmallint as branches,
    count_if(p.on_promo)::usmallint as branches_on_promo
from {{ ref('stg_prices') }} as p
inner join {{ ref('stg_branches') }} as b on p.day = b.day and p.branch = b.branch
where p.regular > 0 and p.from_maker and b.region is not null and {{ is_barcode('p.code') }}
group by all
