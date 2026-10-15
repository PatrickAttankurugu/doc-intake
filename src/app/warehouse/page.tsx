import Link from "next/link";
import { Card, SectionTitle } from "@/components/ui";
import { ResultTable, Sql } from "@/components/sql";
import { testsPassed, warehouse } from "@/lib/warehouse";

export const metadata = { title: "Warehouse · Intake" };

const LAYER_STYLE = {
  staging: "bg-ink/5 text-muted",
  mart: "bg-accent/10 text-accent",
} as const;

export default function WarehousePage() {
  const marts = warehouse.models.filter((m) => m.layer === "mart");
  const staging = warehouse.models.filter((m) => m.layer === "staging");
  return (
    <div className="space-y-12">
      <section className="max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight">Warehouse</h1>
        <p className="mt-2 text-muted leading-relaxed">
          The pipeline lands raw records. A separate build turns them into analytical tables with versioned SQL: staging
          views that parse the stored model output, then dimension and fact tables. Everything below was produced by
          running these exact files in {warehouse.engine} (built {warehouse.built_at.replace("T", " ").replace("Z", " UTC")}).
          The build fails if any data test returns a row.
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-xs">
          <a href="#queries" className="rounded-full border border-line bg-card px-3 py-1 hover:border-faint">Business questions ({warehouse.queries.length})</a>
          <a href="#tests" className="rounded-full border border-line bg-card px-3 py-1 hover:border-faint">
            Data tests: <span className="text-approve font-medium">{testsPassed}/{warehouse.tests.length} passing</span>
          </a>
          <a href="#models" className="rounded-full border border-line bg-card px-3 py-1 hover:border-faint">Models ({warehouse.models.length})</a>
          <Link href="/data-model" className="rounded-full border border-line bg-card px-3 py-1 hover:border-faint">Data model diagram →</Link>
        </div>
      </section>

      <section id="queries" className="scroll-mt-6 space-y-8">
        <SectionTitle sub="Questions a finance team or an auditor asks, answered from the marts. SQL and the rows it returned.">
          Business questions
        </SectionTitle>
        {warehouse.queries.map((q) => (
          <div key={q.name} className="grid gap-3 lg:grid-cols-2 lg:gap-5">
            <div className="min-w-0">
              <h3 className="font-medium">{q.title}</h3>
              <p className="text-sm text-muted mt-1 mb-3 leading-relaxed">{q.question}</p>
              <Sql code={q.sql} />
            </div>
            <div className="min-w-0 lg:pt-1">
              <div className="text-xs text-muted mb-1.5 font-mono">{q.rows.length} row{q.rows.length === 1 ? "" : "s"}</div>
              <ResultTable columns={q.columns} rows={q.rows} />
            </div>
          </div>
        ))}
      </section>

      <section id="tests" className="scroll-mt-6">
        <SectionTitle sub="Each test is a query that must return zero rows. One of them was verified by breaking the VAT allocation on purpose: it failed on the exact cent.">
          Data tests
        </SectionTitle>
        <Card>
          <ul className="divide-y divide-line">
            {warehouse.tests.map((t) => (
              <li key={t.name} className="px-4 py-3">
                <details>
                  <summary className="cursor-pointer flex items-start gap-3 text-sm list-none">
                    <span className={`font-semibold ${t.failing_rows === 0 ? "text-approve" : "text-hold"}`}>{t.failing_rows === 0 ? "✓" : "✕"}</span>
                    <span className="flex-1">{t.description}</span>
                    <span className="text-xs text-accent shrink-0">SQL</span>
                  </summary>
                  <div className="mt-3"><Sql code={t.sql} /></div>
                </details>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <section id="models" className="scroll-mt-6 space-y-6">
        <SectionTitle sub="Built in dependency order. Staging is views over raw data; marts are tables. Click a model to see its SQL.">
          Models
        </SectionTitle>
        <div className="text-sm text-muted">
          Sources:{" "}
          {warehouse.sources.map((s, i) => (
            <span key={s.name}>
              <span className="font-mono text-xs text-ink">{s.name}</span> ({s.row_count}){i < warehouse.sources.length - 1 ? ", " : ""}
            </span>
          ))}
        </div>
        {[...marts, ...staging].map((m) => (
          <Card key={m.name} className="p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-mono text-sm font-semibold">{m.name}</h3>
              <span className={`text-[11px] rounded px-1.5 py-0.5 ${LAYER_STYLE[m.layer]}`}>{m.layer} · {m.materialization}</span>
              <span className="text-xs text-faint">{m.row_count} rows</span>
            </div>
            <p className="text-sm mt-1.5"><span className="text-muted">Grain:</span> {m.grain}</p>
            <p className="text-sm text-muted mt-1 leading-relaxed">{m.description}</p>
            <details className="mt-3">
              <summary className="cursor-pointer text-sm text-accent">SQL ({m.file})</summary>
              <div className="mt-2"><Sql code={m.sql} /></div>
            </details>
            <div className="mt-3">
              <ResultTable
                columns={m.sample_columns.filter((c) => !c.endsWith("_json"))}
                rows={m.sample_rows.map((r) => r.filter((_, i) => !m.sample_columns[i].endsWith("_json")))}
                caption={m.sample_rows.length < m.row_count ? `First ${m.sample_rows.length} of ${m.row_count} rows` : `All ${m.row_count} rows`}
              />
            </div>
          </Card>
        ))}
      </section>
    </div>
  );
}
