"""
Build the analytical warehouse from the raw layer with DuckDB.

dbt-style, without dbt: each file in warehouse/models is one SELECT, named by its
filename and materialised as a view or table per its header. Tests in
warehouse/tests must return zero rows or the build fails. Queries in
warehouse/queries are run and their results exported, so the site shows SQL next
to the exact rows it produced.

Usage: python -I scripts/build_warehouse.py   (from the project root)
"""

import json
import re
import sys
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parent.parent
WH = ROOT / "warehouse"


def header(sql: str) -> dict:
    meta = {}
    for line in sql.splitlines():
        m = re.match(r"--\s*(\w+):\s*(.*)", line)
        if not m:
            break
        meta[m.group(1)] = m.group(2).strip()
    return meta


def body(sql: str) -> str:
    return "\n".join(l for l in sql.splitlines() if not re.match(r"--\s*\w+:", l)).strip()


def jsonable(v):
    if isinstance(v, Decimal):
        return str(v)
    if isinstance(v, (date, datetime)):
        return v.isoformat()
    return v


def fetch(con, sql, limit=None):
    cur = con.execute(sql)
    cols = [d[0] for d in cur.description]
    rows = cur.fetchall()
    total = len(rows)
    if limit is not None:
        rows = rows[:limit]
    return cols, [[jsonable(v) for v in r] for r in rows], total


def main():
    con = duckdb.connect()
    raw = []
    for f in sorted((WH / "raw").glob("*.json")):
        name = f.stem
        con.execute(f"CREATE TABLE {name} AS SELECT * FROM read_json('{f.as_posix()}', format = 'array')")
        n = con.execute(f"SELECT count(*) FROM {name}").fetchone()[0]
        cols = [r[0] for r in con.execute(f"DESCRIBE {name}").fetchall()]
        raw.append(dict(name=name, layer="raw", row_count=n, columns=cols))
    for f in sorted((WH / "seeds").glob("*.csv")):
        con.execute(f"CREATE TABLE {f.stem} AS SELECT * FROM read_csv('{f.as_posix()}', header = true)")
        n = con.execute(f"SELECT count(*) FROM {f.stem}").fetchone()[0]
        cols = [r[0] for r in con.execute(f"DESCRIBE {f.stem}").fetchall()]
        raw.append(dict(name=f.stem, layer="seed", row_count=n, columns=cols))

    models = []
    for f in sorted((WH / "models").glob("*.sql")):
        sql = f.read_text(encoding="utf-8")
        meta = header(sql)
        name = re.sub(r"^\d+_", "", f.stem)
        kind = "VIEW" if meta.get("materialization") == "view" else "TABLE"
        con.execute(f"CREATE OR REPLACE {kind} {name} AS {body(sql)}")
        described = con.execute(f"DESCRIBE {name}").fetchall()
        total_rows = con.execute(f"SELECT count(*) FROM {name}").fetchone()[0]
        sample_limit = 5 if meta.get("layer") == "staging" or name == "dim_date" else (10 if total_rows > 20 else None)
        cols, rows, total = fetch(con, f"SELECT * FROM {name}", sample_limit)
        models.append(dict(
            name=name, file=f"warehouse/models/{f.name}", layer=meta.get("layer"),
            materialization=meta.get("materialization"), grain=meta.get("grain"),
            description=meta.get("description"), sql=body(sql),
            columns=[dict(name=d[0], type=d[1]) for d in described],
            row_count=total, sample_columns=cols, sample_rows=rows,
        ))
        print(f"model {name}: {total} rows")

    tests, failed = [], 0
    for f in sorted((WH / "tests").glob("*.sql")):
        sql = f.read_text(encoding="utf-8")
        cols, rows, total = fetch(con, body(sql))
        tests.append(dict(name=f.stem, file=f"warehouse/tests/{f.name}", description=header(sql).get("test"),
                          sql=body(sql), failing_rows=total))
        failed += total > 0
        print(f"test {f.stem}: {'PASS' if total == 0 else f'FAIL ({total} rows)'}")
        if total:
            print("   ", cols, rows[:5])

    queries = []
    for f in sorted((WH / "queries").glob("*.sql")):
        sql = f.read_text(encoding="utf-8")
        meta = header(sql)
        cols, rows, total = fetch(con, body(sql))
        queries.append(dict(name=f.stem, file=f"warehouse/queries/{f.name}", title=meta.get("title"),
                            question=meta.get("question"), sql=body(sql), columns=cols, rows=rows))
        print(f"query {f.stem}: {total} rows")

    out = dict(engine=f"DuckDB {duckdb.__version__}", built_at=datetime.utcnow().isoformat(timespec="seconds") + "Z",
               sources=raw, models=models, tests=tests, queries=queries)
    (ROOT / "data" / "warehouse.json").write_text(json.dumps(out, indent=1, ensure_ascii=False), encoding="utf-8")
    if failed:
        print(f"{failed} data test(s) failed")
        sys.exit(1)
    print("all data tests passed")


if __name__ == "__main__":
    main()
