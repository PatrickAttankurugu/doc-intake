// Hand-laid diagrams for the data model page. Inline SVG, theme colours via Tailwind fill/stroke utilities.

/* ------------------------------------------------------------------ system architecture */

const SYSTEM = [
  {
    title: "Sources",
    zone: "outside",
    items: ["Email inbox (PDF)", "Scanner and phone photos", "eBill / QR-bill", "ERP supplier master", "Reference FX rates"],
  },
  {
    title: "Ingest and extract",
    zone: "region",
    items: ["Object storage: originals, immutable, SHA-256", "Extraction service: LLM, forced JSON schema", "Rules engine: deterministic, versioned"],
  },
  {
    title: "Operational store",
    zone: "region",
    items: ["Postgres", "raw_document, raw_extraction", "raw_check_result, raw_routing_decision", "review_action (append-only)"],
  },
  {
    title: "Warehouse",
    zone: "region",
    items: ["DuckDB here; Snowflake or BigQuery at scale", "staging views: parse raw JSON", "marts: dims and facts", "data tests gate every build"],
  },
  {
    title: "Consumers",
    zone: "outside",
    items: ["Payment run (ISO 20022 pain.001)", "Quarterly VAT return", "Audit and fraud queries", "Model evaluation set"],
  },
] as const;

export function SystemDiagram() {
  return (
    <div className="relative">
      <div className="grid gap-2 lg:grid-cols-[1fr_auto_3.4fr_auto_1fr] items-stretch">
        <Column col={SYSTEM[0]} />
        <Arrow />
        <div className="relative rounded-xl border-2 border-dashed border-accent/40 p-2 pt-7">
          <div className="absolute top-1.5 left-3 text-[11px] font-medium text-accent">Swiss or EU region · revFADP processing boundary</div>
          <div className="grid gap-2 lg:grid-cols-[1fr_auto_1fr_auto_1fr] items-stretch h-full">
            <Column col={SYSTEM[1]} />
            <Arrow />
            <Column col={SYSTEM[2]} />
            <Arrow />
            <Column col={SYSTEM[3]} />
          </div>
        </div>
        <Arrow />
        <Column col={SYSTEM[4]} />
      </div>
    </div>
  );
}

function Column({ col }: { col: (typeof SYSTEM)[number] }) {
  return (
    <div className={`rounded-lg border px-3 py-2.5 ${col.zone === "region" ? "border-line bg-card" : "border-line bg-paper"}`}>
      <div className="text-xs font-semibold uppercase tracking-wide text-muted">{col.title}</div>
      <ul className="mt-1.5 space-y-1">
        {col.items.map((i) => (
          <li key={i} className="text-[13px] leading-snug">{i}</li>
        ))}
      </ul>
    </div>
  );
}

function Arrow() {
  return (
    <div className="flex items-center justify-center text-faint text-lg leading-none py-0.5 lg:py-0" aria-hidden>
      <span className="lg:hidden">↓</span>
      <span className="hidden lg:inline">→</span>
    </div>
  );
}

/* ------------------------------------------------------------------ star schema */

type Col = { n: string; k?: "PK" | "FK" | "PK FK" };
type Box = { id: string; x: number; y: number; title: string; kind: "fact" | "dim"; cols: Col[] };

const W = 210, HEAD = 28, ROW = 19;
const boxes: Box[] = [
  { id: "dim_supplier", x: 10, y: 130, title: "dim_supplier", kind: "dim", cols: [
    { n: "supplier_sk", k: "PK" }, { n: "supplier_id" }, { n: "supplier_name" }, { n: "vat_id" }, { n: "iban" },
    { n: "valid_from" }, { n: "valid_to" }, { n: "is_current" }, { n: "change_reason" }] },
  { id: "fact_document", x: 330, y: 10, title: "fact_document", kind: "fact", cols: [
    { n: "document_id", k: "PK" }, { n: "supplier_sk", k: "FK" }, { n: "invoice_date", k: "FK" }, { n: "extraction_id" },
    { n: "rules_version" }, { n: "document_type" }, { n: "invoice_number" }, { n: "total_gross_chf" }, { n: "route" }] },
  { id: "fact_ap_line", x: 330, y: 268, title: "fact_ap_line", kind: "fact", cols: [
    { n: "document_id", k: "PK FK" }, { n: "line_no", k: "PK" }, { n: "supplier_sk", k: "FK" }, { n: "date_day", k: "FK" },
    { n: "vat_rate" }, { n: "net_amount" }, { n: "vat_amount" }, { n: "net_amount_chf" }] },
  { id: "dim_date", x: 650, y: 40, title: "dim_date", kind: "dim", cols: [
    { n: "date_day", k: "PK" }, { n: "year" }, { n: "month" }, { n: "quarter" }, { n: "vat_period" }, { n: "is_weekend" }] },
  { id: "fact_check_result", x: 650, y: 268, title: "fact_check_result", kind: "fact", cols: [
    { n: "document_id", k: "FK" }, { n: "check_id" }, { n: "rules_version" }, { n: "supplier_sk", k: "FK" },
    { n: "status" }, { n: "severity" }, { n: "detail" }] },
];

const rels: [string, string, string, string, number?][] = [
  ["dim_supplier", "supplier_sk", "fact_document", "supplier_sk"],
  ["dim_supplier", "supplier_sk", "fact_ap_line", "supplier_sk"],
  ["dim_date", "date_day", "fact_document", "invoice_date", 615],
  ["dim_date", "date_day", "fact_ap_line", "date_day", 615],
  ["fact_document", "document_id", "fact_ap_line", "document_id"],
  ["fact_document", "document_id", "fact_check_result", "document_id", 575],
];

function anchor(boxId: string, col: string) {
  const b = boxes.find((x) => x.id === boxId)!;
  const i = b.cols.findIndex((c) => c.n === col);
  return { b, y: b.y + HEAD + i * ROW + ROW / 2 };
}

export function StarSchema() {
  return (
    <div className="overflow-x-auto">
      <svg viewBox="0 0 870 470" className="min-w-[760px] w-full h-auto" role="img" aria-label="Star schema: fact_document, fact_ap_line and fact_check_result with dim_supplier and dim_date">
        {rels.map(([fb, fc, tb, tc, fixedMid], idx) => {
          const a = anchor(fb, fc), z = anchor(tb, tc);
          let d: string, x1: number, x2: number;
          if (a.b.x === z.b.x) {
            x1 = a.b.x; x2 = z.b.x;
            const out = a.b.x - 18;
            d = `M ${x1} ${a.y} H ${out} V ${z.y} H ${x2}`;
          } else {
            const leftToRight = a.b.x < z.b.x;
            x1 = leftToRight ? a.b.x + W : a.b.x;
            x2 = leftToRight ? z.b.x : z.b.x + W;
            const mid = fixedMid ?? (x1 + x2) / 2;
            d = `M ${x1} ${a.y} H ${mid} V ${z.y} H ${x2}`;
          }
          return (
            <g key={idx}>
              <path d={d} className="fill-none stroke-faint" strokeWidth={1.2} />
              <text x={x1 + (x1 < x2 ? 4 : -10)} y={a.y - 4} className="fill-muted" fontSize={10}>1</text>
              <text x={x2 + (x1 < x2 ? -12 : 4)} y={z.y - 4} className="fill-muted" fontSize={10}>N</text>
            </g>
          );
        })}
        {boxes.map((b) => (
          <g key={b.id}>
            <rect x={b.x} y={b.y} width={W} height={HEAD + b.cols.length * ROW + 6} rx={6} className="fill-card stroke-line" strokeWidth={1.2} />
            <rect x={b.x} y={b.y} width={W} height={HEAD} rx={6} className={b.kind === "fact" ? "fill-accent" : "fill-ink"} />
            <rect x={b.x} y={b.y + HEAD - 6} width={W} height={6} className={b.kind === "fact" ? "fill-accent" : "fill-ink"} />
            <text x={b.x + 10} y={b.y + 18} className="fill-white" fontSize={12.5} fontFamily="var(--font-geist-mono)" fontWeight={600}>{b.title}</text>
            <text x={b.x + W - 10} y={b.y + 18} textAnchor="end" className="fill-white" fontSize={10} opacity={0.8}>{b.kind}</text>
            {b.cols.map((c, i) => (
              <g key={c.n}>
                <text x={b.x + 10} y={b.y + HEAD + i * ROW + 14} className="fill-ink" fontSize={11.5} fontFamily="var(--font-geist-mono)">{c.n}</text>
                {c.k && <text x={b.x + W - 10} y={b.y + HEAD + i * ROW + 14} textAnchor="end" className={c.k.includes("PK") ? "fill-review" : "fill-faint"} fontSize={9.5} fontWeight={600}>{c.k}</text>}
              </g>
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ lineage */

// Each model with the tables it reads, in build order. Mirrors the FROM/JOIN clauses in warehouse/models.
const DEPS: { model: string; layer: "staging" | "dim" | "fact"; from: string[] }[] = [
  { model: "stg_extraction", layer: "staging", from: ["raw_extraction"] },
  { model: "stg_extraction_line", layer: "staging", from: ["stg_extraction"] },
  { model: "stg_vat_summary", layer: "staging", from: ["stg_extraction"] },
  { model: "dim_supplier", layer: "dim", from: ["raw_erp_supplier"] },
  { model: "dim_date", layer: "dim", from: ["generated calendar"] },
  { model: "fact_document", layer: "fact", from: ["raw_routing_decision", "raw_document", "stg_extraction", "dim_supplier", "ref_fx_rate"] },
  { model: "fact_ap_line", layer: "fact", from: ["stg_extraction_line", "stg_vat_summary", "stg_extraction", "fact_document", "ref_fx_rate"] },
  { model: "fact_check_result", layer: "fact", from: ["raw_check_result", "fact_document"] },
];

const CHIP: Record<string, string> = {
  raw: "bg-paper border-line text-muted",
  staging: "bg-card border-line text-ink",
  dim: "bg-ink text-white border-ink",
  fact: "bg-accent text-white border-accent",
};
const kindOf = (name: string) =>
  name.startsWith("stg_") ? "staging" : name.startsWith("dim_") ? "dim" : name.startsWith("fact_") ? "fact" : "raw";

export function Lineage() {
  return (
    <div>
      <ol className="divide-y divide-line">
        {DEPS.map((d, i) => (
          <li key={d.model} className="grid gap-2 py-2.5 sm:grid-cols-[28px_190px_24px_1fr] sm:items-center">
            <span className="hidden sm:block text-[11px] text-faint num">{String(i + 1).padStart(2, "0")}</span>
            <span className={`justify-self-start rounded border px-2 py-0.5 font-mono text-xs ${CHIP[d.layer]}`}>{d.model}</span>
            <span className="hidden sm:block text-faint text-center" aria-hidden>←</span>
            <span className="flex flex-wrap gap-1.5">
              <span className="sm:hidden text-xs text-faint">reads</span>
              {d.from.map((f) => (
                <span key={f} className={`rounded border px-1.5 py-0.5 font-mono text-[11px] ${CHIP[kindOf(f)]}`}>{f}</span>
              ))}
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-muted">
        {(["raw", "staging", "dim", "fact"] as const).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`inline-block size-3 rounded border ${CHIP[k]}`} /> {k === "raw" ? "raw / seed" : k === "dim" ? "dimension" : k}
          </span>
        ))}
      </div>
    </div>
  );
}
