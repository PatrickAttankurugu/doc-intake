-- layer: staging
-- materialization: view
-- grain: one row per VAT rate printed in the document's totals block
-- description: The VAT the supplier actually charged, per rate. The ledger allocates from these printed amounts so totals reconcile to the cent.
SELECT
    e.extraction_id,
    e.document_id,
    TRY_CAST(e.vat_summary_json -> ('$[' || i || ']') ->> '$.rate' AS DECIMAL(5, 2))        AS vat_rate,
    TRY_CAST(e.vat_summary_json -> ('$[' || i || ']') ->> '$.base' AS DECIMAL(18, 2))       AS base,
    TRY_CAST(e.vat_summary_json -> ('$[' || i || ']') ->> '$.vat_amount' AS DECIMAL(18, 2)) AS vat_amount
FROM stg_extraction e
CROSS JOIN LATERAL (SELECT unnest(range(json_array_length(e.vat_summary_json)::BIGINT)) AS i) n
