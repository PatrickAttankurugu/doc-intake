import { describe, expect, it } from "vitest";
import workflow from "../../n8n/ap-intake-workflow.json";
import { storedRecord } from "../test/fixtures";
import { runRules } from "./api-contracts";
import { master } from "./data";

type Node = { name: string; type: string; parameters: Record<string, unknown>; credentials?: unknown };
const nodes = workflow.nodes as Node[];
const connections = workflow.connections as Record<string, { main: { node: string }[][] }>;

describe("n8n workflow", () => {
  it("runs webhook, extraction API, rules API, then a sheet", () => {
    const types = nodes.map((n) => n.type);
    for (const t of ["n8n-nodes-base.webhook", "n8n-nodes-base.httpRequest", "n8n-nodes-base.code", "n8n-nodes-base.switch", "n8n-nodes-base.googleSheets", "n8n-nodes-base.respondToWebhook"]) {
      expect(types).toContain(t);
    }
    const urls = nodes.filter((n) => n.type === "n8n-nodes-base.httpRequest").map((n) => String(n.parameters.url));
    expect(urls.some((u) => u.endsWith("/api/extract"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/api/rules"))).toBe(true);
  });
  it("every connection points at a node that exists, and every node but the webhook has an input", () => {
    const names = new Set(nodes.map((n) => n.name));
    const targets = new Set<string>();
    for (const [from, c] of Object.entries(connections)) {
      expect(names.has(from)).toBe(true);
      for (const branch of c.main) for (const t of branch) { expect(names.has(t.node)).toBe(true); targets.add(t.node); }
    }
    for (const n of nodes) if (n.type !== "n8n-nodes-base.webhook") expect(targets.has(n.name)).toBe(true);
  });
  it("carries no credentials, tokens or keys", () => {
    expect(nodes.every((n) => n.credentials === undefined)).toBe(true);
    const text = JSON.stringify(workflow);
    expect(text).not.toMatch(/sk-ant-|AIza|Bearer [A-Za-z0-9]|api[_-]?key"\s*:\s*"[^"]/i);
  });
  it("the Code nodes turn a recorded extraction stream into a rules request, then a sheet row", () => {
    const code = (name: string) => String(nodes.find((n) => n.name === name)!.parameters.jsCode);
    const run = (src: string, $json: unknown) => new Function("$json", src)($json) as { json: Record<string, unknown> }[];
    const record = storedRecord("inv-001");
    const stream = [{ stage: "landed" }, { stage: "extracted" }, { stage: "routed", result: { record } }].map((e) => JSON.stringify(e)).join("\n");
    expect(run(code("Take extraction record"), { data: stream })[0].json.record).toEqual(record);
    expect(() => run(code("Take extraction record"), { data: JSON.stringify({ stage: "error", error: "busy" }) })).toThrow(/busy/);

    const out = runRules({ record }, master, []);
    if (!out.ok) throw new Error(out.error);
    const row = run(code("Ledger row"), { result: out.result, ledger_row: out.ledger_row })[0].json;
    expect(row).toMatchObject({ document_id: "inv-001", status: "pending approval", approved_by: null });
  });
});
