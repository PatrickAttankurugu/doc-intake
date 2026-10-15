import Link from "next/link";
import { Lineage, StarSchema, SystemDiagram } from "@/components/diagrams";
import { Card, SectionTitle } from "@/components/ui";
import { testsPassed, warehouse } from "@/lib/warehouse";

export const metadata = { title: "Data model · Intake" };

const OPERATIONAL = [
  {
    name: "raw_document",
    grain: "one row per file received",
    keys: "PK document_id; source_sha256 unique",
    note: "The original lives in object storage under its SHA-256; this row points to it. Never updated.",
  },
  {
    name: "raw_extraction",
    grain: "one row per (document, model, prompt version)",
    keys: "PK extraction_id; FK document_id",
    note: "Exact model text kept as received. Re-extraction with a new model adds rows, never replaces them.",
  },
  {
    name: "raw_check_result",
    grain: "one row per rule evaluated on one extraction",
    keys: "FK extraction_id; rules_version",
    note: "What the rules saw at decision time, with the version of the rules that ran.",
  },
  {
    name: "raw_routing_decision",
    grain: "one row per document decision",
    keys: "FK document_id, extraction_id",
    note: "Route, reasons, supplier matched and rules version. The decision that the payment run reads.",
  },
  {
    name: "review_action",
    grain: "one row per human action on a document",
    keys: "PK action_id; FK document_id",
    note: "Append-only: corrections, rejections, verified bank changes, voids. A correction is a new version of a field, never an overwrite. Try it on any held or review document; the demo keeps actions in your browser only.",
  },
];

export default function DataModelPage() {
  const tables = [...warehouse.models].sort((a, b) => (a.layer === b.layer ? 0 : a.layer === "mart" ? -1 : 1));
  return (
    <div className="space-y-12">
      <section className="max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight">Data model</h1>
        <p className="mt-2 text-muted leading-relaxed">
          An append-only operational store records what happened. A star schema reshapes it for questions. Every table
          below was built; the <Link href="/warehouse" className="text-accent underline">warehouse</Link> shows the SQL and rows.
        </p>
      </section>

      <section>
        <SectionTitle sub="Document content stays inside one Swiss or EU region.">
          System
        </SectionTitle>
        <SystemDiagram />
      </section>

      <section>
        <SectionTitle sub="Three fact tables, two conformed dimensions.">
          Warehouse star schema
        </SectionTitle>
        <Card className="p-3 sm:p-4">
          <StarSchema />
        </Card>
        <div className="grid gap-3 mt-3 md:grid-cols-3 text-sm">
          <Card className="p-3">
            <div className="font-medium">Why line grain</div>
            <p className="text-muted mt-1 leading-relaxed">VAT is set per line. Lines roll up; totals never split down.</p>
          </Card>
          <Card className="p-3">
            <div className="font-medium">Why a type 2 supplier</div>
            <p className="text-muted mt-1 leading-relaxed">Answers &ldquo;which account was on file when we paid?&rdquo;</p>
          </Card>
          <Card className="p-3">
            <div className="font-medium">Why keep check results</div>
            <p className="text-muted mt-1 leading-relaxed">Failure rates by supplier or channel show where to look.</p>
          </Card>
        </div>
      </section>

      <section>
        <SectionTitle sub={`Build order. ${testsPassed} of ${warehouse.tests.length} data tests pass.`}>
          Lineage
        </SectionTitle>
        <Card className="p-3 sm:p-4">
          <Lineage />
        </Card>
      </section>

      <section>
        <SectionTitle sub="Append-only. Open a table for its keys and purpose.">Operational tables</SectionTitle>
        <Card>
          <ul className="divide-y divide-line">
            {OPERATIONAL.map((t) => (
              <li key={t.name} className="px-4 py-3 text-sm">
                <details>
                  <summary className="cursor-pointer list-none grid gap-1 md:grid-cols-[200px_1fr] md:gap-6">
                    <span className="font-mono text-xs font-semibold pt-0.5">{t.name}</span>
                    <span><span className="text-muted">Grain:</span> {t.grain}</span>
                  </summary>
                  <div className="md:pl-[224px] mt-1">
                    <div className="text-faint text-xs">{t.keys}</div>
                    <p className="text-muted mt-0.5 leading-relaxed">{t.note}</p>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <details className="group">
        <summary className="cursor-pointer list-none">
          <span className="text-base font-semibold tracking-tight">Warehouse catalogue</span>{" "}
          <span className="text-sm text-accent">(show every column and type)</span>
        </summary>
        <div className="grid gap-3 md:grid-cols-2 mt-3">
          {tables.map((m) => (
            <Card key={m.name} className="p-4">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-mono text-sm font-semibold">{m.name}</span>
                <span className="text-[11px] text-faint">{m.layer} · {m.materialization} · {m.row_count} rows</span>
              </div>
              <p className="text-sm mt-1"><span className="text-muted">Grain:</span> {m.grain}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {m.columns.map((c) => (
                  <span key={c.name} className="rounded border border-line bg-paper px-1.5 py-0.5 text-[11px] font-mono" title={c.type}>
                    {c.name} <span className="text-faint">{c.type.toLowerCase().replace("decimal", "dec")}</span>
                  </span>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </details>
    </div>
  );
}
