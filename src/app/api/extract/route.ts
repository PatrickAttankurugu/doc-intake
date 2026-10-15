import { createHash, randomUUID } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { extractWithClaude } from "@/lib/claude";
import { getItem, master, processed } from "@/lib/data";
import { processSingle } from "@/lib/pipeline";
import { rawRows } from "@/lib/raw-layer";

export const maxDuration = 60;

const MAX_BYTES = 4 * 1024 * 1024; // stays under the platform request body limit
const EXTRACT_TIMEOUT_MS = 50_000;

// Declared types are not trusted: the first bytes decide what the file is.
function sniff(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  if (String.fromCharCode(...b.slice(0, 5)) === "%PDF-") return "application/pdf";
  return null;
}

// Best-effort abuse limits, in memory and so per server instance. Enough for a public demo;
// production would use a shared limiter and authenticated users.
const WINDOW_MS = 10 * 60 * 1000;
const PER_IP = 8;
const PER_INSTANCE_DAY = 300;
const hits = new Map<string, number[]>();
let day = "";
let dayCount = 0;

function limited(ip: string): string | null {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; dayCount = 0; }
  if (dayCount >= PER_INSTANCE_DAY) return "The demo has reached its daily limit. Please try again tomorrow.";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= PER_IP) return `Limit reached: ${PER_IP} documents per 10 minutes. Please try again shortly.`;
  recent.push(now);
  hits.set(ip, recent);
  dayCount++;
  return null;
}

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY || process.env.TRY_DISABLED === "1") {
    return fail("Live extraction is switched off on this deployment.", 503);
  }

  let file: File | null = null;
  let sampleId: string | null = null;
  try {
    const form = await request.formData();
    const f = form.get("file");
    if (f instanceof File) file = f;
    const s = form.get("sample");
    if (typeof s === "string" && getItem(s)) sampleId = s;
  } catch {
    return fail("Expected a multipart upload with a 'file' field.", 400);
  }
  if (!file) return fail("No file received.", 400);
  if (file.size > MAX_BYTES) return fail("File is larger than 4 MB.", 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = sniff(bytes);
  if (!mimeType) return fail("Upload a JPEG, PNG, WebP or PDF.", 415);

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const limit = limited(ip);
  if (limit) return fail(limit, 429);

  const documentId = `up-${randomUUID().slice(0, 8)}`;
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: object) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        send({
          stage: "landed",
          document_id: documentId,
          source_sha256: createHash("sha256").update(bytes).digest("hex"),
          mime_type: mimeType,
          source_bytes: bytes.byteLength,
        });
        const record = await extractWithClaude({
          documentId, bytes, mimeType, client: new Anthropic({ maxRetries: 1 }), signal: AbortSignal.timeout(EXTRACT_TIMEOUT_MS),
        });
        send({ stage: "extracted", model: record.model, latency_ms: record.latency_ms, parse_error: record.parse_error });
        // An upload is checked against the whole demo inbox. A re-run inbox document is checked against the
        // inbox as it stood when that document first arrived, so it reproduces its original decision
        // instead of being held as a duplicate of itself.
        const sample = sampleId ? getItem(sampleId)! : null;
        const history = sample ? processed.filter((p) => p.received_at < sample.received_at) : processed;
        const result = processSingle(record, master, history);
        send({ stage: "routed", result, rows: rawRows(result, sample ? `re-run of ${sample.id}` : "upload") });
      } catch (e) {
        const err = e as Error;
        console.error(`[extract] ${documentId}: ${err.name} ${err.message.slice(0, 300)}`);
        const message =
          err.name === "TimeoutError" || err instanceof Anthropic.APIConnectionTimeoutError
            ? "The model took too long to respond. Please try again."
            : err instanceof Anthropic.RateLimitError || (err instanceof Anthropic.APIError && (err.status ?? 0) >= 500)
              ? "The model is busy right now. Please try again in a minute."
              : "Extraction failed. Please try another file.";
        send({ stage: "error", error: message });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
}
