import { z } from "zod";

const n = z.number().nullable();
const s = z.string().nullable();

// Validates model output at the boundary. The model is an untrusted producer:
// anything that fails this parse is routed to review, never posted.
export const ExtractionSchema = z.object({
  document_type: z.enum(["invoice", "credit_note", "payment_reminder", "receipt", "other"]),
  language: s.optional(),
  supplier_name: s,
  supplier_address: s.optional(),
  supplier_vat_id: s.optional(),
  buyer_name: s.optional(),
  invoice_number: s,
  invoice_date: s,
  due_date: s.optional(),
  currency: s,
  prices_include_vat: z.boolean(),
  reverse_charge: z.boolean(),
  lines: z.array(
    z.object({ description: s, quantity: n, unit_price: n, vat_rate: n, line_amount: n }),
  ),
  vat_summary: z.array(z.object({ rate: n, base: n, vat_amount: n })),
  subtotal_net: n,
  total_vat: n,
  total_gross: n,
  iban: s,
  payment_reference: s.optional(),
  related_document: s.optional(),
  field_confidence: z.object({
    supplier_name: z.number(),
    invoice_number: z.number(),
    invoice_date: z.number(),
    total_gross: z.number(),
    iban: z.number(),
    lines: z.number(),
  }),
  uncertain: z.array(z.string()),
});

export type Extraction = z.infer<typeof ExtractionSchema>;

// Raw-layer record: what we store for every extraction, before any validation.
export type ExtractionRecord = {
  document_id: string;
  source_sha256: string;
  source_bytes: number;
  mime_type: string;
  model: string;
  prompt_version: string;
  extracted_at: string;
  latency_ms: number;
  input_tokens: number | null;
  output_tokens: number | null;
  raw_response: string; // exact model text, kept so any result can be replayed and audited
  parsed: Extraction | null;
  parse_error: string | null;
};

export type SupplierVersion = {
  supplier_sk: number;
  supplier_id: string;
  name: string;
  vat_id: string | null;
  iban: string | null;
  country: string;
  valid_from: string;
  valid_to: string | null;
  is_current: boolean;
  change_reason: string;
};

export type InboxItem = {
  id: string;
  file: string;
  received_at: string;
  channel: string;
  condition: string;
  scenario: string;
  expected_route: Route;
  expected_flags: string[];
  truth: {
    document_type: string;
    supplier_name: string;
    supplier_vat_id: string | null;
    invoice_number: string;
    invoice_date: string;
    due_date: string | null;
    currency: string;
    prices_include_vat: boolean;
    lines: { description: string; quantity: number; unit_price: number | null; vat_rate: number | null; line_amount: number }[];
    subtotal_net: number | null;
    total_vat: number | null;
    total_gross: number;
    iban: string | null;
    payment_reference: string | null;
    related_document: string | null;
  };
};

export type Route = "approve" | "review" | "hold";

export type CheckStatus = "pass" | "fail" | "warn" | "skip";

export type CheckResult = {
  id: string;
  label: string;
  status: CheckStatus;
  // What a failure does to the document: hold blocks payment, review needs a human, info is a note.
  severity: "hold" | "review" | "info";
  detail: string;
};

export type ProcessedDocument = {
  id: string;
  received_at: string;
  record: ExtractionRecord;
  extraction: Extraction | null;
  supplier: SupplierVersion | null;
  checks: CheckResult[];
  route: Route;
  reasons: string[];
};
