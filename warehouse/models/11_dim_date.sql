-- layer: mart
-- materialization: table
-- grain: one row per calendar day
-- description: Calendar for slicing by month, quarter and Swiss VAT period (quarterly returns are the default).
SELECT
    CAST(d AS DATE)                                             AS date_day,
    year(d)                                                     AS year,
    month(d)                                                    AS month,
    quarter(d)                                                  AS quarter,
    CAST(year(d) AS VARCHAR) || '-Q' || CAST(quarter(d) AS VARCHAR) AS vat_period,
    dayofweek(d) IN (0, 6)                                      AS is_weekend
FROM generate_series(TIMESTAMP '2026-01-01', TIMESTAMP '2026-12-31', INTERVAL 1 DAY) AS t(d)
