// Human approval between routing and the spreadsheet. The rules propose; a named person decides.
// Nothing reaches an export unless a reviewer approved it, and every decision carries who, when and why.
import { RULES_VERSION } from "./raw-layer";
import type { ProcessedDocument, Route } from "./types";

export type DecisionKind = "approved" | "rejected";

export type Decision = {
  document_id: string;
  decision: DecisionKind;
  reviewer: string;
  note: string;
  decided_at: string; // ISO timestamp
};

export type DecisionCheck = { ok: true } | { ok: false; error: string };

const MIN_NOTE = 3;

/**
 * Policy, enforced the same way in the UI, the export route and the tests:
 * - every decision needs a named reviewer;
 * - a document on payment hold cannot be approved here (its cause must be fixed in review first);
 * - approving a document the rules sent to review needs a note saying why;
 * - rejecting anything needs a note.
 */
export function validateDecision(doc: Pick<ProcessedDocument, "id" | "route">, d: Decision): DecisionCheck {
  if (d.document_id !== doc.id) return { ok: false, error: `Decision is for ${d.document_id}, not ${doc.id}.` };
  if (d.reviewer.trim().length < 2) return { ok: false, error: "A named reviewer is required." };
  if (Number.isNaN(Date.parse(d.decided_at))) return { ok: false, error: "Decision time is not a valid timestamp." };
  const noted = d.note.trim().length >= MIN_NOTE;
  if (d.decision === "approved") {
    if (doc.route === "hold") return { ok: false, error: "A payment hold cannot be approved from the queue. Fix its cause first." };
    if (doc.route === "review" && !noted) return { ok: false, error: "Approving a document the rules sent to review needs a note." };
  } else if (!noted) {
    return { ok: false, error: "A rejection needs a note." };
  }
  return { ok: true };
}

export type QueueItem = {
  doc: ProcessedDocument;
  decision: Decision | null;
};

/** Latest valid decision per document wins; invalid decisions are ignored, never applied. */
export function applyDecisions(docs: ProcessedDocument[], decisions: Decision[]): QueueItem[] {
  const latest = new Map<string, Decision>();
  for (const d of decisions) {
    const doc = docs.find((x) => x.id === d.document_id);
    if (!doc || !validateDecision(doc, d).ok) continue;
    const prev = latest.get(d.document_id);
    if (!prev || prev.decided_at <= d.decided_at) latest.set(d.document_id, d);
  }
  const order: Record<Route, number> = { hold: 0, review: 1, approve: 2 };
  return docs
    .map((doc) => ({ doc, decision: latest.get(doc.id) ?? null }))
    .sort((a, b) => order[a.doc.route] - order[b.doc.route] || a.doc.received_at.localeCompare(b.doc.received_at));
}

export const LEDGER_COLUMNS = [
  "document_id", "document_type", "supplier_id", "supplier_name", "invoice_number", "invoice_date", "due_date",
  "currency", "net_amount", "vat_amount", "gross_amount", "iban", "payment_reference", "rules_route", "rules_reasons",
  "approved_by", "approved_at", "approval_note", "model", "prompt_version", "rules_version", "source_sha256",
] as const;

export type LedgerColumn = (typeof LEDGER_COLUMNS)[number];
export type LedgerRow = Record<LedgerColumn, string | number | null>;

/** One spreadsheet row for an approved document. Credit notes carry negative amounts. */
export function toLedgerRow(doc: ProcessedDocument, decision: Decision | null): LedgerRow {
  const x = doc.extraction;
  // Some credit notes print negative amounts and some print positive ones; the ledger always stores them negative.
  const credit = x?.document_type === "credit_note";
  const amt = (v: number | null | undefined) =>
    v === null || v === undefined ? null : Math.round((credit ? -Math.abs(v) : v) * 100) / 100;
  return {
    document_id: doc.id,
    document_type: x?.document_type ?? null,
    supplier_id: doc.supplier?.supplier_id ?? null,
    supplier_name: doc.supplier?.name ?? x?.supplier_name ?? null,
    invoice_number: x?.invoice_number ?? null,
    invoice_date: x?.invoice_date ?? null,
    due_date: x?.due_date ?? null,
    currency: x?.currency ?? null,
    net_amount: amt(x?.subtotal_net),
    vat_amount: amt(x?.total_vat),
    gross_amount: amt(x?.total_gross),
    iban: x?.iban ?? null,
    payment_reference: x?.payment_reference ?? null,
    rules_route: doc.route,
    rules_reasons: doc.reasons.join("; "),
    approved_by: decision?.decision === "approved" ? decision.reviewer : null,
    approved_at: decision?.decision === "approved" ? decision.decided_at : null,
    approval_note: decision?.decision === "approved" ? decision.note : null,
    model: doc.record.model,
    prompt_version: doc.record.prompt_version,
    rules_version: RULES_VERSION,
    source_sha256: doc.record.source_sha256,
  };
}

/** Rows for export: approved documents only, in queue order. */
export function approvedRows(queue: QueueItem[]): LedgerRow[] {
  return queue.filter((q) => q.decision?.decision === "approved").map((q) => toLedgerRow(q.doc, q.decision));
}
