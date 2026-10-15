-- layer: staging
-- materialization: view
-- grain: one row per line item as printed on the document
-- description: Unnests the line items. line_amount is the amount exactly as printed (it includes VAT on till receipts).
SELECT
    e.extraction_id,
    e.document_id,
    CAST(i + 1 AS INTEGER)                                                  AS line_no,
    e.lines_json -> ('$[' || i || ']') ->> '$.description'                  AS description,
    TRY_CAST(e.lines_json -> ('$[' || i || ']') ->> '$.quantity' AS DECIMAL(18, 3))    AS quantity,
    TRY_CAST(e.lines_json -> ('$[' || i || ']') ->> '$.unit_price' AS DECIMAL(18, 2))  AS unit_price,
    TRY_CAST(e.lines_json -> ('$[' || i || ']') ->> '$.vat_rate' AS DECIMAL(5, 2))     AS vat_rate,
    TRY_CAST(e.lines_json -> ('$[' || i || ']') ->> '$.line_amount' AS DECIMAL(18, 2)) AS line_amount
FROM stg_extraction e
CROSS JOIN LATERAL (SELECT unnest(range(json_array_length(e.lines_json)::BIGINT)) AS i) n
