// Export the raw layer exactly as an operational system would land it:
// documents, model extractions (raw JSON kept), rule results, routing decisions, ERP supplier master.
// The warehouse build (scripts/build_warehouse.py) reads only these files.
// Usage: npx tsx scripts/export_raw.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inbox, master, processed } from "../src/lib/data";
import { rawRows } from "../src/lib/raw-layer";

const out = join(__dirname, "..", "warehouse", "raw");
mkdirSync(out, { recursive: true });
const write = (name: string, rows: unknown[]) => {
  writeFileSync(join(out, `${name}.json`), JSON.stringify(rows, null, 1));
  console.log(`${name}: ${rows.length} rows`);
};

const byId = new Map(inbox.map((i) => [i.id, i]));
const rows = processed.map((p) => rawRows(p, byId.get(p.id)!.channel));

write("raw_document", rows.flatMap((r) => r.raw_document));
write("raw_extraction", rows.flatMap((r) => r.raw_extraction));
write("raw_check_result", rows.flatMap((r) => r.raw_check_result));
write("raw_routing_decision", rows.flatMap((r) => r.raw_routing_decision));
write("raw_erp_supplier", master);
