// Optional adapter: append approved rows to a Google Sheet through the Sheets REST API (values.append).
// Not wired into the demo and holds no credentials. The caller supplies a short-lived OAuth access
// token (for example from a service account with the spreadsheets scope) and the spreadsheet id.
// See docs/google-sheets-adapter.md.
import { LEDGER_COLUMNS, type LedgerRow } from "../approval";

export type SheetSink = { appendRows(rows: LedgerRow[]): Promise<{ appended: number }> };

export type GoogleSheetsConfig = {
  spreadsheetId: string;
  sheetName: string; // tab name, e.g. "Approved"
  getAccessToken: () => Promise<string>;
  fetchImpl?: typeof fetch;
};

export function googleSheetsSink(cfg: GoogleSheetsConfig): SheetSink {
  const doFetch = cfg.fetchImpl ?? fetch;
  return {
    async appendRows(rows) {
      if (!rows.length) return { appended: 0 };
      const range = encodeURIComponent(`${cfg.sheetName}!A1`);
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cfg.spreadsheetId)}/values/${range}:append`
        + "?valueInputOption=RAW&insertDataOption=INSERT_ROWS";
      // RAW keeps every value as typed data: text from a document is never parsed as a formula.
      const values = rows.map((r) => LEDGER_COLUMNS.map((c) => r[c] ?? ""));
      const res = await doFetch(url, {
        method: "POST",
        headers: { authorization: `Bearer ${await cfg.getAccessToken()}`, "content-type": "application/json" },
        body: JSON.stringify({ majorDimension: "ROWS", values }),
      });
      if (!res.ok) throw new Error(`Sheets append failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
      return { appended: rows.length };
    },
  };
}
