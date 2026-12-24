{% test positive(model, column_name) %}
select {{ column_name }} from {{ model }} where {{ column_name }} <= 0
{% endtest %}

{% test unique_together(model, columns) %}
select {{ columns | join(', ') }}, count(*) as times
from {{ model }}
group by {{ columns | join(', ') }}
having count(*) > 1
{% endtest %}

{# No day may have more than this share of rows without a value. #}
{% test rarely_null(model, column_name, allowed) %}
select day, avg(({{ column_name }} is null)::int) as missing
from {{ model }}
group by day
having avg(({{ column_name }} is null)::int) > {{ allowed }}
{% endtest %}
