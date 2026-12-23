-- The median with offers cannot be above the median without them.
select * from {{ ref('int_shelf') }} where with_promo > regular + 0.005
