-- The saved days, and the edition of each one: the source sometimes publishes a day again, corrected.
select
    day::date as day,
    published as edition
from read_json('{{ var("raw") }}/date=*/manifest.json',
    columns = {day: 'varchar', published: 'varchar'}, hive_partitioning = false)
