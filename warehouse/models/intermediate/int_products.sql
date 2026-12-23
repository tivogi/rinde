-- depends_on: {{ ref("stg_banners") }}
{% set days = days_to_read() %}
-- What each barcode is. Every retailer describes it in its own words, and the words vote.
with described as materialized (
    select
        code,
        retailer,
        any_value(brand) as brand,
        mode(description) as description,
        count(*) as rows_seen
    from {{ ref('stg_prices') }}
    where from_maker and {{ is_barcode('code') }}
        and day in ({{ days }})
    group by code, retailer
),

clean as (
    select
        *,
        strip_accents(upper(description)) as words
    from described
),

matches as (
    -- What a thing is comes first in its description: "ravioles de ricota", "galletitas de chocolate".
    -- So the rule that matches earliest wins, and the first rule when two start at the same letter.
    select
        c.*,
        r.class,
        r.step,
        length(regexp_extract(c.words, '^(.*?)' || r.pattern, 1)) as place
    from clean as c
    inner join {{ ref('class_rules') }} as r on regexp_matches(c.words, r.pattern)
),

votes as (
    select
        c.code,
        c.retailer,
        any_value(c.description) as description,
        any_value(c.brand) as brand,
        coalesce(arg_min(m.class, m.place * 100 + m.step) filter (where m.place <= 24), 'unknown') as class
    from clean as c
    left join matches as m on c.code = m.code and c.retailer = m.retailer
    group by c.code, c.retailer
),

elected as (
    -- Whoever used words no rule knows does not vote. A tie leaves the product out.
    select
        code,
        class,
        count(*) as votes
    from votes
    where class != 'unknown'
    group by code, class
    qualify rank() over (partition by code order by count(*) desc) = 1
),

settled as (
    select code, any_value(class) as class, any_value(votes) as votes
    from elected
    group by code
    having count(*) = 1
)

select
    v.code,
    arg_max(v.description, length(v.description)) as description,
    mode(v.brand) as brand,
    count(*)::usmallint as retailers,
    any_value(s.class) as class,
    any_value(s.votes)::usmallint as votes
from votes as v
left join settled as s on v.code = s.code
group by v.code
