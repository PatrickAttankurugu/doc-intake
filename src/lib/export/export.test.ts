import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";
import { applyDecisions, approvedRows, LEDGER_COLUMNS, toLedgerRow, type LedgerRow } from "../approval";
import { processed } from "../data";
import { csvCell, toCsv } from "./csv";
import { googleSheetsSink } from "./google-sheets";
import { columnName, toXlsx } from "./xlsx";

const approved = (ids: string[]): LedgerRow[] =>
  approvedRows(applyDecisions(processed, ids.map((id) => ({ document_id: id, decision: "approved" as const, reviewer: "R. Reviewer", note: "checked", decided_at: "2026-12-16T09:00:00Z" }))));

describe("CSV", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(csvCell('Müller, "Sohn"')).toBe('"Müller, ""Sohn"""');
    expect(csvCell("line1\nline2")).toBe('"line1\nline2"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(-12.5)).toBe("-12.5");
  });
  it("neutralises text a spreadsheet would run as a formula", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("+41 00")).toBe("'+41 00");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
  });
  it("writes a header and one line per approved row", () => {
    const csv = toCsv(approved(["inv-001", "inv-002"]));
    const lines = csv.trimEnd().split("\r\n");
    expect(lines[0]).toBe(LEDGER_COLUMNS.join(","));
    expect(lines).toHaveLength(3);
    expect(lines[1].startsWith("inv-001,invoice,S001,")).toBe(true);
  });
});

describe("XLSX", () => {
  it("names columns like a spreadsheet", () => {
    expect([0, 25, 26, 27, 51, 701].map(columnName)).toEqual(["A", "Z", "AA", "AB", "AZ", "ZZ"]);
  });
  it("produces a valid package with the rows as typed cells", () => {
    const rows = approved(["inv-001", "inv-009"]);
    const files = unzipSync(toXlsx(rows));
    expect(Object.keys(files).sort()).toEqual([
      "[Content_Types].xml", "_rels/.rels", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml",
    ]);
    const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
    expect(sheet.match(/<row /g)).toHaveLength(3);
    expect(sheet).toContain('<c r="K2"><v>2810.6</v></c>'); // gross_amount is column K, stored as a number
    expect(sheet).toMatch(/<c r="K3"><v>-\d/); // credit note negative
    expect(sheet).not.toContain("<f>"); // no formulas
  });
  it("escapes XML in text cells", () => {
    const row = { ...toLedgerRow(processed[0], null), supplier_name: "A & B <Ltd>" };
    const sheet = strFromU8(unzipSync(toXlsx([row]))["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain("A &amp; B &lt;Ltd&gt;");
  });
});

describe("Google Sheets adapter (mocked, no credentials)", () => {
  it("appends rows with RAW input to the named tab", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const sink = googleSheetsSink({ spreadsheetId: "sheet-id", sheetName: "Approved", getAccessToken: async () => "token", fetchImpl });
    const rows = approved(["inv-001"]);
    await expect(sink.appendRows(rows)).resolves.toEqual({ appended: 1 });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://sheets.googleapis.com/v4/spreadsheets/sheet-id/values/Approved!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer token");
    const body = JSON.parse(init.body as string);
    expect(body.values[0][0]).toBe("inv-001");
    expect(body.values[0]).toHaveLength(LEDGER_COLUMNS.length);
  });
  it("does not call the API for an empty batch and surfaces API errors", async () => {
    const fetchImpl = vi.fn(async () => new Response("denied", { status: 403 }));
    const sink = googleSheetsSink({ spreadsheetId: "s", sheetName: "T", getAccessToken: async () => "t", fetchImpl });
    await expect(sink.appendRows([])).resolves.toEqual({ appended: 0 });
    expect(fetchImpl).not.toHaveBeenCalled();
    await expect(sink.appendRows(approved(["inv-001"]))).rejects.toThrow(/403/);
  });
});
