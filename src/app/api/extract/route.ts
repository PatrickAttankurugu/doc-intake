import { randomUUID } from "node:crypto";
import { master, processed } from "@/lib/data";
import { extractDocument } from "@/lib/gemini";
import { processSingle } from "@/lib/pipeline";

export const maxDuration = 120;

// One shared time budget across model fallbacks, inside the function limit.
const BUDGET_MS = 110_000;
const MAX_ATTEMPT_MS = 55_000;
const MIN_ATTEMPT_MS = 15_000; // not worth starting a model with less time than this

const MAX_BYTES = 4 * 1024 * 1024; // stays under the platform request body limit
// Tried in order; on a busy or quota-exhausted model the next one is used.
const MODELS = (process.env.GEMINI_MODELS ?? "gemini-3-flash-preview,gemini-3.8-flash,gemini-3.1-flash-lite").split(",");
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

// Best-effort abuse limits. In-memory, so per server instance: enough for a demo,
// not a substitute for a shared rate limiter in production.
const WINDOW_MS = 10 * 60 * 1000;
const PER_IP = 6;
const hits = new Map<string, number[]>();

function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= PER_IP) return true;
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || process.env.TRY_DISABLED === "1") {
    return Response.json({ error: "Live extraction is switched off on this deployment." }, { status: 503 });
  }
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (limited(ip)) {
    return Response.json({ error: "Rate limit reached: 6 documents per 10 minutes. Please try again shortly." }, { status: 429 });
  }

  let file: File | null = null;
  try {
    const form = await request.formData();
    const f = form.get("file");
    if (f instanceof File) file = f;
  } catch {
    return Response.json({ error: "Expected a multipart upload with a 'file' field." }, { status: 400 });
  }
  if (!file) return Response.json({ error: "No file received." }, { status: 400 });
  if (!ALLOWED.has(file.type)) return Response.json({ error: "Upload a JPEG, PNG, WebP or PDF." }, { status: 415 });
  if (file.size > MAX_BYTES) return Response.json({ error: "File is larger than 4 MB." }, { status: 413 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const documentId = `upload-${randomUUID().slice(0, 8)}`;
  let lastError = "";
  const started = Date.now();
  for (const model of MODELS) {
    const remaining = BUDGET_MS - (Date.now() - started);
    if (remaining < MIN_ATTEMPT_MS) break;
    try {
      const record = await extractDocument({
        documentId, bytes, mimeType: file.type, model, apiKey, signal: AbortSignal.timeout(Math.min(MAX_ATTEMPT_MS, remaining)),
      });
      // Checked against the demo supplier master and inbox, so a re-upload of a sample is caught as a duplicate.
      const result = processSingle(record, master, processed);
      return Response.json({ result });
    } catch (e) {
      lastError = (e as Error).name === "TimeoutError" ? "timeout 503" : (e as Error).message;
      console.error(`[extract] ${documentId} ${model}: ${lastError.slice(0, 300)}`);
      if (!/\b(429|500|503)\b/.test(lastError)) break; // not a capacity problem: another model will not help
    }
  }
  const busy = /\b(429|503)\b/.test(lastError);
  return Response.json(
    { error: busy ? "All demo models are busy or have used today's free quota. Please try again later." : "Extraction failed. Please try another file." },
    { status: busy ? 503 : 502 },
  );
}
