{# One day per quarter, and the last one. Descriptions hardly change and reading them all takes hours. #}
{% macro days_to_read() %}
{%- if execute -%}
    {%- set found = run_query(
        "select max(day) as day from " ~ ref('stg_banners') ~ " group by date_trunc('quarter', day) order by 1"
    ) -%}
    {%- for day in found.columns[0].values() -%}
        date '{{ day }}'{{ ', ' if not loop.last }}
    {%- endfor -%}
{%- else -%}
    date '2024-08-21'
{%- endif -%}
{% endmacro %}
