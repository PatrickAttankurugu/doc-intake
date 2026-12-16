// Writes n8n/ap-intake-workflow.json. Kept as code so the Code-node scripts stay readable and reviewable.
// Usage: node n8n/build-workflow.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

// Placeholders: replace after import (see n8n/README.md). No credentials are stored in the workflow.
const BASE_URL = "https://YOUR-INTAKE-DEPLOYMENT.example";
const SPREADSHEET_ID = "YOUR_SPREADSHEET_ID";

const takeRecord = `// /api/extract streams NDJSON: landed, extracted, then routed (or error). Keep the extraction record.
const text = String($json.data ?? $json.body ?? "");
const events = text.split("\\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
const error = events.find((e) => e.stage === "error");
if (error) throw new Error("Extraction failed: " + error.error);
const routed = events.find((e) => e.stage === "routed");
if (!routed) throw new Error("No routed event in the extraction response");
return [{ json: { record: routed.result.record } }];`;

const ledgerRow = `// One row per document. approved_by stays empty: a person approves in the sheet, never this workflow.
const { result, ledger_row } = $json;
return [{
  json: {
    ...ledger_row,
    status: result.route === "hold" ? "payment hold" : "pending approval",
    received_at: result.received_at,
  },
}];`;

const workflow = {
  name: "Intake: AP document to approval sheet",
  nodes: [
    {
      parameters: {
        httpMethod: "POST",
        path: "ap-intake",
        responseMode: "responseNode",
        options: { binaryPropertyName: "data", rawBody: false },
      },
      id: "webhook",
      name: "Webhook: document in",
      type: "n8n-nodes-base.webhook",
      typeVersion: 2,
      position: [0, 300],
      webhookId: "00000000-0000-4000-8000-000000000001",
    },
    {
      parameters: {
        method: "POST",
        url: `${BASE_URL}/api/extract`,
        sendBody: true,
        contentType: "multipart-form-data",
        bodyParameters: {
          parameters: [{ parameterType: "formBinaryData", name: "file", inputDataFieldName: "data" }],
        },
        options: { response: { response: { responseFormat: "text", outputPropertyName: "data" } }, timeout: 60000 },
      },
      id: "extract",
      name: "Extract (Intake API)",
      type: "n8n-nodes-base.httpRequest",
      typeVersion: 4.2,
      position: [220, 300],
    },
    {
      parameters: { jsCode: takeRecord },
      id: "take-record",
      name: "Take extraction record",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [440, 300],
    },
    {
      parameters: {
        method: "POST",
        url: `${BASE_URL}/api/rules`,
        sendBody: true,
        specifyBody: "json",
        jsonBody: "={{ JSON.stringify({ record: $json.record }) }}",
        options: {},
      },
      id: "rules",
      name: "Rules (Intake API)",
      type: "n8n-nodes-base.httpRequest",
      typeVersion: 4.2,
      position: [660, 300],
    },
    {
      parameters: { jsCode: ledgerRow },
      id: "ledger-row",
      name: "Ledger row",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [880, 300],
    },
    {
      parameters: {
        rules: {
          values: [
            {
              conditions: {
                options: { caseSensitive: true, typeValidation: "strict" },
                combinator: "and",
                conditions: [{ id: "is-hold", leftValue: "={{ $json.rules_route }}", rightValue: "hold", operator: { type: "string", operation: "equals" } }],
              },
              renameOutput: true,
              outputKey: "hold",
            },
          ],
        },
        options: { fallbackOutput: "extra", renameFallbackOutput: "approve or review" },
      },
      id: "switch",
      name: "Route",
      type: "n8n-nodes-base.switch",
      typeVersion: 3.2,
      position: [1100, 300],
    },
    {
      parameters: {
        operation: "append",
        documentId: { __rl: true, mode: "id", value: SPREADSHEET_ID },
        sheetName: { __rl: true, mode: "name", value: "Payment holds" },
        columns: { mappingMode: "autoMapInputData", value: {} },
        options: {},
      },
      id: "sheet-holds",
      name: "Sheet: payment holds",
      type: "n8n-nodes-base.googleSheets",
      typeVersion: 4.5,
      position: [1320, 200],
    },
    {
      parameters: {
        operation: "append",
        documentId: { __rl: true, mode: "id", value: SPREADSHEET_ID },
        sheetName: { __rl: true, mode: "name", value: "Approval queue" },
        columns: { mappingMode: "autoMapInputData", value: {} },
        options: {},
      },
      id: "sheet-queue",
      name: "Sheet: approval queue",
      type: "n8n-nodes-base.googleSheets",
      typeVersion: 4.5,
      position: [1320, 400],
    },
    {
      parameters: {
        respondWith: "json",
        responseBody: "={{ JSON.stringify({ document_id: $('Ledger row').item.json.document_id, route: $('Ledger row').item.json.rules_route, reasons: $('Ledger row').item.json.rules_reasons, status: $('Ledger row').item.json.status }) }}",
        options: {},
      },
      id: "respond",
      name: "Respond",
      type: "n8n-nodes-base.respondToWebhook",
      typeVersion: 1.1,
      position: [1540, 300],
    },
  ],
  connections: {
    "Webhook: document in": { main: [[{ node: "Extract (Intake API)", type: "main", index: 0 }]] },
    "Extract (Intake API)": { main: [[{ node: "Take extraction record", type: "main", index: 0 }]] },
    "Take extraction record": { main: [[{ node: "Rules (Intake API)", type: "main", index: 0 }]] },
    "Rules (Intake API)": { main: [[{ node: "Ledger row", type: "main", index: 0 }]] },
    "Ledger row": { main: [[{ node: "Route", type: "main", index: 0 }]] },
    Route: {
      main: [
        [{ node: "Sheet: payment holds", type: "main", index: 0 }],
        [{ node: "Sheet: approval queue", type: "main", index: 0 }],
      ],
    },
    "Sheet: payment holds": { main: [[{ node: "Respond", type: "main", index: 0 }]] },
    "Sheet: approval queue": { main: [[{ node: "Respond", type: "main", index: 0 }]] },
  },
  settings: { executionOrder: "v1" },
  pinData: {},
  meta: { templateCredsSetupCompleted: false },
};

writeFileSync(join(here, "ap-intake-workflow.json"), JSON.stringify(workflow, null, 2) + "\n");
console.log("wrote n8n/ap-intake-workflow.json");
