-- layer: mart
-- materialization: table
-- grain: one row per received document, whatever its route
-- description: Header facts plus the routing decision. The supplier key is resolved point-in-time: the supplier version that was valid on the document date.
SELECT
    r.document_id,
    r.extraction_id,
    r.rules_version,
    CAST(d.received_at AS TIMESTAMP)                            AS received_at,
    d.channel,
    d.source_sha256,
    e.document_type,
    e.invoice_number,
    e.invoice_date,
    e.due_date,
    s.supplier_sk,
    r.supplier_id,
    e.currency,
    e.total_gross,
    CAST(e.total_gross * fx.chf_per_unit AS DECIMAL(18, 2))     AS total_gross_chf,
    e.iban                                                      AS document_iban,
    r.route,
    r.reasons
FROM raw_routing_decision r
JOIN raw_document d        ON d.document_id = r.document_id
JOIN stg_extraction e      ON e.extraction_id = r.extraction_id
LEFT JOIN dim_supplier s   ON s.supplier_id = r.supplier_id
                          AND e.invoice_date BETWEEN s.valid_from AND s.valid_to
LEFT JOIN ref_fx_rate fx   ON fx.currency = e.currency
ORDER BY d.received_at
