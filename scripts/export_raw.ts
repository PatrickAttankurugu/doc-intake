// Export the raw layer exactly as an operational system would land it:
// documents, model extractions (raw JSON kept), rule results, routing decisions, ERP supplier master.
// The warehouse build (scripts/build_warehouse.py) reads only these files.
// Usage: npx tsx scripts/export_raw.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inbox, master, processed } from "../src/lib/data";

const out = join(__dirname, "..", "warehouse", "raw");
mkdirSync(out, { recursive: true });
const write = (name: string, rows: unknown[]) => {
  writeFileSync(join(out, `${name}.json`), JSON.stringify(rows, null, 1));
  console.log(`${name}: ${rows.length} rows`);
};

const byId = new Map(inbox.map((i) => [i.id, i]));
const RULES_VERSION = "rules/v1";

write("raw_document", processed.map((p) => ({
  document_id: p.id,
  received_at: p.received_at,
  channel: byId.get(p.id)!.channel,
  source_uri: `s3://ap-inbox/originals/${p.record.source_sha256}.jpg`,
  source_sha256: p.record.source_sha256,
  mime_type: p.record.mime_type,
  source_bytes: p.record.source_bytes,
})));

write("raw_extraction", processed.map((p) => ({
  extraction_id: `${p.id}:${p.record.model}:${p.record.prompt_version}`,
  document_id: p.id,
  model: p.record.model,
  prompt_version: p.record.prompt_version,
  extracted_at: p.record.extracted_at,
  latency_ms: p.record.latency_ms,
  input_tokens: p.record.input_tokens,
  output_tokens: p.record.output_tokens,
  parse_error: p.record.parse_error,
  raw_response: p.record.raw_response, // stored as text, parsed in staging
})));

write("raw_check_result", processed.flatMap((p) => p.checks.map((c) => ({
  extraction_id: `${p.id}:${p.record.model}:${p.record.prompt_version}`,
  rules_version: RULES_VERSION,
  check_id: c.id,
  status: c.status,
  severity: c.severity,
  detail: c.detail,
}))));

write("raw_routing_decision", processed.map((p) => ({
  document_id: p.id,
  extraction_id: `${p.id}:${p.record.model}:${p.record.prompt_version}`,
  rules_version: RULES_VERSION,
  supplier_id: p.supplier?.supplier_id ?? null,
  route: p.route,
  reasons: p.reasons.join("; "),
  decided_at: p.record.extracted_at,
})));

write("raw_erp_supplier", master);
