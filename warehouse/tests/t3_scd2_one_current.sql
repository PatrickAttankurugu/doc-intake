-- test: Every supplier has exactly one current version
SELECT supplier_id, count(*) FILTER (WHERE is_current) AS current_versions
FROM dim_supplier
GROUP BY supplier_id
HAVING count(*) FILTER (WHERE is_current) <> 1
