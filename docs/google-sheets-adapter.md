# Google Sheets adapter

`src/lib/export/google-sheets.ts` appends approved ledger rows to a Google Sheet through the Sheets REST
API (`spreadsheets.values.append`). The demo does not call it, and the repository holds no credentials.

## What it does

- Writes one row per approved document, columns in the order of `LEDGER_COLUMNS` in `src/lib/approval.ts`.
- Uses `valueInputOption=RAW`, so text from a document (supplier names, references) is stored as typed
  text and never parsed as a formula.
- Uses `insertDataOption=INSERT_ROWS`, so existing rows are never overwritten.
- Throws on any non-2xx response, with the status and the start of the error body.

## Wiring it up

1. In Google Cloud, create a service account and enable the Google Sheets API for its project.
2. Share the target spreadsheet with the service account's email address as an editor.
3. Add a tab named, for example, `Approved`, with the column names from `LEDGER_COLUMNS` in row 1.
4. Store the service account key in your secret manager, never in the repository. Mint a short-lived
   access token with the `https://www.googleapis.com/auth/spreadsheets` scope (for example with the
   `google-auth-library` package).
5. Call the adapter after approval:

```ts
import { googleSheetsSink } from "@/lib/export/google-sheets";

const sink = googleSheetsSink({
  spreadsheetId: process.env.SHEETS_SPREADSHEET_ID!,
  sheetName: "Approved",
  getAccessToken: async () => mintAccessToken(), // your token function
});
await sink.appendRows(rows); // rows from approvedRows(...)
```

## Tests

`src/lib/export/export.test.ts` checks the request URL, the RAW input option, the bearer header, the
column count and error handling against a mocked `fetch`. No network call is made.
