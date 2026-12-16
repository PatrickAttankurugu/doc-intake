// Request contracts for the JSON endpoints used by the approval page and the n8n workflow.
// Validated at the boundary; the handlers stay thin so the logic is testable without a server.
import { z } from "zod";
import { applyDecisions, approvedRows, toLedgerRow, type Decision } from "./approval";
import { processSingle } from "./pipeline";
import { ExtractionSchema, type ExtractionRecord, type ProcessedDocument, type SupplierVersion } from "./types";

export const RulesRequest = z.object({
  record: z.object({
    document_id: z.string().min(1).max(64),
    source_sha256: z.string().max(64).default(""),
    source_bytes: z.number().int().nonnegative().default(0),
    mime_type: z.string().max(64).default("application/octet-stream"),
    model: z.string().max(64).default("external"),
    prompt_version: z.string().max(64).default("external"),
    extracted_at: z.string().max(40).default(""),
    latency_ms: z.number().nonnegative().default(0),
    input_tokens: z.number().nullable().default(null),
    output_tokens: z.number().nullable().default(null),
    raw_response: z.string().max(200_000).default(""),
    parsed: ExtractionSchema.nullable(),
    parse_error: z.string().nullable().default(null),
  }),
});

/** Run the deterministic rules on one extraction record against the demo supplier master and inbox. */
export function runRules(body: unknown, master: SupplierVersion[], history: ProcessedDocument[]) {
  const parsed = RulesRequest.safeParse(body);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const record: ExtractionRecord = parsed.data.record;
  const result = processSingle(record, master, history);
  return { ok: true as const, result, ledger_row: toLedgerRow(result, null) };
}

export const ExportRequest = z.object({
  format: z.enum(["csv", "xlsx"]),
  decisions: z.array(z.object({
    document_id: z.string().min(1).max(64),
    decision: z.enum(["approved", "rejected"]),
    reviewer: z.string().max(80),
    note: z.string().max(500),
    decided_at: z.string().max(40),
  })).max(500),
});

/** Approved ledger rows for a set of decisions over the demo batch. Invalid decisions are dropped and reported. */
export function exportRows(body: unknown, docs: ProcessedDocument[]) {
  const parsed = ExportRequest.safeParse(body);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const decisions: Decision[] = parsed.data.decisions;
  const queue = applyDecisions(docs, decisions);
  const applied = new Set(queue.filter((q) => q.decision).map((q) => q.decision!));
  const dropped = decisions.filter((d) => !applied.has(d)).length;
  return { ok: true as const, format: parsed.data.format, rows: approvedRows(queue), dropped };
}
