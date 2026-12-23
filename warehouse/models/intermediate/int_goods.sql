-- Which barcodes are one of the goods whose average price INDEC publishes.
with named as (
    select
        p.code,
        p.retailers,
        p.description,
        strip_accents(upper(p.description)) as words,
        s.unit,
        s.amount,
        try_cast(regexp_extract(
            strip_accents(upper(p.description)), '(\d+) ?(?:UN\w*|U|UD|CU|HUEVOS)\b', 1
        ) as double) as units
    from {{ ref('int_products') }} as p
    left join {{ ref('int_sizes') }} as s on p.code = s.code
)

select
    g.good,
    n.code,
    n.description,
    n.retailers,
    case when g.unit = 'u' then n.units else n.amount end as amount,
    -- To the size of INDEC, unless the package itself is the unit.
    case when g.by_size then g.amount / case when g.unit = 'u' then n.units else n.amount end else 1 end as factor
from named as n
inner join {{ ref('goods') }} as g
    on regexp_matches(n.words, g.words)
    and regexp_matches(n.words, g.also)
    and not regexp_matches(n.words, g.never)
    and case when g.unit = 'u' then n.units else n.amount end between g.lowest and g.highest
    and (g.unit = 'u' or g.unit = n.unit or g.good = 'yogurt')
