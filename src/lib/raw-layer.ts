// The raw layer as an operational system lands it. One mapping, used by the batch export
// (scripts/export_raw.ts, which feeds the warehouse build) and by the live upload route,
// so a live document produces exactly the rows the warehouse would ingest.
import type { ProcessedDocument } from "./types";

export const RULES_VERSION = "rules/v1";

const extensionFor = (mime: string) => (mime === "application/pdf" ? "pdf" : mime.split("/")[1] === "jpeg" ? "jpg" : mime.split("/")[1]);

export const extractionId = (p: ProcessedDocument) => `${p.id}:${p.record.model}:${p.record.prompt_version}`;

export function rawRows(p: ProcessedDocument, channel: string) {
  const extraction_id = extractionId(p);
  return {
    raw_document: [{
      document_id: p.id,
      received_at: p.received_at,
      channel,
      source_uri: `s3://ap-inbox/originals/${p.record.source_sha256}.${extensionFor(p.record.mime_type)}`,
      source_sha256: p.record.source_sha256,
      mime_type: p.record.mime_type,
      source_bytes: p.record.source_bytes,
    }],
    raw_extraction: [{
      extraction_id,
      document_id: p.id,
      model: p.record.model,
      prompt_version: p.record.prompt_version,
      extracted_at: p.record.extracted_at,
      latency_ms: p.record.latency_ms,
      input_tokens: p.record.input_tokens,
      output_tokens: p.record.output_tokens,
      parse_error: p.record.parse_error,
      raw_response: p.record.raw_response, // stored as text, parsed in staging
    }],
    raw_check_result: p.checks.map((c) => ({
      extraction_id,
      rules_version: RULES_VERSION,
      check_id: c.id,
      status: c.status,
      severity: c.severity,
      detail: c.detail,
    })),
    raw_routing_decision: [{
      document_id: p.id,
      extraction_id,
      rules_version: RULES_VERSION,
      supplier_id: p.supplier?.supplier_id ?? null,
      route: p.route,
      reasons: p.reasons.join("; "),
      decided_at: p.record.extracted_at,
    }],
  };
}

export type RawRows = ReturnType<typeof rawRows>;
