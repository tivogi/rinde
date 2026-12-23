{# A manufacturer's barcode: digits, a right check digit, and not one of the shop's own (they start with 2). #}
{% macro is_barcode(code) %}
(
    regexp_full_match({{ code }}, '\d{8}|\d{12,14}')
    and not starts_with(lpad({{ code }}, 14, '0'), '02')
    and not starts_with({{ code }}, '00000')
    and (
        {% for i in range(1, 14) -%}
        {{ 3 if i % 2 else 1 }} * cast(substr(lpad({{ code }}, 14, '0'), {{ i }}, 1) as integer) +
        {% endfor -%}
        cast(right({{ code }}, 1) as integer)
    ) % 10 = 0
)
{% endmacro %}
