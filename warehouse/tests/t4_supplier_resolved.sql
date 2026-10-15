-- test: Every document from a known supplier resolves to the supplier version valid on its date
SELECT document_id, supplier_id, invoice_date
FROM fact_document
WHERE supplier_id IS NOT NULL AND supplier_sk IS NULL
