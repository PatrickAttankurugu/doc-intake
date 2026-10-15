-- title: Possible duplicate payments
-- question: Documents from the same supplier with the same number, or the same amount within 14 days. The same rule the pipeline applies, expressed as a set-based query over the whole history.
SELECT
    later.document_id                               AS document_id,
    earlier.document_id                             AS earlier_document,
    later.supplier_id,
    later.document_type,
    later.invoice_number,
    later.total_gross,
    CASE WHEN later.invoice_number = earlier.invoice_number THEN 'same number'
         ELSE 'same amount within 14 days' END      AS match_rule
FROM fact_document later
JOIN fact_document earlier
  ON earlier.supplier_id = later.supplier_id
 AND earlier.received_at < later.received_at
 AND earlier.document_type <> 'credit_note'
 AND later.document_type <> 'credit_note'
 AND (earlier.invoice_number = later.invoice_number
      OR (earlier.total_gross = later.total_gross
          AND abs(date_diff('day', earlier.invoice_date, later.invoice_date)) <= 14))
ORDER BY later.received_at
