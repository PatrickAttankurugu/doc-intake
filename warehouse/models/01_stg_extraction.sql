-- layer: staging
-- materialization: view
-- grain: one row per model extraction of a document
-- description: Parses the model's raw JSON (kept unchanged in raw_extraction) into typed columns. Money as DECIMAL, never floating point.
SELECT
    x.extraction_id,
    x.document_id,
    x.model,
    x.prompt_version,
    x.extracted_at::TIMESTAMP                                   AS extracted_at,
    j ->> '$.document_type'                                     AS document_type,
    j ->> '$.supplier_name'                                     AS supplier_name,
    j ->> '$.supplier_vat_id'                                   AS supplier_vat_id,
    j ->> '$.invoice_number'                                    AS invoice_number,
    TRY_CAST(j ->> '$.invoice_date' AS DATE)                    AS invoice_date,
    TRY_CAST(j ->> '$.due_date' AS DATE)                        AS due_date,
    j ->> '$.currency'                                          AS currency,
    (j ->> '$.prices_include_vat')::BOOLEAN                     AS prices_include_vat,
    (j ->> '$.reverse_charge')::BOOLEAN                         AS reverse_charge,
    TRY_CAST(j ->> '$.subtotal_net' AS DECIMAL(18, 2))          AS subtotal_net,
    TRY_CAST(j ->> '$.total_vat' AS DECIMAL(18, 2))             AS total_vat,
    TRY_CAST(j ->> '$.total_gross' AS DECIMAL(18, 2))           AS total_gross,
    replace(upper(j ->> '$.iban'), ' ', '')                     AS iban,
    j ->> '$.payment_reference'                                 AS payment_reference,
    j ->> '$.related_document'                                  AS related_document,
    j -> '$.lines'                                              AS lines_json,
    j -> '$.vat_summary'                                        AS vat_summary_json
FROM (
    SELECT *, raw_response::JSON AS j
    FROM raw_extraction
    WHERE parse_error IS NULL
) x
