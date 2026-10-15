import { createHash } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { EXTRACTION_PROMPT, PROMPT_VERSION } from "./extraction-spec";
import { ExtractionSchema, type ExtractionRecord } from "./types";

export const CLAUDE_MODEL = process.env.CLAUDE_MODEL ?? "claude-opus-5-5";

const num = { type: ["number", "null"] } as const;
const str = { type: ["string", "null"] } as const;
const text = { type: "string" } as const;
const number = { type: "number" } as const;
const obj = (properties: Record<string, unknown>, optional: string[] = []) => ({
  type: "object",
  properties,
  required: Object.keys(properties).filter((k) => !optional.includes(k)),
  additionalProperties: false,
});

// The same contract as the Gemini responseSchema in extraction-spec.ts, in JSON Schema form.
// The API caps a schema at 16 union-typed fields, so only fields the checks read are nullable
// (an explicit null means "not printed"); descriptive header fields are simply omitted when absent.
export const JSON_SCHEMA = obj(
  {
    document_type: { type: "string", enum: ["invoice", "credit_note", "payment_reminder", "receipt", "other"] },
    language: text,
    supplier_name: str,
    supplier_address: text,
    supplier_vat_id: text,
    buyer_name: text,
    invoice_number: str,
    invoice_date: str,
    due_date: text,
    currency: str,
    prices_include_vat: { type: "boolean" },
    reverse_charge: { type: "boolean" },
    lines: { type: "array", items: obj({ description: text, quantity: num, unit_price: num, vat_rate: num, line_amount: num }) },
    vat_summary: { type: "array", items: obj({ rate: number, base: number, vat_amount: number }) },
    subtotal_net: num,
    total_vat: num,
    total_gross: num,
    iban: str,
    payment_reference: text,
    related_document: text,
      field_confidence: obj({
      supplier_name: number,
      invoice_number: number,
      invoice_date: number,
      total_gross: number,
      iban: number,
      lines: number,
    }),
    uncertain: { type: "array", items: text },
  },
  ["language", "supplier_address", "supplier_vat_id", "buyer_name", "due_date", "payment_reference", "related_document"],
);

type ImageType = "image/jpeg" | "image/png" | "image/webp";

function sourceBlock(bytes: Uint8Array, mimeType: string): Anthropic.Beta.BetaContentBlockParam {
  const data = Buffer.from(bytes).toString("base64");
  if (mimeType === "application/pdf") {
    return { type: "document", source: { type: "base64", media_type: "application/pdf", data } };
  }
  return { type: "image", source: { type: "base64", media_type: mimeType as ImageType, data } };
}

/**
 * Send one document to Claude and return a raw-layer record.
 * Never throws on bad model output: a parse failure or refusal is data, recorded and routed to review.
 * Throws only on transport or API errors, which the caller should retry or surface.
 */
export async function extractWithClaude(opts: {
  documentId: string;
  bytes: Uint8Array;
  mimeType: string;
  model?: string;
  client?: Anthropic;
  signal?: AbortSignal;
}): Promise<ExtractionRecord> {
  const model = opts.model ?? CLAUDE_MODEL;
  const client = opts.client ?? new Anthropic({ maxRetries: 1 });
  const started = Date.now();
  const response = await client.beta.messages.create(
    {
      model,
      max_tokens: 16000,
      // Transcription, not reasoning: low effort keeps latency down without hurting field accuracy.
      output_config: { effort: "low", format: { type: "json_schema", schema: JSON_SCHEMA } },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{ role: "user", content: [sourceBlock(opts.bytes, opts.mimeType), { type: "text", text: EXTRACTION_PROMPT }] }],
    },
    { signal: opts.signal },
  );

  const text = response.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  let parsed: ExtractionRecord["parsed"] = null;
  let parseError: string | null = null;
  if (response.stop_reason === "refusal") {
    parseError = `Model declined: ${response.stop_details?.category ?? "no category"}`;
  } else if (response.stop_reason === "max_tokens") {
    parseError = "Output truncated at max_tokens";
  } else {
    try {
      const result = ExtractionSchema.safeParse(JSON.parse(text));
      if (result.success) parsed = result.data;
      else parseError = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    } catch (e) {
      parseError = `Invalid JSON: ${(e as Error).message}`;
    }
  }

  return {
    document_id: opts.documentId,
    source_sha256: createHash("sha256").update(opts.bytes).digest("hex"),
    source_bytes: opts.bytes.byteLength,
    mime_type: opts.mimeType,
    model: response.model,
    prompt_version: PROMPT_VERSION,
    extracted_at: new Date().toISOString(),
    latency_ms: Date.now() - started,
    input_tokens: response.usage.input_tokens,
    output_tokens: response.usage.output_tokens,
    raw_response: text,
    parsed,
    parse_error: parseError,
  };
}
