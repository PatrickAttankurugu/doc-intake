import { runRules } from "@/lib/api-contracts";
import { master, processed } from "@/lib/data";

const MAX_BYTES = 256 * 1024;

// Deterministic rules only: no model call, no API key. Used by the n8n workflow after extraction.
export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > MAX_BYTES) return Response.json({ error: "Body is larger than 256 KB." }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "Expected a JSON body." }, { status: 400 });
  }
  const out = runRules(body, master, processed);
  if (!out.ok) return Response.json({ error: out.error }, { status: 422 });
  return Response.json({ result: out.result, ledger_row: out.ledger_row }, { headers: { "cache-control": "no-store" } });
}
