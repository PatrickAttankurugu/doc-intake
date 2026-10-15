// Run real extraction over the synthetic inbox and store the raw-layer records.
// Usage: GEMINI_API_KEY=... npx tsx scripts/extract.ts gemini-2.5-flash [doc-id ...]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { extractDocument } from "../src/lib/gemini";
import type { InboxItem } from "../src/lib/types";

const root = join(__dirname, "..");
const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
const [model, ...only] = process.argv.slice(2);
if (!model) throw new Error("Pass a model id");

const inbox: InboxItem[] = JSON.parse(readFileSync(join(root, "data/ground-truth.json"), "utf8"));
const outDir = join(root, "data/extractions", model);
mkdirSync(outDir, { recursive: true });

async function main() {
  for (const item of inbox) {
    if (only.length && !only.includes(item.id)) continue;
    const bytes = readFileSync(join(root, "public", item.file));
    for (let attempt = 1; ; attempt++) {
      try {
        const rec = await extractDocument({ documentId: item.id, bytes, mimeType: "image/jpeg", model, apiKey: apiKey! });
        writeFileSync(join(outDir, `${item.id}.json`), JSON.stringify(rec, null, 2));
        console.log(`${item.id} ${rec.latency_ms}ms ${rec.parse_error ? "PARSE ERROR " + rec.parse_error : "ok"}`);
        break;
      } catch (e) {
        const msg = (e as Error).message;
        // A daily free-tier quota says "retry in 14h..."; waiting is pointless, so stop.
        if (attempt >= 6 || /retry in \d+h/.test(msg)) throw e;
        console.log(`${item.id} attempt ${attempt} failed: ${msg.slice(0, 120)}; retrying`);
        await new Promise((r) => setTimeout(r, 8000 * attempt));
      }
    }
  }
}
main();
