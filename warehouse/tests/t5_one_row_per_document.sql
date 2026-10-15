-- test: fact_document holds exactly one row per received document (its declared grain)
SELECT document_id, count(*) AS row_count
FROM fact_document
GROUP BY document_id
HAVING count(*) <> 1
UNION ALL
SELECT d.document_id, 0
FROM raw_document d
LEFT JOIN fact_document f ON f.document_id = d.document_id
WHERE f.document_id IS NULL
