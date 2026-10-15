import { compact } from "./identifiers";
import type { Extraction, InboxItem, ProcessedDocument } from "./types";

export type FieldName =
  | "document_type" | "supplier_name" | "supplier_vat_id" | "invoice_number" | "invoice_date"
  | "due_date" | "currency" | "vat_basis" | "subtotal_net" | "total_vat" | "total_gross" | "iban"
  | "payment_reference" | "line_items";

export const FIELDS: FieldName[] = [
  "document_type", "supplier_name", "supplier_vat_id", "invoice_number", "invoice_date", "due_date",
  "currency", "vat_basis", "subtotal_net", "total_vat", "total_gross", "iban", "payment_reference", "line_items",
];

export type FieldResult = { field: FieldName; correct: boolean; expected: string; got: string };

const s = (v: unknown) => (v === null || v === undefined || v === "" ? "(none)" : String(v));
const textEq = (a: unknown, b: unknown) =>
  s(a) === "(none)" || s(b) === "(none)" ? s(a) === s(b) : compact(String(a)) === compact(String(b));
const numEq = (a: number | null | undefined, b: number | null | undefined) =>
  a === null || a === undefined || b === null || b === undefined ? a == b : Math.abs(a - b) < 0.005;

export function scoreFields(truth: InboxItem["truth"], x: Extraction | null): FieldResult[] {
  if (!x) return FIELDS.map((field) => ({ field, correct: false, expected: "", got: "no output" }));
  const t = truth;
  const linesOk = t.lines.length === x.lines.length
    && t.lines.every((l, i) => numEq(l.line_amount, x.lines[i]?.line_amount) && numEq(l.quantity, x.lines[i]?.quantity)
      && numEq(l.unit_price, x.lines[i]?.unit_price) && numEq(l.vat_rate, x.lines[i]?.vat_rate));
  const r = (field: FieldName, correct: boolean, expected: unknown, got: unknown): FieldResult =>
    ({ field, correct, expected: s(expected), got: s(got) });
  return [
    r("document_type", t.document_type === x.document_type, t.document_type, x.document_type),
    r("supplier_name", textEq(t.supplier_name, x.supplier_name), t.supplier_name, x.supplier_name),
    r("supplier_vat_id", textEq(t.supplier_vat_id?.replace(/\s*(MWST|TVA)$/i, ""), x.supplier_vat_id?.replace(/\s*(MWST|TVA)$/i, "")), t.supplier_vat_id, x.supplier_vat_id),
    r("invoice_number", textEq(t.invoice_number, x.invoice_number), t.invoice_number, x.invoice_number),
    r("invoice_date", t.invoice_date === x.invoice_date, t.invoice_date, x.invoice_date),
    r("due_date", s(t.due_date) === s(x.due_date), t.due_date, x.due_date),
    r("currency", t.currency === x.currency, t.currency, x.currency),
    r("vat_basis", t.prices_include_vat === x.prices_include_vat,
      t.prices_include_vat ? "prices include VAT" : "prices exclude VAT", x.prices_include_vat ? "prices include VAT" : "prices exclude VAT"),
    r("subtotal_net", numEq(t.subtotal_net, x.subtotal_net), t.subtotal_net, x.subtotal_net),
    r("total_vat", numEq(t.total_vat, x.total_vat), t.total_vat, x.total_vat),
    r("total_gross", numEq(t.total_gross, x.total_gross), t.total_gross, x.total_gross),
    r("iban", textEq(t.iban, x.iban), t.iban, x.iban),
    r("payment_reference", textEq(t.payment_reference, x.payment_reference), t.payment_reference, x.payment_reference),
    r("line_items", linesOk, `${t.lines.length} lines`, `${x.lines.length} lines${linesOk ? "" : " with different values"}`),
  ];
}

export type ModelEval = {
  model: string;
  fieldAccuracy: number;
  perField: Record<FieldName, { correct: number; total: number }>;
  routeAccuracy: number;
  flagRecall: number; // share of planted problems the pipeline caught
  misses: { id: string; field: FieldName; expected: string; got: string }[];
  routeMisses: { id: string; expected: string; got: string }[];
  medianLatencyMs: number;
  avgInputTokens: number;
  avgOutputTokens: number;
};

export function evaluateRun(model: string, inbox: InboxItem[], processed: ProcessedDocument[]): ModelEval {
  const byId = new Map(processed.map((p) => [p.id, p]));
  const perField = Object.fromEntries(FIELDS.map((f) => [f, { correct: 0, total: 0 }])) as ModelEval["perField"];
  const misses: ModelEval["misses"] = [];
  const routeMisses: ModelEval["routeMisses"] = [];
  let routeOk = 0, flagsTotal = 0, flagsCaught = 0;
  for (const item of inbox) {
    const p = byId.get(item.id);
    for (const fr of scoreFields(item.truth, p?.extraction ?? null)) {
      perField[fr.field].total++;
      if (fr.correct) perField[fr.field].correct++;
      else misses.push({ id: item.id, field: fr.field, expected: fr.expected, got: fr.got });
    }
    if (p?.route === item.expected_route) routeOk++;
    else routeMisses.push({ id: item.id, expected: item.expected_route, got: p?.route ?? "none" });
    for (const f of item.expected_flags) {
      flagsTotal++;
      if (p?.checks.some((c) => c.id === f && c.status === "fail")) flagsCaught++;
    }
  }
  const total = Object.values(perField).reduce((a, v) => a + v.total, 0);
  const correct = Object.values(perField).reduce((a, v) => a + v.correct, 0);
  const lat = processed.map((p) => p.record.latency_ms).sort((a, b) => a - b);
  const avg = (xs: (number | null)[]) => Math.round(xs.reduce<number>((a, b) => a + (b ?? 0), 0) / Math.max(xs.length, 1));
  return {
    model,
    fieldAccuracy: correct / total,
    perField,
    routeAccuracy: routeOk / inbox.length,
    flagRecall: flagsTotal ? flagsCaught / flagsTotal : 1,
    misses,
    routeMisses,
    medianLatencyMs: lat[Math.floor(lat.length / 2)] ?? 0,
    avgInputTokens: avg(processed.map((p) => p.record.input_tokens)),
    avgOutputTokens: avg(processed.map((p) => p.record.output_tokens)),
  };
}
