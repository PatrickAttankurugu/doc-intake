# Upwork Project Catalog offer (draft)

Draft for review before listing. Prices are anchored to the profile rate of USD 40 per hour, quoted as
fixed prices for first contracts. Hours are internal estimates and do not appear in the listing.

---

## Title

I will build an AI invoice and receipt extraction pipeline with validation and an approval sheet

## Category

Development and IT > AI Apps and Integration (or Data Extraction / Automation, whichever Upwork offers)

## Summary (listing text)

Your team types invoices and receipts into a spreadsheet or accounting system by hand. I build a pipeline
that reads each document with an LLM into a fixed set of fields, checks the result with rules you can
verify (totals and VAT add up, IBAN and reference check digits, known supplier, duplicates), and puts
each document in one of three queues: ready, needs review, or hold. A person approves before anything
is exported to your sheet.

Every extraction is stored with the source file's fingerprint, the model and the prompt version, so you
can see why each document landed where it did.

Working example with synthetic documents: intake-ap-demo.vercel.app, source code on GitHub (link on my
profile).

What I need from you: 20 to 50 sample documents (redacted is fine), the fields you want, and where the
rows should go.

---

## Tiers

| | Starter | Standard | Advanced |
|---|---|---|---|
| **Price** | USD 400 | USD 1,000 | USD 2,000 |
| **Delivery** | 5 days | 10 days | 21 days |
| **Revisions** | 1 | 2 | 3 |
| Document types | 1 (for example supplier invoices) | Up to 3 (invoices, receipts, credit notes) | Up to 5 |
| Fields extracted | Up to 15 header fields | Header fields plus line items | Header fields, line items, VAT breakdown |
| Validation rules | Totals add up, required fields present | Starter rules plus VAT arithmetic, IBAN and reference check digits, duplicate detection | Standard rules plus supplier master matching and bank-detail change alerts |
| Routing | Pass or review | Ready, review or hold | Ready, review or hold, with your thresholds |
| Output | CSV or Google Sheet | XLSX, CSV or Google Sheet, with a reviewer approval step | Approval queue web page, XLSX, CSV or Google Sheet, plus one n8n or Make workflow |
| Accuracy report | Field accuracy on your samples | Field and routing accuracy on your samples | Field and routing accuracy, per-model comparison on latency and token use |
| Audit trail | Source hash and model stored per document | Plus prompt version and raw model output | Plus decision log with reviewer, time and reason |
| Handover | Setup notes | Setup notes and a 30 minute call | Setup notes, tests in CI, 60 minute call |
| Internal estimate | 10 hours | 25 hours | 50 hours |

### Starter: USD 400, 5 days

One document type, up to 15 fields, two basic checks, rows written to a CSV file or a Google Sheet you
own. Includes a short accuracy report on your sample documents.

### Standard: USD 1,000, 10 days

Up to three document types with line items. Deterministic checks route each document to ready, review or
hold. A reviewer approves or rejects before rows are exported to XLSX, CSV or Google Sheets. Accuracy
report on field and routing level. 30 minute handover call.

### Advanced: USD 2,000, 21 days

Everything in Standard, plus supplier master matching, alerts when bank details differ from the ones on
file, a small approval web page, one automation workflow in n8n or Make, automated tests, and a
comparison of two or three models on your samples (accuracy, latency, tokens). 60 minute handover call.

---

## Requirements from the buyer

1. 20 to 50 sample documents of each type, with personal data redacted if needed.
2. The list of fields and the target format (sheet columns, accounting import layout).
3. An API key for the model provider you prefer (Anthropic, OpenAI or Google), on your account, so usage
   is billed to you directly. I can advise on cost per document from token counts during the build.
4. For Google Sheets or n8n: access to a sheet or workspace for testing.

## What is not included

- Posting to accounting systems or payment files (available as a separate quote).
- Model usage fees, hosting and third-party subscriptions.
- Handwritten documents, unless agreed in writing before the order.

## Notes for the listing (internal, do not publish)

- Accuracy depends on document quality and layout. The listing promises an accuracy report on the
  buyer's samples, never a figure in advance. The demo numbers come from 12 synthetic documents and must
  not be presented as a client result.
- Never imply that the pipeline approves payments. A person approves; the pipeline routes.
- Do not use real client documents in public demos or portfolio items. Never show employer work.
- Revisit prices after the first three completed contracts and reviews.
- Add two FAQ entries in the listing: "Can it read scanned and photographed documents?" (yes, with the
  review queue catching misreads) and "Where is my data processed?" (by the model provider you choose,
  under its API terms; files are not stored by me after delivery unless agreed).
