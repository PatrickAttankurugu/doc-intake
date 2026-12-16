import { describe, expect, it } from "vitest";
import { cleanInvoice, master, recordFor } from "../test/fixtures";
import { decideRoute, matchSupplier, runChecks, type SeenDocument } from "./checks";
import type { CheckResult, Extraction } from "./types";

const RECEIVED = "2026-09-05T08:00:00Z";

function check(x: Extraction, id: string, seen: SeenDocument[] = []): CheckResult {
  const { checks } = runChecks({ record: recordFor(x), master, seen, receivedAt: RECEIVED });
  const c = checks.find((c) => c.id === id);
  if (!c) throw new Error(`no check ${id}`);
  return c;
}

describe("baseline", () => {
  it("the stored clean invoice passes every check and routes to approve", () => {
    const { checks } = runChecks({ record: recordFor(cleanInvoice()), master, seen: [], receivedAt: RECEIVED });
    expect(checks.filter((c) => c.status === "fail")).toEqual([]);
    expect(decideRoute(checks).route).toBe("approve");
  });
  it("an unparseable record fails the schema check and goes to review", () => {
    const rec = { ...recordFor(cleanInvoice()), parsed: null, parse_error: "bad json" };
    const { checks } = runChecks({ record: rec, master, seen: [], receivedAt: RECEIVED });
    expect(checks).toHaveLength(1);
    expect(decideRoute(checks)).toEqual({ route: "review", reasons: ["Unreadable model output"] });
  });
});

describe("VAT arithmetic", () => {
  it("fails when a VAT amount does not recompute from base and rate", () => {
    const x = cleanInvoice();
    x.vat_summary = [{ rate: 8.1, base: 2600, vat_amount: 201.6 }];
    expect(check(x, "vat_math").status).toBe("fail");
  });
  it("fails when VAT lines do not sum to total VAT", () => {
    const x = cleanInvoice();
    x.total_vat = 220.6;
    x.total_gross = 2820.6;
    expect(check(x, "vat_math").detail).toMatch(/VAT lines sum to 210.60/);
  });
  it("fails when net + VAT is not gross", () => {
    const x = cleanInvoice();
    x.total_gross = 2900;
    expect(check(x, "vat_math").detail).toMatch(/is not the gross/);
  });
  it("tolerates rounding within five cents", () => {
    const x = cleanInvoice();
    x.vat_summary = [{ rate: 8.1, base: 2600, vat_amount: 210.64 }];
    x.total_vat = 210.64;
    x.total_gross = 2810.64;
    expect(check(x, "vat_math").status).toBe("pass");
  });
  it("computes VAT out of a VAT-inclusive base", () => {
    const x = cleanInvoice();
    x.prices_include_vat = true;
    x.vat_summary = [{ rate: 8.1, base: 108.1, vat_amount: 8.1 }];
    x.total_vat = 8.1;
    expect(check(x, "vat_math").status).toBe("pass");
  });
  it("reverse charge passes with no VAT and fails with VAT charged", () => {
    const x = cleanInvoice();
    x.reverse_charge = true;
    x.total_vat = 0;
    expect(check(x, "vat_math").status).toBe("pass");
    x.total_vat = 12;
    expect(check(x, "vat_math").status).toBe("fail");
  });
  it("flags a pre-2024 Swiss rate on a document dated after the reform", () => {
    const x = cleanInvoice();
    x.lines = x.lines.map((l) => ({ ...l, vat_rate: 7.7 }));
    x.vat_summary = [{ rate: 7.7, base: 2600, vat_amount: 200.2 }];
    x.total_vat = 200.2;
    x.total_gross = 2800.2;
    expect(check(x, "vat_rate_valid").status).toBe("fail");
    expect(check(x, "vat_math").status).toBe("pass");
  });
  it("flags lines that do not add up to the subtotal", () => {
    const x = cleanInvoice();
    x.subtotal_net = 2700;
    expect(check(x, "line_sum").status).toBe("fail");
  });
});

describe("identifier checks inside the rules", () => {
  it("fails a Swiss VAT number with a bad check digit", () => {
    const x = cleanInvoice();
    x.supplier_vat_id = "CHE-016.613.184 MWST";
    expect(check(x, "vat_id").status).toBe("fail");
  });
  it("fails an IBAN that breaks mod-97 and names the on-file IBAN when it is a swap", () => {
    const x = cleanInvoice();
    x.iban = "CH1030808526018159038";
    const c = check(x, "iban_checksum");
    expect(c.status).toBe("fail");
    expect(c.detail).toMatch(/two adjacent digits swapped/);
  });
  it("fails a QR-IBAN without a valid QR reference", () => {
    const x = cleanInvoice();
    x.payment_reference = "12 15472 80385 28084 14852 53880";
    expect(check(x, "payment_reference").status).toBe("fail");
  });
});

describe("supplier and bank history", () => {
  it("matches a supplier by VAT number before name", () => {
    const x = cleanInvoice();
    x.supplier_name = "Some other name";
    expect(matchSupplier(x, master)?.supplier_id).toBe("S001");
  });
  it("holds a valid IBAN that was never on file for the supplier", () => {
    const x = cleanInvoice();
    x.iban = "CH9300762011623852957";
    x.payment_reference = null;
    const c = check(x, "bank_account_history");
    expect(c).toMatchObject({ status: "fail", severity: "hold" });
  });
});

describe("duplicate detection", () => {
  const prior = (over: Partial<SeenDocument> = {}): SeenDocument => ({
    id: "prev", supplier_id: "S001", invoice_number: "2026-0418", invoice_date: "2026-09-01", total_gross: 2810.6, document_type: "invoice", ...over,
  });
  it("holds the same invoice number from the same supplier", () => {
    expect(check(cleanInvoice(), "duplicate", [prior({ total_gross: 1 })])).toMatchObject({ status: "fail", severity: "hold" });
  });
  it("ignores spacing and case in the invoice number", () => {
    expect(check(cleanInvoice(), "duplicate", [prior({ invoice_number: " 2026-0418 ", total_gross: 1 })]).status).toBe("fail");
  });
  it("holds the same amount within 14 days under a different number", () => {
    const c = check(cleanInvoice(), "duplicate", [prior({ invoice_number: "X-1", invoice_date: "2026-08-20" })]);
    expect(c.detail).toMatch(/within 14 days/);
  });
  it("does not flag the same amount more than 14 days apart", () => {
    expect(check(cleanInvoice(), "duplicate", [prior({ invoice_number: "X-1", invoice_date: "2026-08-10" })]).status).toBe("pass");
  });
  it("does not flag a different supplier", () => {
    expect(check(cleanInvoice(), "duplicate", [prior({ supplier_id: "S002" })]).status).toBe("pass");
  });
  it("links a credit note to its original invoice and does not flag it", () => {
    const x = cleanInvoice();
    x.document_type = "credit_note";
    x.invoice_number = "GS-1";
    x.related_document = "2026-0418";
    expect(check(x, "duplicate", [prior()]).status).toBe("pass");
  });
  it("sends a reminder whose original never arrived to review, not hold", () => {
    const x = cleanInvoice();
    x.document_type = "payment_reminder";
    expect(check(x, "duplicate")).toMatchObject({ status: "fail", severity: "review" });
  });
});

describe("routing", () => {
  const c = (id: string, status: CheckResult["status"], severity: CheckResult["severity"]): CheckResult => ({ id, label: id, status, severity, detail: "" });
  it("approves when nothing fails; notes and skips do not block", () => {
    expect(decideRoute([c("a", "pass", "review"), c("b", "warn", "info"), c("c", "skip", "info")])).toEqual({ route: "approve", reasons: [] });
  });
  it("sends review-severity failures to review with readable reasons", () => {
    expect(decideRoute([c("vat_math", "fail", "review"), c("line_sum", "fail", "review")]))
      .toEqual({ route: "review", reasons: ["VAT does not recompute", "Lines do not add up"] });
  });
  it("a single hold-severity failure wins over review failures and lists only hold reasons", () => {
    expect(decideRoute([c("vat_math", "fail", "review"), c("duplicate", "fail", "hold")]))
      .toEqual({ route: "hold", reasons: ["Duplicate of an earlier document"] });
  });
});
