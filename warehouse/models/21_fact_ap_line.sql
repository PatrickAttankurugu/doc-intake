-- layer: mart
-- materialization: table
-- grain: one row per line item of a document that passed every check (route = approve)
-- description: VAT is printed per rate, not per line. Each rate's printed VAT is allocated across its lines by amount, with the rounding remainder on the last line, so line VAT sums to exactly what was invoiced.
WITH posted_lines AS (
    SELECT
        l.document_id,
        l.line_no,
        l.description,
        f.supplier_sk,
        f.invoice_date,
        f.currency,
        e.prices_include_vat,
        CASE WHEN e.reverse_charge THEN 0 ELSE COALESCE(l.vat_rate, 0) END AS vat_rate,
        l.line_amount
    FROM stg_extraction_line l
    JOIN fact_document f  ON f.extraction_id = l.extraction_id AND f.route = 'approve'
    JOIN stg_extraction e ON e.extraction_id = l.extraction_id
),
with_rate_totals AS (
    SELECT
        p.*,
        SUM(p.line_amount) OVER w AS rate_base,
        ROW_NUMBER() OVER (PARTITION BY p.document_id, p.vat_rate ORDER BY p.line_no DESC) AS rn_from_last,
        COALESCE(v.vat_amount, ROUND(SUM(p.line_amount) OVER w * p.vat_rate / 100, 2)) AS rate_vat
    FROM posted_lines p
    LEFT JOIN stg_vat_summary v ON v.document_id = p.document_id AND v.vat_rate = p.vat_rate
    WINDOW w AS (PARTITION BY p.document_id, p.vat_rate)
),
shares AS (
    SELECT *,
        CASE WHEN rate_base = 0 THEN 0
             ELSE ROUND(rate_vat * line_amount / rate_base, 2) END AS proportional_vat
    FROM with_rate_totals
),
allocated AS (
    SELECT *,
        CASE WHEN rn_from_last = 1
             THEN rate_vat - (SUM(proportional_vat) OVER (PARTITION BY document_id, vat_rate) - proportional_vat)
             ELSE proportional_vat END AS vat_amount
    FROM shares
)
SELECT
    a.document_id,
    a.line_no,
    a.supplier_sk,
    a.invoice_date AS date_day,
    a.description,
    a.vat_rate,
    a.currency,
    CAST(CASE WHEN a.prices_include_vat THEN a.line_amount - a.vat_amount ELSE a.line_amount END AS DECIMAL(18, 2)) AS net_amount,
    CAST(a.vat_amount AS DECIMAL(18, 2)) AS vat_amount,
    CAST((CASE WHEN a.prices_include_vat THEN a.line_amount - a.vat_amount ELSE a.line_amount END) * fx.chf_per_unit AS DECIMAL(18, 2)) AS net_amount_chf
FROM allocated a
LEFT JOIN ref_fx_rate fx ON fx.currency = a.currency
ORDER BY a.document_id, a.line_no
