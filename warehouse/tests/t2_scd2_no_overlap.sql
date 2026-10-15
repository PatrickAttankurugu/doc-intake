-- test: No supplier has two versions valid on the same day (SCD type 2 integrity)
SELECT a.supplier_id, a.supplier_sk, b.supplier_sk AS overlapping_sk
FROM dim_supplier a
JOIN dim_supplier b
  ON a.supplier_id = b.supplier_id
 AND a.supplier_sk < b.supplier_sk
 AND a.valid_from <= b.valid_to
 AND b.valid_from <= a.valid_to
