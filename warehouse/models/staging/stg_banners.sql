select
    date as day,
    id_comercio as retailer,
    id_comercio || '-' || id_bandera as banner,
    trim(comercio_bandera_nombre) as name,
    trim(comercio_razon_social) as company
from read_parquet('{{ var("raw") }}/date=*/comercio.parquet', hive_partitioning = true)
qualify row_number() over (partition by date, id_comercio, id_bandera order by comercio_ultima_actualizacion desc) = 1
