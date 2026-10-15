// The extraction contract: one prompt version + one output schema.
// Any change to either bumps PROMPT_VERSION so stored outputs stay traceable
// to the exact instructions that produced them.

export const PROMPT_VERSION = "ap-extract/v4";

export const EXTRACTION_PROMPT = `You are the extraction step of an accounts-payable pipeline.
Transcribe the document in the image into the JSON schema. Rules:

1. Transcribe exactly what is printed. Never correct arithmetic, never recompute a total,
   never fill a value that is not printed. Use null for anything absent or unreadable.
   Downstream checks rely on you reporting the supplier's numbers, including their mistakes.
2. Numbers: plain decimals. Convert Swiss formatting (2'810.60) and German formatting
   (3.000,00) to 2810.60 and 3000.00. Credit notes keep the sign as printed.
3. Dates: ISO YYYY-MM-DD. Swiss and German dates are day.month.year.
4. IBAN: uppercase, no spaces. Copy it character by character even if it looks wrong.
5. vat_rate is a percent number (8.1, not 0.081). Use 0 for exempt or reverse-charge lines.
6. vat_summary: one entry per VAT rate printed in the totals block, as printed.
7. Payment reminders: document_type "payment_reminder", invoice_number and related_document
   are the original invoice number being chased.
8. Credit notes: related_document is the invoice they refer to.
9. line_amount is the amount printed on that line, exactly as printed. On till receipts it
   includes VAT; do not convert it to a net amount. Set prices_include_vat to true in that case.
   If a line prints no unit price, use null for unit_price.
10. field_confidence: your honest probability (0 to 1) that each field is exactly right.
    Go below 0.8 whenever a character was hard to read or you had to infer.
11. uncertain: short notes on anything you could not read clearly. Empty list if none.`;

const num = { type: "NUMBER", nullable: true } as const;
const str = { type: "STRING", nullable: true } as const;

// Gemini responseSchema (OpenAPI subset).
export const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    document_type: {
      type: "STRING",
      enum: ["invoice", "credit_note", "payment_reminder", "receipt", "other"],
    },
    language: str,
    supplier_name: str,
    supplier_address: str,
    supplier_vat_id: str,
    buyer_name: str,
    invoice_number: str,
    invoice_date: str,
    due_date: str,
    currency: str,
    prices_include_vat: { type: "BOOLEAN" },
    reverse_charge: { type: "BOOLEAN" },
    lines: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          description: str,
          quantity: num,
          unit_price: num,
          vat_rate: num,
          line_amount: num,
        },
        required: ["description", "quantity", "unit_price", "vat_rate", "line_amount"],
      },
    },
    vat_summary: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { rate: num, base: num, vat_amount: num },
        required: ["rate", "base", "vat_amount"],
      },
    },
    subtotal_net: num,
    total_vat: num,
    total_gross: num,
    iban: str,
    payment_reference: str,
    related_document: str,
    field_confidence: {
      type: "OBJECT",
      properties: {
        supplier_name: { type: "NUMBER" },
        invoice_number: { type: "NUMBER" },
        invoice_date: { type: "NUMBER" },
        total_gross: { type: "NUMBER" },
        iban: { type: "NUMBER" },
        lines: { type: "NUMBER" },
      },
      required: ["supplier_name", "invoice_number", "invoice_date", "total_gross", "iban", "lines"],
    },
    uncertain: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: [
    "document_type", "supplier_name", "invoice_number", "invoice_date", "currency",
    "prices_include_vat", "reverse_charge", "lines", "vat_summary", "subtotal_net",
    "total_vat", "total_gross", "iban", "field_confidence", "uncertain",
  ],
  propertyOrdering: [
    "document_type", "language", "supplier_name", "supplier_address", "supplier_vat_id",
    "buyer_name", "invoice_number", "invoice_date", "due_date", "currency",
    "prices_include_vat", "reverse_charge", "lines", "vat_summary", "subtotal_net",
    "total_vat", "total_gross", "iban", "payment_reference", "related_document",
    "field_confidence", "uncertain",
  ],
} as const;
