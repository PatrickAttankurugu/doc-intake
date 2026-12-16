"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { RouteBadge, money } from "@/components/ui";
import { validateDecision, type Decision, type DecisionKind } from "@/lib/approval";
import type { Route } from "@/lib/types";

export type QueueDoc = {
  id: string;
  received_at: string;
  route: Route;
  reasons: string[];
  supplier: string | null;
  document_type: string | null;
  invoice_number: string | null;
  currency: string | null;
  total_gross: number | null;
};

const ORDER: Record<Route, number> = { hold: 0, review: 1, approve: 2 };

export function ApprovalsClient({ docs }: { docs: QueueDoc[] }) {
  const [reviewer, setReviewer] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [log, setLog] = useState<Decision[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [exporting, setExporting] = useState<null | "csv" | "xlsx">(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const sorted = useMemo(
    () => [...docs].sort((a, b) => ORDER[a.route] - ORDER[b.route] || a.received_at.localeCompare(b.received_at)),
    [docs],
  );
  const latest = useMemo(() => {
    const m = new Map<string, Decision>();
    for (const d of log) m.set(d.document_id, d);
    return m;
  }, [log]);
  const approvedCount = [...latest.values()].filter((d) => d.decision === "approved").length;
  const rejectedCount = [...latest.values()].filter((d) => d.decision === "rejected").length;

  function decide(doc: QueueDoc, decision: DecisionKind) {
    const d: Decision = { document_id: doc.id, decision, reviewer: reviewer.trim(), note: (notes[doc.id] ?? "").trim(), decided_at: new Date().toISOString() };
    const check = validateDecision(doc, d);
    if (!check.ok) {
      setErrors((e) => ({ ...e, [doc.id]: check.error }));
      return;
    }
    setErrors((e) => ({ ...e, [doc.id]: "" }));
    setLog((l) => [...l, d]);
  }

  async function download(format: "csv" | "xlsx") {
    setExporting(format);
    setExportError(null);
    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ format, decisions: log }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `Export failed (${res.status}).`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `approved-${new Date().toISOString().slice(0, 10)}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setExportError((e as Error).message);
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-line bg-card p-4 flex flex-wrap items-end gap-4">
        <label className="text-sm">
          <span className="block text-xs text-muted mb-1">Reviewer</span>
          <input value={reviewer} onChange={(e) => setReviewer(e.target.value)} placeholder="Your name" className="rounded border border-line bg-paper px-2 py-1.5 text-sm w-56" />
        </label>
        <div className="text-sm text-muted num">
          {approvedCount} approved, {rejectedCount} rejected, {docs.length - latest.size} undecided
        </div>
        <div className="ml-auto flex gap-2">
          <button disabled={!approvedCount || !!exporting} onClick={() => download("xlsx")} className="rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40">
            {exporting === "xlsx" ? "Exporting..." : "Export XLSX"}
          </button>
          <button disabled={!approvedCount || !!exporting} onClick={() => download("csv")} className="rounded-md border border-line bg-card px-3 py-1.5 text-sm font-medium disabled:opacity-40">
            {exporting === "csv" ? "Exporting..." : "Export CSV"}
          </button>
        </div>
        {exportError && <p className="w-full text-sm text-hold">{exportError}</p>}
      </div>

      <div className="rounded-lg border border-line bg-card divide-y divide-line">
        {sorted.map((doc) => {
          const d = latest.get(doc.id);
          return (
            <div key={doc.id} className="px-4 py-3 grid gap-3 md:grid-cols-[1fr_320px] md:items-start">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/documents/${doc.id}`} className="font-mono text-xs text-accent">{doc.id}</Link>
                  <RouteBadge route={doc.route} />
                  {d && (
                    <span className={`text-xs font-medium ${d.decision === "approved" ? "text-approve" : "text-hold"}`}>
                      {d.decision === "approved" ? "Approved" : "Rejected"} by {d.reviewer}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-sm">
                  {doc.supplier ?? "Unknown supplier"} <span className="text-muted">{doc.document_type?.replace("_", " ")} {doc.invoice_number}</span>
                  <span className="num ml-2">{money(doc.total_gross, doc.currency)}</span>
                </div>
                {doc.reasons.length > 0 && <div className="mt-0.5 text-xs text-muted">{doc.reasons.join("; ")}</div>}
                {errors[doc.id] && <div className="mt-1 text-xs text-hold">{errors[doc.id]}</div>}
              </div>
              <div className="flex flex-col gap-2">
                <input
                  value={notes[doc.id] ?? ""}
                  onChange={(e) => setNotes((n) => ({ ...n, [doc.id]: e.target.value }))}
                  placeholder={doc.route === "approve" ? "Note (needed to reject)" : "Note (required)"}
                  className="rounded border border-line bg-paper px-2 py-1.5 text-sm min-w-0"
                />
                <div className="flex gap-2">
                  {doc.route !== "hold" && (
                    <button onClick={() => decide(doc, "approved")} className="flex-1 rounded-md border border-approve/40 bg-approve-bg px-3 py-1 text-sm font-medium text-approve">Approve</button>
                  )}
                  <button onClick={() => decide(doc, "rejected")} className="flex-1 rounded-md border border-hold/30 bg-hold-bg px-3 py-1 text-sm font-medium text-hold">Reject</button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {log.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold mb-2">Decision log (append-only; the latest decision per document counts)</h2>
          <ol className="rounded-lg border border-line bg-card divide-y divide-line text-xs">
            {log.map((d, i) => (
              <li key={i} className="px-4 py-2 flex flex-wrap gap-x-3 num">
                <span className="text-faint">{d.decided_at.replace("T", " ").slice(0, 19)}</span>
                <span className="font-mono">{d.document_id}</span>
                <span className={d.decision === "approved" ? "text-approve" : "text-hold"}>{d.decision}</span>
                <span>{d.reviewer}</span>
                {d.note && <span className="text-muted">{d.note}</span>}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
