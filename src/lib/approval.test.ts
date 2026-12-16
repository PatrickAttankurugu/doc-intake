import { describe, expect, it } from "vitest";
import { applyDecisions, approvedRows, LEDGER_COLUMNS, toLedgerRow, validateDecision, type Decision } from "./approval";
import { processed } from "./data";

const doc = (id: string) => processed.find((p) => p.id === id)!;
const d = (document_id: string, decision: Decision["decision"], over: Partial<Decision> = {}): Decision => ({
  document_id, decision, reviewer: "A. Reviewer", note: "", decided_at: "2026-12-16T09:00:00Z", ...over,
});

describe("approval policy", () => {
  it("the demo batch has documents in every queue", () => {
    expect(new Set(processed.map((p) => p.route))).toEqual(new Set(["approve", "review", "hold"]));
  });
  it("approves a ready-to-post document with a named reviewer and no note", () => {
    expect(validateDecision(doc("inv-001"), d("inv-001", "approved"))).toEqual({ ok: true });
  });
  it("requires a named reviewer", () => {
    expect(validateDecision(doc("inv-001"), d("inv-001", "approved", { reviewer: " " })).ok).toBe(false);
  });
  it("requires a note to approve a document the rules sent to review", () => {
    expect(validateDecision(doc("inv-004"), d("inv-004", "approved")).ok).toBe(false);
    expect(validateDecision(doc("inv-004"), d("inv-004", "approved", { note: "Supplier reissued with 8.1%" })).ok).toBe(true);
  });
  it("never approves a payment hold from the queue", () => {
    const r = validateDecision(doc("inv-007"), d("inv-007", "approved", { note: "looks fine" }));
    expect(r.ok).toBe(false);
  });
  it("allows rejecting a hold with a note, not without", () => {
    expect(validateDecision(doc("inv-007"), d("inv-007", "rejected")).ok).toBe(false);
    expect(validateDecision(doc("inv-007"), d("inv-007", "rejected", { note: "New bank details not verified" })).ok).toBe(true);
  });
  it("rejects a decision addressed to another document or with a bad timestamp", () => {
    expect(validateDecision(doc("inv-001"), d("inv-002", "approved")).ok).toBe(false);
    expect(validateDecision(doc("inv-001"), d("inv-001", "approved", { decided_at: "yesterday" })).ok).toBe(false);
  });
});

describe("queue and export rows", () => {
  it("orders holds first, then review, then ready to post", () => {
    const routes = applyDecisions(processed, []).map((q) => q.doc.route);
    expect(routes.indexOf("approve")).toBeGreaterThan(routes.lastIndexOf("review"));
    expect(routes.indexOf("review")).toBeGreaterThan(routes.lastIndexOf("hold"));
  });
  it("the latest valid decision wins and invalid decisions are ignored", () => {
    const q = applyDecisions(processed, [
      d("inv-001", "approved", { decided_at: "2026-12-16T09:00:00Z" }),
      d("inv-001", "rejected", { note: "Wrong cost centre", decided_at: "2026-12-16T10:00:00Z" }),
      d("inv-007", "approved", { note: "override" }), // hold: ignored
      d("inv-002", "approved"),
    ]);
    const byId = new Map(q.map((x) => [x.doc.id, x.decision]));
    expect(byId.get("inv-001")?.decision).toBe("rejected");
    expect(byId.get("inv-007")).toBeNull();
    expect(approvedRows(q).map((r) => r.document_id)).toEqual(["inv-002"]);
  });
  it("exports nothing until someone approves", () => {
    expect(approvedRows(applyDecisions(processed, []))).toEqual([]);
  });
  it("a ledger row carries the full column set, the approver and the lineage", () => {
    const row = toLedgerRow(doc("inv-001"), d("inv-001", "approved", { note: "ok" }));
    expect(Object.keys(row)).toEqual([...LEDGER_COLUMNS]);
    expect(row).toMatchObject({ supplier_id: "S001", gross_amount: 2810.6, approved_by: "A. Reviewer", model: "claude-opus-5-5", rules_version: "rules/v1" });
    expect(row.source_sha256).toMatch(/^[0-9a-f]{64}$/);
  });
  it("credit notes export as negative amounts", () => {
    const row = toLedgerRow(doc("inv-009"), d("inv-009", "approved"));
    expect(row.document_type).toBe("credit_note");
    expect(row.gross_amount as number).toBeLessThan(0);
  });
  it("an unapproved row has no approver fields", () => {
    const row = toLedgerRow(doc("inv-001"), null);
    expect([row.approved_by, row.approved_at, row.approval_note]).toEqual([null, null, null]);
  });
});
