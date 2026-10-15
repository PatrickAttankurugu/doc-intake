-- test: Posted lines tie back to each document's printed total (net + VAT = gross), within 1 cent
SELECT f.document_id, f.total_gross, sum(l.net_amount + l.vat_amount) AS ledger_gross
FROM fact_document f
JOIN fact_ap_line l ON l.document_id = f.document_id
WHERE f.route = 'approve'
GROUP BY f.document_id, f.total_gross
HAVING abs(sum(l.net_amount + l.vat_amount) - f.total_gross) > 0.01
