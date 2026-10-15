-- test: Ledger VAT reconciles to the cent with the VAT printed on each posted document, per rate
SELECT l.document_id, l.vat_rate, sum(l.vat_amount) AS ledger_vat, v.vat_amount AS printed_vat
FROM fact_ap_line l
JOIN stg_vat_summary v ON v.document_id = l.document_id AND v.vat_rate = l.vat_rate
GROUP BY l.document_id, l.vat_rate, v.vat_amount
HAVING sum(l.vat_amount) <> v.vat_amount
