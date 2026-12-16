-- title: Payables by queue
-- question: How much money is sitting in each queue, and why. The view a CFO checks before a payment run.
SELECT
    route,
    count(*)                                        AS documents,
    sum(total_gross_chf)                            AS gross_chf,
    string_agg(DISTINCT reasons, ' | ' ORDER BY reasons) FILTER (WHERE reasons <> '') AS reasons
FROM fact_document
GROUP BY route
ORDER BY CASE route WHEN 'approve' THEN 1 WHEN 'review' THEN 2 ELSE 3 END
