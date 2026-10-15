// Run real extraction over the synthetic inbox and store the raw-layer records.
// Usage: npx tsx scripts/extract.ts <model> [doc-id ...]
// claude-* models need ANTHROPIC_API_KEY; gemini-* models need GEMINI_API_KEY.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { extractWithClaude } from "../src/lib/claude";
import { extractDocument } from "../src/lib/gemini";
import type { InboxItem } from "../src/lib/types";

const root = join(__dirname, "..");
const [model, ...only] = process.argv.slice(2);
if (!model) throw new Error("Pass a model id");
const isClaude = model.startsWith("claude");
const apiKey = isClaude ? process.env.ANTHROPIC_API_KEY : process.env.GEMINI_API_KEY;
if (!apiKey) throw new Error(`${isClaude ? "ANTHROPIC_API_KEY" : "GEMINI_API_KEY"} is not set`);

const inbox: InboxItem[] = JSON.parse(readFileSync(join(root, "data/ground-truth.json"), "utf8"));
const outDir = join(root, "data/extractions", model);
mkdirSync(outDir, { recursive: true });

async function main() {
  for (const item of inbox) {
    if (only.length && !only.includes(item.id)) continue;
    const bytes = readFileSync(join(root, "public", item.file));
    for (let attempt = 1; ; attempt++) {
      try {
        const args = { documentId: item.id, bytes, mimeType: "image/jpeg", model };
        const rec = isClaude ? await extractWithClaude(args) : await extractDocument({ ...args, apiKey: apiKey! });
        writeFileSync(join(outDir, `${item.id}.json`), JSON.stringify(rec, null, 2));
        console.log(`${item.id} ${rec.latency_ms}ms ${rec.parse_error ? "PARSE ERROR " + rec.parse_error : "ok"}`);
        break;
      } catch (e) {
        const msg = (e as Error).message;
        // A daily free-tier quota says "retry in 14h..."; waiting is pointless, so stop.
        if (attempt >= 6 || /retry in \d+h/.test(msg) || /^4(0[0-4]|1\d)/.test(msg)) throw e; // daily quota or a request error: retrying will not help
        console.log(`${item.id} attempt ${attempt} failed: ${msg.slice(0, 120)}; retrying`);
        await new Promise((r) => setTimeout(r, 8000 * attempt));
      }
    }
  }
}
main();
