{{ config(
    materialized='incremental',
    incremental_strategy='microbatch',
    event_time='day',
    batch_size='day',
    begin='2024-08-21',
    lookback=0
) }}
-- depends_on: {{ ref('int_shelf') }}
-- Which edition of each day is behind the shelf. The daily run compares it with the saved one, so a day
-- that the source corrected is built again.
select day, edition from {{ ref('stg_days') }}
