-- layer: mart
-- materialization: table
-- grain: one row per rule evaluated on one extraction
-- description: Every rule outcome, kept as data. Answers "which checks fail most, for which suppliers and channels" and proves what the rules saw when a document was routed.
SELECT
    f.document_id,
    c.extraction_id,
    c.rules_version,
    f.supplier_sk,
    f.channel,
    c.check_id,
    c.status,
    c.severity,
    c.detail
FROM raw_check_result c
JOIN fact_document f ON f.extraction_id = c.extraction_id
