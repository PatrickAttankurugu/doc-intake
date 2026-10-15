-- layer: mart
-- materialization: table
-- grain: one row per version of a supplier record (slowly changing dimension, type 2)
-- description: A bank change closes the old row and opens a new one. supplier_sk identifies one version; supplier_id identifies the supplier across versions.
SELECT
    CAST(supplier_sk AS INTEGER)                                AS supplier_sk,
    supplier_id,
    name                                                        AS supplier_name,
    vat_id,
    iban,
    country,
    CAST(valid_from AS DATE)                                    AS valid_from,
    COALESCE(CAST(valid_to AS DATE), DATE '9999-12-31')         AS valid_to,
    is_current,
    change_reason
FROM raw_erp_supplier
