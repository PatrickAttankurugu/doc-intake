import { createHash } from "node:crypto";
import { EXTRACTION_PROMPT, PROMPT_VERSION, RESPONSE_SCHEMA } from "./extraction-spec";
import { ExtractionSchema, type ExtractionRecord } from "./types";

export const DEFAULT_MODEL = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  error?: { message?: string };
};

/**
 * Send one document to Gemini and return a raw-layer record.
 * Never throws on bad model output: a parse failure is data, recorded and routed to review.
 * Throws only on transport or API errors, which the caller should retry or surface.
 */
export async function extractDocument(opts: {
  documentId: string;
  bytes: Uint8Array;
  mimeType: string;
  model?: string;
  apiKey: string;
  signal?: AbortSignal;
}): Promise<ExtractionRecord> {
  const model = opts.model ?? DEFAULT_MODEL;
  const started = Date.now();
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      signal: opts.signal,
      headers: { "content-type": "application/json", "x-goog-api-key": opts.apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { inline_data: { mime_type: opts.mimeType, data: Buffer.from(opts.bytes).toString("base64") } },
              { text: EXTRACTION_PROMPT },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMA,
        },
      }),
    },
  );
  const body = (await res.json()) as GeminiResponse;
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${body.error?.message ?? "unknown error"}`);

  const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  let parsed: ExtractionRecord["parsed"] = null;
  let parseError: string | null = null;
  try {
    const result = ExtractionSchema.safeParse(JSON.parse(text));
    if (result.success) parsed = result.data;
    else parseError = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  } catch (e) {
    parseError = `Invalid JSON: ${(e as Error).message}`;
  }

  return {
    document_id: opts.documentId,
    source_sha256: createHash("sha256").update(opts.bytes).digest("hex"),
    source_bytes: opts.bytes.byteLength,
    mime_type: opts.mimeType,
    model,
    prompt_version: PROMPT_VERSION,
    extracted_at: new Date().toISOString(),
    latency_ms: Date.now() - started,
    input_tokens: body.usageMetadata?.promptTokenCount ?? null,
    output_tokens: body.usageMetadata?.candidatesTokenCount ?? null,
    raw_response: text,
    parsed,
    parse_error: parseError,
  };
}
