-- title: Which bank account was on file when this document was issued?
-- question: For every document that carries an IBAN, compare it with the supplier's account history. This is the query an auditor asks for after a payment-diversion incident.
SELECT
    f.document_id,
    s_now.supplier_name,
    f.invoice_date,
    f.document_iban,
    s_then.iban                                     AS iban_on_file_that_day,
    CASE
        WHEN f.supplier_id IS NULL               THEN 'unknown supplier'
        WHEN EXISTS (SELECT 1 FROM fact_check_result c
                     WHERE c.document_id = f.document_id
                       AND c.check_id = 'iban_checksum' AND c.status = 'fail') THEN 'invalid IBAN (typing error)'
        WHEN f.document_iban = s_then.iban       THEN 'matches account on file'
        WHEN EXISTS (SELECT 1 FROM dim_supplier h
                     WHERE h.supplier_id = f.supplier_id
                       AND h.iban = f.document_iban) THEN 'matches a RETIRED account'
        ELSE 'NEVER on file'
    END                                             AS verdict
FROM fact_document f
LEFT JOIN dim_supplier s_then ON s_then.supplier_id = f.supplier_id
                             AND f.invoice_date BETWEEN s_then.valid_from AND s_then.valid_to
LEFT JOIN dim_supplier s_now  ON s_now.supplier_id = f.supplier_id AND s_now.is_current
WHERE f.document_iban IS NOT NULL
ORDER BY verdict DESC, f.invoice_date
