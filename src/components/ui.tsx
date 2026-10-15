import type { CheckResult, Route } from "@/lib/types";

export const ROUTE_LABEL: Record<Route, string> = {
  approve: "Ready to post",
  review: "Needs review",
  hold: "Payment hold",
};

const ROUTE_STYLE: Record<Route, string> = {
  approve: "bg-approve-bg text-approve",
  review: "bg-review-bg text-review",
  hold: "bg-hold-bg text-hold",
};

export function RouteBadge({ route, size = "sm" }: { route: Route; size?: "sm" | "lg" }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap ${ROUTE_STYLE[route]} ${
        size === "lg" ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-xs"
      }`}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {ROUTE_LABEL[route]}
    </span>
  );
}

const CHECK_STYLE: Record<CheckResult["status"], { mark: string; cls: string; label: string }> = {
  pass: { mark: "✓", cls: "text-approve", label: "passed" },
  fail: { mark: "✕", cls: "text-hold", label: "failed" },
  warn: { mark: "!", cls: "text-review", label: "note" },
  skip: { mark: "–", cls: "text-faint", label: "not applicable" },
};

export function CheckRow({ c }: { c: CheckResult }) {
  const s = CHECK_STYLE[c.status];
  const failCls = c.status === "fail" ? (c.severity === "hold" ? "bg-hold-bg/60" : "bg-review-bg/60") : "";
  return (
    <li className={`flex gap-3 px-4 py-3 ${failCls}`}>
      <span className={`mt-0.5 w-4 shrink-0 text-center font-semibold ${s.cls}`} aria-label={s.label}>
        {s.mark}
      </span>
      <div className="min-w-0">
        <div className="text-sm font-medium flex flex-wrap items-center gap-2">
          {c.label}
          {c.status === "fail" && (
            <span className={`text-[11px] uppercase tracking-wide ${c.severity === "hold" ? "text-hold" : "text-review"}`}>
              {c.severity === "hold" ? "blocks payment" : "needs a person"}
            </span>
          )}
        </div>
        <p className={`text-sm mt-0.5 ${c.status === "skip" ? "text-faint" : "text-muted"}`}>{c.detail}</p>
      </div>
    </li>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-lg border border-line bg-card ${className}`}>{children}</section>;
}

export function SectionTitle({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="mb-3">
      <h2 className="text-base font-semibold tracking-tight">{children}</h2>
      {sub && <p className="text-sm text-muted mt-0.5">{sub}</p>}
    </div>
  );
}

// A collapsed section: the title is always visible, the body opens on click.
export function Disclosure({ title, meta, children }: { title: React.ReactNode; meta?: React.ReactNode; children: React.ReactNode }) {
  return (
    <details className="group rounded-lg border border-line bg-card">
      <summary className="cursor-pointer list-none flex items-center gap-3 px-4 py-3 text-sm">
        <span className="text-faint transition-transform group-open:rotate-90">›</span>
        <span className="font-medium">{title}</span>
        {meta && <span className="ml-auto text-xs text-muted">{meta}</span>}
      </summary>
      <div className="border-t border-line">{children}</div>
    </details>
  );
}

export const money =(n: number | null | undefined, currency?: string | null) =>
  n === null || n === undefined
    ? "–"
    : `${currency ? currency + " " : ""}${n.toLocaleString("de-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const pct = (n: number) => `${(n * 100).toFixed(n === 1 ? 0 : 1)}%`;

export function PipelineDiagram() {
  const steps = [
    { t: "Land raw", d: "File stored unchanged, SHA-256 fingerprint" },
    { t: "Extract", d: "LLM reads it into a fixed schema, raw output kept" },
    { t: "Validate", d: "Deterministic rules: arithmetic, VAT, IBAN, history" },
    { t: "Route", d: "Ready to post, needs review, or payment hold" },
    { t: "Post", d: "Line-level ledger rows with full lineage" },
  ];
  return (
    <ol className="grid grid-cols-1 sm:grid-cols-5 gap-2">
      {steps.map((s, i) => (
        <li key={s.t} className="relative rounded-md border border-line bg-paper px-3 py-2.5">
          <div className="text-[11px] text-faint num">0{i + 1}</div>
          <div className="text-sm font-semibold">{s.t}</div>
          <div className="text-xs text-muted mt-0.5 leading-snug">{s.d}</div>
          {i === 1 && <div className="absolute top-2 right-2 text-[10px] rounded bg-accent/10 text-accent px-1.5 py-0.5">AI</div>}
          {i === 2 && <div className="absolute top-2 right-2 text-[10px] rounded bg-ink/5 text-muted px-1.5 py-0.5">rules</div>}
        </li>
      ))}
    </ol>
  );
}
