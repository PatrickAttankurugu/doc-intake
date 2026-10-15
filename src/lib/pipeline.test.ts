import { describe, expect, it } from "vitest";
import inboxJson from "../../data/ground-truth.json";
import masterJson from "../../data/supplier-master.json";
import { findTransposition, ibanIsValid, isQrIban, qrReferenceIsValid, swissUidIsValid } from "./identifiers";
import { processBatch } from "./pipeline";
import type { Extraction, ExtractionRecord, InboxItem, SupplierVersion } from "./types";

const inbox = inboxJson as InboxItem[];
const master = masterJson as SupplierVersion[];

describe("identifiers", () => {
  it("validates IBANs with mod-97", () => {
    expect(ibanIsValid("CH93 0076 2011 6238 5295 7")).toBe(true); // published example
    expect(ibanIsValid("CH93 0076 2011 6238 5295 8")).toBe(false);
    expect(ibanIsValid("DE89 3704 0044 0532 0130 00")).toBe(true);
  });
  it("detects an adjacent transposition", () => {
    expect(findTransposition("CH9300762011623852975".replace("2975", "2795"), ["CH9300762011623852975"])).toBe("CH9300762011623852975");
    expect(findTransposition("CH9300762011623852975", ["CH5604835012345678009"])).toBeNull();
  });
  it("recognises QR-IBANs and QR references", () => {
    expect(isQrIban("CH44 3199 9123 0008 8901 2")).toBe(true);
    expect(isQrIban("CH93 0076 2011 6238 5295 7")).toBe(false);
    expect(qrReferenceIsValid("21 00000 00003 13947 14300 09017")).toBe(true); // SIX example
    expect(qrReferenceIsValid("21 00000 00003 13947 14300 09018")).toBe(false);
  });
  it("checks Swiss UID check digits", () => {
    expect(swissUidIsValid("CHE-116.281.710 MWST")).toBe(true);
    expect(swissUidIsValid("CHE-116.281.711")).toBe(false);
  });
});

// Feed the ground truth through the pipeline as if extraction were perfect.
// This isolates the rules: every planted problem must be caught and nothing else flagged.
function perfectRecord(item: InboxItem): ExtractionRecord {
  const t = item.truth;
  const rates = t.prices_include_vat ? [2.6] : [...new Set(t.lines.map((l) => l.vat_rate ?? 0))];
  const parsed: Extraction = {
    document_type: t.document_type as Extraction["document_type"],
    supplier_name: t.supplier_name,
    supplier_vat_id: t.supplier_vat_id,
    invoice_number: t.invoice_number,
    invoice_date: t.invoice_date,
    due_date: t.due_date,
    currency: t.currency,
    prices_include_vat: t.prices_include_vat,
    reverse_charge: t.currency === "EUR",
    lines: t.lines,
    vat_summary: t.currency === "EUR" ? [] : rates.filter((r) => r > 0).map((rate) => {
      const base = t.lines.filter((l) => t.prices_include_vat || l.vat_rate === rate).reduce((a, l) => a + l.line_amount, 0);
      const adjusted = item.id === "inv-005" ? t.subtotal_net! : base;
      const vat = t.prices_include_vat ? adjusted - adjusted / (1 + rate / 100) : (adjusted * rate) / 100;
      return { rate, base: adjusted, vat_amount: Math.round(vat * 100) / 100 };
    }),
    subtotal_net: t.subtotal_net,
    total_vat: t.total_vat,
    total_gross: t.total_gross,
    iban: t.iban,
    payment_reference: t.payment_reference,
    related_document: t.related_document,
    field_confidence: { supplier_name: 1, invoice_number: 1, invoice_date: 1, total_gross: 1, iban: 1, lines: 1 },
    uncertain: [],
  };
  return {
    document_id: item.id, source_sha256: "", source_bytes: 0, mime_type: "image/jpeg", model: "truth",
    prompt_version: "truth", extracted_at: "", latency_ms: 0, input_tokens: 0, output_tokens: 0,
    raw_response: "", parsed, parse_error: null,
  };
}

describe("pipeline on perfect extraction", () => {
  const processed = processBatch(inbox.map((i) => ({ id: i.id, received_at: i.received_at, record: perfectRecord(i) })), master);
  for (const item of inbox) {
    it(`${item.id} routes to ${item.expected_route} and raises exactly its planted flags`, () => {
      const p = processed.find((d) => d.id === item.id)!;
      expect(p.route).toBe(item.expected_route);
      const failed = p.checks.filter((c) => c.status === "fail").map((c) => c.id).sort();
      expect(failed).toEqual([...item.expected_flags].sort());
    });
  }
});
