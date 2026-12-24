{# Kilometres between two points a few degrees apart. Flat, which is plenty inside one region. #}
{% macro km_between(lat, lng, to_lat, to_lng) %}
111.2 * sqrt(power({{ lat }} - ({{ to_lat }}), 2) + power(({{ lng }} - ({{ to_lng }})) * cos(radians({{ to_lat }})), 2))
{%- endmacro %}
