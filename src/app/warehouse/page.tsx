import Link from "next/link";
import { Card, SectionTitle } from "@/components/ui";
import { ResultTable, Sql } from "@/components/sql";
import { testsPassed, warehouse } from "@/lib/warehouse";

export const metadata = { title: "Warehouse · Intake" };

const LAYER_STYLE = {
  staging: "bg-ink/5 text-muted",
  mart: "bg-accent/10 text-accent",
} as const;

// Per query: the column that answers the question (shown first) and a one-line reason it matters.
const QUERY_VIEW: Record<string, { answer?: string; why: string }> = {
  q1_bank_account_point_in_time: {
    answer: "verdict",
    why: "The auditor's question after a payment-diversion incident. Answerable only because supplier history is kept.",
  },
  q2_duplicate_candidates: { answer: "match_rule", why: "Same supplier, same number, or same amount within 14 days." },
  q3_input_vat_by_period: { why: "Reclaimable input VAT for the Swiss VAT return. Needs line grain." },
  q4_exposure_by_queue: { answer: "route", why: "Money in each queue, and why. Checked before a payment run." },
};

const GOOD = new Set(["matches account on file", "approve"]);

function answerTone(answer?: string) {
  return (column: string, value: unknown) => {
    if (!answer || column !== answer) return "";
    if (GOOD.has(String(value))) return "font-medium text-approve";
    if (value === "review") return "font-medium text-review";
    return "font-medium text-hold";
  };
}

function answerFirst(columns: string[], rows: (string | number | boolean | null)[][], answer?: string) {
  const i = answer ? columns.indexOf(answer) : -1;
  if (i <= 0) return { columns, rows };
  const move = <T,>(a: T[]) => [a[i], ...a.slice(0, i), ...a.slice(i + 1)];
  return { columns: move(columns), rows: rows.map(move) };
}

export default function WarehousePage() {
  const marts = warehouse.models.filter((m) => m.layer === "mart");
  const staging = warehouse.models.filter((m) => m.layer === "staging");
  return (
    <div className="space-y-12">
      <section className="max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight">Warehouse</h1>
        <p className="mt-2 text-muted leading-relaxed">
          Raw records in, analytical tables out, built from versioned SQL in {warehouse.engine}. The build fails if any
          data test fails.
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

      <section id="queries" className="scroll-mt-6 space-y-10">
        <SectionTitle>Business questions</SectionTitle>
        {warehouse.queries.map((q) => {
          const view = QUERY_VIEW[q.name];
          const t = answerFirst(q.columns, q.rows, view?.answer);
          return (
            <div key={q.name} className="min-w-0">
              <h3 className="font-medium">{q.title}</h3>
              <p className="text-sm text-muted mt-0.5 mb-3">{view?.why ?? q.question}</p>
              <ResultTable columns={t.columns} rows={t.rows} tone={answerTone(view?.answer)} />
              <details className="mt-2">
                <summary className="cursor-pointer text-sm text-accent">Show SQL</summary>
                <div className="mt-2"><Sql code={q.sql} /></div>
              </details>
            </div>
          );
        })}
      </section>

      <section id="tests" className="scroll-mt-6">
        <SectionTitle sub="Each test is a query that must return zero rows.">Data tests</SectionTitle>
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

      <section id="models" className="scroll-mt-6">
        <SectionTitle sub="Built in dependency order. Open a model for its SQL and rows.">Models</SectionTitle>
        <Card>
          <ul className="divide-y divide-line">
            {[...marts, ...staging].map((m) => (
              <li key={m.name} className="px-4 py-3">
                <details>
                  <summary className="cursor-pointer list-none flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className="font-mono font-semibold">{m.name}</span>
                    <span className={`text-[11px] rounded px-1.5 py-0.5 ${LAYER_STYLE[m.layer]}`}>{m.layer} · {m.materialization}</span>
                    <span className="text-muted">{m.grain}</span>
                    <span className="ml-auto text-xs text-faint">{m.row_count} rows</span>
                  </summary>
                  <p className="text-sm text-muted mt-2 leading-relaxed">{m.description}</p>
                  <div className="mt-3"><Sql code={m.sql} /></div>
                  <div className="mt-3">
                    <ResultTable
                      columns={m.sample_columns.filter((c) => !c.endsWith("_json"))}
                      rows={m.sample_rows.map((r) => r.filter((_, i) => !m.sample_columns[i].endsWith("_json")))}
                      caption={m.sample_rows.length < m.row_count ? `First ${m.sample_rows.length} of ${m.row_count} rows` : `All ${m.row_count} rows`}
                    />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </Card>
        <p className="text-xs text-faint mt-3">
          Sources:{" "}
          {warehouse.sources.map((s, i) => (
            <span key={s.name}>
              <span className="font-mono">{s.name}</span> ({s.row_count}){i < warehouse.sources.length - 1 ? ", " : ""}
            </span>
          ))}
          . Built {warehouse.built_at.replace("T", " ").replace("Z", " UTC")}.
        </p>
      </section>
    </div>
  );
}
