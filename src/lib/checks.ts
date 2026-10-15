import {
  compact, creditorReferenceIsValid, findTransposition, formatIban, ibanIsValid, isQrIban,
  qrReferenceIsValid, swissUidIsValid,
} from "./identifiers";
import type { CheckResult, Extraction, ExtractionRecord, SupplierVersion } from "./types";

const TOL = 0.05; // CHF/EUR tolerance for rounding differences
const CONFIDENCE_FLOOR = 0.8;
const SWISS_RATES = [0, 2.6, 3.8, 8.1]; // in force since 1 Jan 2024
const OLD_SWISS_RATES = [2.5, 3.7, 7.7]; // valid until 31 Dec 2023

const near = (a: number, b: number) => Math.abs(a - b) <= TOL + 1e-9;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const fmt = (n: number) => n.toFixed(2);

/** A previously seen document, used for duplicate detection. */
export type SeenDocument = {
  id: string;
  supplier_id: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  total_gross: number | null;
  document_type: string;
};

export type CheckContext = {
  record: ExtractionRecord;
  master: SupplierVersion[];
  seen: SeenDocument[];
  receivedAt: string;
};

const pass = (id: string, label: string, detail: string, severity: CheckResult["severity"] = "review"): CheckResult =>
  ({ id, label, status: "pass", severity, detail });
const fail = (id: string, label: string, detail: string, severity: CheckResult["severity"] = "review"): CheckResult =>
  ({ id, label, status: "fail", severity, detail });
const skip = (id: string, label: string, detail: string): CheckResult =>
  ({ id, label, status: "skip", severity: "info", detail });
const note = (id: string, label: string, detail: string): CheckResult =>
  ({ id, label, status: "warn", severity: "info", detail });

const normaliseName = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/\b(ag|sa|gmbh|sarl|sàrl|ltd|llc|inc)\b/g, "").replace(/[^a-z0-9]/g, "");

export function matchSupplier(x: Extraction, master: SupplierVersion[]): SupplierVersion | null {
  const current = master.filter((m) => m.is_current);
  const vat = x.supplier_vat_id?.replace(/\D/g, "");
  if (vat && vat.length >= 9) {
    const byVat = current.find((m) => m.vat_id?.replace(/\D/g, "") === vat);
    if (byVat) return byVat;
  }
  if (x.supplier_name) {
    const n = normaliseName(x.supplier_name);
    const byName = current.find((m) => normaliseName(m.name) === n);
    if (byName) return byName;
  }
  return null;
}

export function runChecks(ctx: CheckContext): { checks: CheckResult[]; supplier: SupplierVersion | null } {
  const { record } = ctx;
  const x = record.parsed;
  if (!x) {
    return {
      supplier: null,
      checks: [fail("schema", "Model output matches schema", `Output rejected: ${record.parse_error}`)],
    };
  }
  const checks: CheckResult[] = [pass("schema", "Model output matches schema", "Parsed and type-checked against the extraction schema.")];
  const supplier = matchSupplier(x, ctx.master);

  // 1. Required fields
  const missing = (["supplier_name", "invoice_number", "invoice_date", "currency", "total_gross"] as const)
    .filter((k) => x[k] === null || x[k] === "");
  checks.push(missing.length
    ? fail("required_fields", "Required fields present", `Missing: ${missing.join(", ")}.`)
    : pass("required_fields", "Required fields present", "Supplier, number, date, currency and total all present."));

  // 2. Extraction confidence
  // Only fields that carry a value can be wrong; an absent IBAN on a receipt is not "low confidence".
  const present: Record<string, boolean> = {
    supplier_name: !!x.supplier_name, invoice_number: !!x.invoice_number, invoice_date: !!x.invoice_date,
    total_gross: x.total_gross !== null, iban: !!x.iban, lines: x.lines.length > 0,
  };
  const conf = Object.entries(x.field_confidence).filter(([k, v]) => present[k] && v < CONFIDENCE_FLOOR);
  if (conf.length) {
    checks.push(fail("confidence", "Extraction confidence", `Low confidence on ${conf.map(([k, v]) => `${k} (${v.toFixed(2)})`).join(", ")}.`));
  } else if (x.uncertain.length) {
    checks.push(note("confidence", "Extraction confidence", `Model notes: ${x.uncertain.join("; ")}`));
  } else {
    checks.push(pass("confidence", "Extraction confidence", `All key fields at or above ${CONFIDENCE_FLOOR}.`));
  }

  // 3. Line arithmetic and line sum
  const lineErrors = x.lines.filter((l) => l.quantity !== null && l.unit_price !== null && l.line_amount !== null
    && !near(l.quantity * l.unit_price, l.line_amount));
  const lineTotal = sum(x.lines.map((l) => l.line_amount ?? 0));
  const target = x.prices_include_vat ? x.total_gross : x.subtotal_net;
  if (!x.lines.length || target === null) {
    checks.push(skip("line_sum", "Lines add up", "No line items or no subtotal to compare."));
  } else if (lineErrors.length) {
    checks.push(fail("line_sum", "Lines add up", `Quantity x price does not equal the amount on: ${lineErrors.map((l) => `"${l.description}"`).join(", ")}.`));
  } else if (!near(lineTotal, target)) {
    checks.push(fail("line_sum", "Lines add up",
      `Lines sum to ${fmt(lineTotal)} but the document states ${x.prices_include_vat ? "a total" : "a net subtotal"} of ${fmt(target)} (difference ${fmt(target - lineTotal)}).`));
  } else {
    checks.push(pass("line_sum", "Lines add up", `${x.lines.length} lines sum to ${fmt(lineTotal)}, matching the document.`));
  }

  // 4. VAT arithmetic
  if (x.reverse_charge) {
    checks.push(x.total_vat === null || near(x.total_vat, 0)
      ? pass("vat_math", "VAT arithmetic", "Reverse charge: no VAT charged, as expected.")
      : fail("vat_math", "VAT arithmetic", `Reverse charge stated but VAT of ${fmt(x.total_vat)} charged.`));
  } else {
    const problems: string[] = [];
    for (const v of x.vat_summary) {
      if (v.rate === null || v.vat_amount === null) continue;
      if (v.base !== null) {
        const expected = x.prices_include_vat ? v.base - v.base / (1 + v.rate / 100) : (v.base * v.rate) / 100;
        if (!near(expected, v.vat_amount)) problems.push(`${v.rate}% of ${fmt(v.base)} is ${fmt(expected)}, document says ${fmt(v.vat_amount)}`);
      }
    }
    if (x.total_vat !== null && x.vat_summary.length) {
      const s = sum(x.vat_summary.map((v) => v.vat_amount ?? 0));
      if (!near(s, x.total_vat)) problems.push(`VAT lines sum to ${fmt(s)}, total VAT says ${fmt(x.total_vat)}`);
    }
    if (!x.prices_include_vat && x.subtotal_net !== null && x.total_vat !== null && x.total_gross !== null
      && !near(x.subtotal_net + x.total_vat, x.total_gross)) {
      problems.push(`net ${fmt(x.subtotal_net)} + VAT ${fmt(x.total_vat)} is not the gross ${fmt(x.total_gross)}`);
    }
    checks.push(problems.length
      ? fail("vat_math", "VAT arithmetic", problems.join("; ") + ".")
      : pass("vat_math", "VAT arithmetic", "Every VAT amount recomputes from its base and rate; net + VAT = gross."));
  }

  // 5. VAT rates legal for the document date
  const isSwiss = supplier ? supplier.country === "CH" : (x.supplier_vat_id ?? "").toUpperCase().startsWith("CHE");
  const rates = [...new Set([...x.lines.map((l) => l.vat_rate), ...x.vat_summary.map((v) => v.rate)]
    .filter((r): r is number => r !== null))];
  if (!isSwiss || x.reverse_charge) {
    checks.push(skip("vat_rate_valid", "VAT rates valid in Switzerland", "Foreign supplier: Swiss VAT rates do not apply."));
  } else {
    const old = rates.filter((r) => OLD_SWISS_RATES.includes(r));
    const unknown = rates.filter((r) => !SWISS_RATES.includes(r) && !OLD_SWISS_RATES.includes(r));
    const postReform = (x.invoice_date ?? "9999") >= "2024-01-01";
    if (old.length && postReform) {
      checks.push(fail("vat_rate_valid", "VAT rates valid in Switzerland",
        `${old.join("%, ")}% ended on 31 Dec 2023. From 1 Jan 2024 the rates are 8.1%, 3.8% and 2.6%. Ask the supplier for a corrected invoice before reclaiming input VAT.`));
    } else if (unknown.length) {
      checks.push(fail("vat_rate_valid", "VAT rates valid in Switzerland", `${unknown.join("%, ")}% is not a Swiss VAT rate.`));
    } else {
      checks.push(pass("vat_rate_valid", "VAT rates valid in Switzerland", `Rates used: ${rates.map((r) => `${r}%`).join(", ") || "none"}.`));
    }
  }

  // 6. Supplier VAT identifier
  const vatId = x.supplier_vat_id?.trim();
  if (!vatId) {
    checks.push(note("vat_id", "Supplier VAT number", "No VAT number printed. Input VAT cannot be reclaimed without it."));
  } else if (/^CHE/i.test(vatId)) {
    checks.push(swissUidIsValid(vatId)
      ? pass("vat_id", "Supplier VAT number", `${vatId}: Swiss UID check digit is valid.`)
      : fail("vat_id", "Supplier VAT number", `${vatId}: Swiss UID check digit is wrong.`));
  } else if (/^DE\s?\d{9}$/i.test(compact(vatId))) {
    checks.push(pass("vat_id", "Supplier VAT number", `${vatId}: valid German format (verify live via VIES in production).`));
  } else {
    checks.push(note("vat_id", "Supplier VAT number", `${vatId}: format not recognised.`));
  }

  // 7. Supplier master match
  checks.push(supplier
    ? pass("supplier_match", "Supplier known", `Matched ${supplier.supplier_id} ${supplier.name} by ${x.supplier_vat_id && supplier.vat_id && supplier.vat_id.replace(/\D/g, "") === x.supplier_vat_id.replace(/\D/g, "") ? "VAT number" : "name"}.`)
    : fail("supplier_match", "Supplier known", `"${x.supplier_name ?? "unknown"}" is not in the supplier master. Onboard or treat as an expense claim.`));

  // 8. IBAN checksum
  const ibanOk = x.iban ? ibanIsValid(x.iban) : false;
  if (!x.iban) {
    checks.push(x.document_type === "invoice" || x.document_type === "payment_reminder"
      ? note("iban_checksum", "IBAN checksum", supplier?.iban ? "No IBAN on the document; payment would use the IBAN on file." : "No IBAN on the document and none on file.")
      : skip("iban_checksum", "IBAN checksum", "No payment details on this document type."));
  } else if (ibanOk) {
    checks.push(pass("iban_checksum", "IBAN checksum", `${formatIban(x.iban)} passes the mod-97 check.`));
  } else {
    const known = ctx.master.map((m) => m.iban).filter((i): i is string => !!i);
    const t = findTransposition(x.iban, known);
    checks.push(fail("iban_checksum", "IBAN checksum",
      `${formatIban(x.iban)} fails the mod-97 check.${t ? ` It is the IBAN on file (${formatIban(t)}) with two adjacent digits swapped: a typing error, not a new account.` : ""}`));
  }

  // 9. Bank account history (SCD type 2): payment diversion control
  if (!x.iban || !ibanOk || !supplier) {
    checks.push(skip("bank_account_history", "Bank account on file", !supplier ? "Needs a known supplier." : "Needs a valid IBAN."));
  } else {
    const versions = ctx.master.filter((m) => m.supplier_id === supplier.supplier_id);
    const hit = versions.find((m) => m.iban && compact(m.iban) === compact(x.iban!));
    if (hit?.is_current) {
      checks.push(pass("bank_account_history", "Bank account on file", `Matches the current account on file (valid from ${hit.valid_from}).`, "hold"));
    } else if (hit) {
      checks.push(fail("bank_account_history", "Bank account on file",
        `Matches an account this supplier closed: valid ${hit.valid_from} to ${hit.valid_to}. The current account on file is ${formatIban(supplier.iban ?? "")}. Likely an outdated template; confirm before paying.`, "hold"));
    } else {
      checks.push(fail("bank_account_history", "Bank account on file",
        `This IBAN has never been on file for ${supplier.name}. New bank details on an invoice are the classic payment-diversion pattern. Verify by calling the supplier on the number already on file, not one on the invoice.`, "hold"));
    }
  }

  // 10. Payment reference
  if (x.iban && isQrIban(x.iban)) {
    checks.push(x.payment_reference && qrReferenceIsValid(x.payment_reference)
      ? pass("payment_reference", "Payment reference", "QR-IBAN with a valid 27-digit QR reference (mod-10 check passes).")
      : fail("payment_reference", "Payment reference", "A QR-IBAN requires a valid QR reference; the bank will reject this payment."));
  } else if (x.payment_reference && /^RF/i.test(compact(x.payment_reference))) {
    checks.push(creditorReferenceIsValid(x.payment_reference)
      ? pass("payment_reference", "Payment reference", "Creditor reference (ISO 11649) check passes.")
      : fail("payment_reference", "Payment reference", "Creditor reference fails its check digits."));
  } else {
    checks.push(skip("payment_reference", "Payment reference", "No structured reference required."));
  }

  // 11. Dates
  const dateProblems: string[] = [];
  const isDate = (d: string | null | undefined) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  if (!isDate(x.invoice_date)) dateProblems.push(`document date "${x.invoice_date}" is not a valid date`);
  else if (x.invoice_date! > ctx.receivedAt.slice(0, 10)) dateProblems.push(`dated ${x.invoice_date}, after it was received`);
  if (x.due_date && isDate(x.due_date) && isDate(x.invoice_date) && x.due_date < x.invoice_date!) dateProblems.push("due date is before the document date");
  checks.push(dateProblems.length
    ? fail("dates", "Dates plausible", dateProblems.join("; ") + ".")
    : pass("dates", "Dates plausible", `Dated ${x.invoice_date}${x.due_date ? `, due ${x.due_date}` : ""}.`));

  // 12. Duplicates and document links
  const inv = x.invoice_number ? compact(x.invoice_number) : null;
  const sameSupplier = ctx.seen.filter((s) => supplier && s.supplier_id === supplier.supplier_id);
  const byNumber = sameSupplier.find((s) => inv && s.invoice_number && compact(s.invoice_number) === inv && s.document_type !== "credit_note");
  const byAmount = sameSupplier.find((s) => s.total_gross !== null && x.total_gross !== null && near(s.total_gross, x.total_gross)
    && s.invoice_date && x.invoice_date && Math.abs(Date.parse(s.invoice_date) - Date.parse(x.invoice_date)) <= 14 * 86400000);
  if (x.document_type === "credit_note") {
    const orig = x.related_document ? sameSupplier.find((s) => s.invoice_number && compact(s.invoice_number) === compact(x.related_document!)) : null;
    checks.push(orig
      ? pass("duplicate", "Not a duplicate", `Credit note linked to ${x.related_document} (${orig.id}); it will reduce that payable.`)
      : note("duplicate", "Not a duplicate", `Credit note refers to ${x.related_document ?? "no invoice"}, which is not in the system yet.`));
  } else if (byNumber) {
    checks.push(fail("duplicate", "Not a duplicate",
      `${x.document_type === "payment_reminder" ? "Reminder for" : "Same number as"} invoice ${x.invoice_number}, already received as ${byNumber.id}. Paying this would pay twice.`, "hold"));
  } else if (byAmount) {
    checks.push(fail("duplicate", "Not a duplicate", `Same supplier and amount as ${byAmount.id} within 14 days. Possible duplicate.`, "hold"));
  } else if (x.document_type === "payment_reminder") {
    checks.push(fail("duplicate", "Not a duplicate", `Reminder for invoice ${x.invoice_number}, which never reached the system. Find the original first.`));
  } else {
    checks.push(pass("duplicate", "Not a duplicate", `No earlier document from this supplier with the same number or amount.`, "hold"));
  }

  // 13. Accounting notes (never block)
  if (x.currency && x.currency !== "CHF") checks.push(note("currency", "Currency", `Invoiced in ${x.currency}; converted to CHF at the payment-date rate.`));
  if (x.reverse_charge) checks.push(note("reverse_charge", "Reverse charge", "Services from abroad: declare Swiss acquisition tax (Bezugsteuer) on the VAT return."));

  return { checks, supplier };
}

// Short, human reasons for a failed check, for queues and lists.
const REASON: Record<string, string> = {
  schema: "Unreadable model output",
  required_fields: "Missing required fields",
  confidence: "Low extraction confidence",
  line_sum: "Lines do not add up",
  vat_math: "VAT does not recompute",
  vat_rate_valid: "Invalid or outdated VAT rate",
  vat_id: "Invalid supplier VAT number",
  supplier_match: "Unknown supplier",
  iban_checksum: "Invalid IBAN",
  bank_account_history: "Bank details not on file",
  payment_reference: "Invalid payment reference",
  dates: "Implausible dates",
  duplicate: "Duplicate of an earlier document",
};

export function decideRoute(checks: CheckResult[]): { route: "approve" | "review" | "hold"; reasons: string[] } {
  const failed = checks.filter((c) => c.status === "fail");
  const holds = failed.filter((c) => c.severity === "hold");
  const why = (c: CheckResult) => REASON[c.id] ?? c.label;
  if (holds.length) return { route: "hold", reasons: holds.map(why) };
  if (failed.length) return { route: "review", reasons: failed.map(why) };
  return { route: "approve", reasons: [] };
}
