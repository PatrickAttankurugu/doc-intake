// Merge stored extraction records into one file the app imports at build time.
// Usage: npx tsx scripts/bundle.ts <primary-model>
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { PROMPT_VERSION } from "../src/lib/extraction-spec";

const root = join(__dirname, "..");
const dir = join(root, "data/extractions");
const primary = process.argv[2];
const all = readdirSync(dir).filter((m) => existsSync(join(dir, m)));
// Only records produced by the current prompt version are comparable; models with an
// incomplete run are left out rather than scored on a partial batch.
const records: Record<string, Record<string, { prompt_version: string }>> = {};
for (const m of all) {
  const recs: Record<string, { prompt_version: string }> = {};
  for (const f of readdirSync(join(dir, m)).filter((f) => f.endsWith(".json"))) {
    const r = JSON.parse(readFileSync(join(dir, m, f), "utf8"));
    if (r.prompt_version === PROMPT_VERSION) recs[f.replace(".json", "")] = r;
  }
  if (Object.keys(recs).length === 12) records[m] = recs;
  else console.log(`skipping ${m}: ${Object.keys(recs).length}/12 records on ${PROMPT_VERSION}`);
}
const models = Object.keys(records);
if (!models.includes(primary)) throw new Error(`No complete run for ${primary}`);
writeFileSync(join(root, "data/runs.json"), JSON.stringify({ primary, models: [primary, ...models.filter((m) => m !== primary)], records }, null, 1));
console.log(`bundled ${models.map((m) => `${m}:${Object.keys(records[m]).length}`).join(" ")} primary=${primary}`);
