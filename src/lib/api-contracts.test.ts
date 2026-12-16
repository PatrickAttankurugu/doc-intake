import { describe, expect, it } from "vitest";
import { storedRecord } from "../test/fixtures";
import { exportRows, runRules } from "./api-contracts";
import { master, processed } from "./data";

describe("rules endpoint contract", () => {
  it("routes a stored extraction exactly as the batch did", () => {
    const rec = storedRecord("inv-011");
    const history = processed.filter((p) => p.received_at < processed.find((x) => x.id === "inv-011")!.received_at);
    const out = runRules({ record: rec }, master, history);
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.result.route).toBe(processed.find((p) => p.id === "inv-011")!.route);
      expect(out.ledger_row.approved_by).toBeNull();
    }
  });
  it("accepts a minimal record from an external extractor and fills defaults", () => {
    const out = runRules({ record: { document_id: "n8n-1", parsed: storedRecord("inv-001").parsed } }, master, []);
    expect(out.ok && out.result.record.model).toBe("external");
  });
  it("rejects a body whose extraction breaks the contract", () => {
    const parsed = { ...storedRecord("inv-001").parsed, document_type: "poem" };
    const out = runRules({ record: { document_id: "x", parsed } }, master, []);
    expect(out.ok).toBe(false);
  });
});

describe("export endpoint contract", () => {
  it("re-checks decisions on the server and drops any that break the policy", () => {
    const out = exportRows({
      format: "csv",
      decisions: [
        { document_id: "inv-001", decision: "approved", reviewer: "R. Reviewer", note: "", decided_at: "2026-12-16T09:00:00Z" },
        { document_id: "inv-006", decision: "approved", reviewer: "R. Reviewer", note: "pay it", decided_at: "2026-12-16T09:00:00Z" },
      ],
    }, processed);
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.rows.map((r) => r.document_id)).toEqual(["inv-001"]);
      expect(out.dropped).toBe(1);
    }
  });
  it("rejects an unknown format", () => {
    expect(exportRows({ format: "pdf", decisions: [] }, processed).ok).toBe(false);
  });
});
