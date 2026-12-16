// Test fixtures built from records already stored in data/ (no model calls).
import masterJson from "../../data/supplier-master.json";
import runsJson from "../../data/runs.json";
import type { Extraction, ExtractionRecord, SupplierVersion } from "../lib/types";

export const master = masterJson as SupplierVersion[];
const runs = runsJson as unknown as { records: Record<string, Record<string, ExtractionRecord>> };

export const storedRecord = (id: string, model = "claude-opus-5-5"): ExtractionRecord =>
  structuredClone(runs.records[model][id]);

/** inv-001 as Claude read it: a clean invoice from a known supplier that passes every check. */
export const cleanInvoice = (): Extraction => storedRecord("inv-001").parsed!;

export function recordFor(parsed: Extraction, document_id = "t-001"): ExtractionRecord {
  return {
    document_id, source_sha256: "0".repeat(64), source_bytes: 1, mime_type: "image/jpeg", model: "fixture",
    prompt_version: "fixture", extracted_at: "2026-10-01T00:00:00Z", latency_ms: 0, input_tokens: null,
    output_tokens: null, raw_response: "", parsed, parse_error: null,
  };
}
