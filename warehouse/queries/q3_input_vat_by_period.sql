-- title: Input VAT by VAT period and rate
-- question: What the finance team needs for the quarterly Swiss VAT return: reclaimable input VAT from posted documents, by period and rate. Only possible because the fact table is at line grain.
SELECT
    d.vat_period,
    l.vat_rate,
    count(DISTINCT l.document_id)                   AS documents,
    count(*)                                        AS lines,
    sum(l.net_amount_chf)                           AS net_chf,
    sum(CASE WHEN l.currency = 'CHF' THEN l.vat_amount ELSE 0 END) AS input_vat_chf
FROM fact_ap_line l
JOIN dim_date d ON d.date_day = l.date_day
GROUP BY d.vat_period, l.vat_rate
ORDER BY d.vat_period, l.vat_rate DESC
