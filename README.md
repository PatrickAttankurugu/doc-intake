# Document Intake: an accounts-payable document pipeline

[![CI](https://github.com/PatrickAttankurugu/doc-intake/actions/workflows/ci.yml/badge.svg)](https://github.com/PatrickAttankurugu/doc-intake/actions/workflows/ci.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

[Live demo](https://intake.patrickattankurugu.com) ·
[Case study](https://patrickattankurugu.com/projects/document-intake) ·
[Evaluation](#evaluation-12-synthetic-documents)

Supplier invoices, receipts and credit notes in; checked, approved, auditable ledger rows out.

A model (Claude, through structured outputs) transcribes each document into a fixed output contract.
Deterministic rules then decide what happens to it: VAT arithmetic, IBAN mod-97, QR reference mod-10,
Swiss company ID mod-11, supplier bank history and duplicate detection route every document to
**approve**, **review** or **hold**. A named reviewer approves or rejects, and only approved rows reach the
spreadsheet export. Every extraction is stored with the source file's SHA-256, the model and the prompt
version, so any decision can be replayed. A DuckDB warehouse models the result, and its data tests fail
the build when the numbers do not tie.

All data in this repository is synthetic: the companies, VAT numbers, IBANs and documents were generated
for the demo.

## What the live demo is

https://intake.patrickattankurugu.com shows the 12 inbox documents with the model output stored for each,
and runs the rules on them when the site is built. `/try` sends a document you upload to the model and
runs the rules on the result while you watch.

`/try` depends on a paid model account. When the provider refuses that account (no key, a rejected key
or no credit), an upload gets a message that says so and does not blame the file. One of the four inbox
documents offered on that page still runs: the route replays the model output stored for that exact file
(matched by SHA-256), labels it as stored output with its date and model, and runs the rules on it live.

## Architecture

```
 document (JPEG, PNG, WebP, PDF)
   |
   v
 1. Land        file bytes sniffed, SHA-256 fingerprint                 src/app/api/extract/route.ts
 2. Extract     Claude, fixed JSON schema, raw response kept            src/lib/claude.ts, extraction-spec.ts
 3. Validate    zod parse at the boundary; model is an untrusted input  src/lib/types.ts
 4. Rules       arithmetic, check digits, supplier history, duplicates  src/lib/checks.ts, identifiers.ts
 5. Route       approve / review / hold                                 src/lib/checks.ts (decideRoute)
 6. Approve     named reviewer, policy-checked decision log             src/lib/approval.ts, /approvals
 7. Export      approved rows only: XLSX, CSV, optional Google Sheets   src/lib/export/
 8. Warehouse   raw layer -> DuckDB star schema -> data tests           warehouse/, scripts/build_warehouse.py
```

Design choices worth reading in the code:

- **The model never decides.** It transcribes. Routing comes from checks a person can recompute by hand.
  A misread digit in an amount or an IBAN breaks the arithmetic or the check digit and sends the document
  to review.
- **Holds cannot be approved from the queue.** A payment hold (new bank details, a likely duplicate) clears
  only when its cause is fixed on the document page. The export endpoint re-checks every decision against
  this policy, so a crafted request cannot approve a hold either.
- **Replayable.** `processBatch` is a pure function of the stored records and the supplier master. The raw
  model response is stored as text and parsed in staging, so a prompt or rule change can be re-scored on
  the same inputs.
- **Untrusted text stays inert in spreadsheets.** CSV cells that start with `=`, `+`, `-` or `@` are
  prefixed with an apostrophe; XLSX uses inline strings, never formulas; the Google Sheets adapter appends
  with `valueInputOption=RAW`.

## Evaluation: 12 synthetic documents

The inbox is 12 synthetic Swiss accounts-payable documents generated from an answer key
(`scripts/generate_docs.py`, `data/ground-truth.json`): 4 emailed PDFs, 3 scanned paper documents, 2
emailed scans and 3 phone photos, in German and French. Seven problems are planted in them (an outdated VAT
rate, a subtotal that does not match its lines, a reminder for an invoice already received, a new bank
account never on file, a bank account the supplier closed, an unknown vendor, a transposed IBAN).

Each model read the same 12 images with the same prompt version (`ap-extract/v4`). The table is computed
from the records stored in `data/runs.json` by `npm run eval:table`; CI fails if it drifts from the data.

<!-- eval-table:start -->
| Model | Fields correct | Routed correctly | Planted problems caught | Median latency | Avg tokens in / out |
|---|---:|---:|---:|---:|---:|
| claude-opus-5-5 | 99.4% (1 wrong) | 12 / 12 | 7 / 7 | 6.1 s | 3424 / 555 |
| gemini-3.1-flash-lite | 97.6% (4 wrong) | 11 / 12 | 7 / 7 | 3.4 s | 1519 / 624 |
| gemini-3.8-flash | 100.0% (0 wrong) | 12 / 12 | 7 / 7 | 12.0 s | 1519 / 511 |
<!-- eval-table:end -->

How to read it:

- 14 fields per document, 168 scored fields per model. "Routed correctly" asks whether the document
  landed in the right queue, which is the question a finance team cares about.
- **Cost.** The runs store token counts per document, not prices. Cost per document is the token counts
  above multiplied by each provider's price on the day you run it.
- Twelve documents is a demonstration, not a benchmark. A production evaluation set would be several
  hundred labelled real documents, stratified by supplier, language and capture channel, and re-run on
  every prompt or model change.
- gemini-3.8-flash scored one field higher than Claude and took about twice as long per document. On 12
  documents, one field does not separate two models.
- Claude's one miss: on a till receipt it copied the single printed VAT rate onto each line, where none is
  printed. Routing was unaffected (the vendor is unknown, so the receipt goes to review either way).

## Approval queue and spreadsheet export

`/approvals` lists the batch with holds first. The reviewer enters a name, then approves or rejects each
document:

| Rules route | Approve | Reject |
|---|---|---|
| approve (ready to post) | one click | needs a note |
| review | needs a note saying why the failed check is acceptable | needs a note |
| hold | not allowed here | needs a note |

Decisions form an append-only log; the latest valid decision per document counts. **Export XLSX** and
**Export CSV** post the decisions to `POST /api/export`, which re-validates them and returns approved rows
only. Each row carries the extracted amounts (credit notes negative), the rules route and reasons, who
approved it, when and why, and the model, prompt version, rules version and source SHA-256.

Google Sheets: `src/lib/export/google-sheets.ts` is an adapter that appends the same rows through the
Sheets API. It is not wired into the demo and holds no credentials; see
[docs/google-sheets-adapter.md](docs/google-sheets-adapter.md).

## n8n variant

`n8n/ap-intake-workflow.json` is an importable n8n workflow doing the same intake: webhook, extraction API,
rules API, then a Google Sheet with an approval column a person fills in. Setup:
[n8n/README.md](n8n/README.md).

`POST /api/rules` exists for this: it runs only the deterministic rules on an extraction record (no model
call, no API key), so the extraction step can also be swapped for another tool.

## Run it

    npm ci
    npm test                                     # 86 unit tests: rules, validators, approval, export, upload errors, n8n workflow
    npm run lint && npm run typecheck
    npm run eval:table                           # print the evaluation table from data/runs.json
    npm run data:warehouse                       # build DuckDB warehouse, run data tests (Python 3 + duckdb)
    npm run dev                                  # http://localhost:3000

Tests use only the records stored in `data/`; nothing calls a paid API. To re-run extraction yourself:

    npx tsx scripts/extract.ts claude-opus-5-5   # needs ANTHROPIC_API_KEY
    npx tsx scripts/bundle.ts claude-opus-5-5    # choose the model the site shows; others are scored for comparison

Environment (see `.env.example`): `ANTHROPIC_API_KEY` for the live upload route and Claude extraction;
`CLAUDE_MODEL` overrides the model; `GEMINI_API_KEY` only for re-running the Gemini comparison;
`TRY_DISABLED=1` switches the upload off.

## Layout

| Path | What it holds |
|---|---|
| `src/lib/checks.ts`, `identifiers.ts` | The deterministic rules and validators |
| `src/lib/approval.ts`, `src/lib/export/` | Approval policy, ledger rows, CSV, XLSX, Google Sheets adapter |
| `src/lib/claude.ts`, `gemini.ts`, `extraction-spec.ts` | Extraction contract and model adapters |
| `src/lib/extract-errors.ts` | What a failed model call means for the person uploading |
| `src/app/api/` | `extract` (streamed NDJSON), `rules`, `export` |
| `data/` | Answer key, supplier master, stored extraction records per model |
| `warehouse/` | SQL models, data tests, auditor queries, raw layer |
| `n8n/` | The n8n workflow and its generator |
| `docs/` | Notes on the Google Sheets adapter |

## What I would change for production

- **Persist the review log.** Decisions live in the browser tab here. Production writes them to Postgres
  as an append-only `review_action` table with authenticated reviewers, and the warehouse reads it.
- **A real evaluation set.** Several hundred labelled documents from the client's own suppliers, run in CI
  on every prompt or model change, shipping only on no regression in routing accuracy.
- **Calibrate confidence.** Self-reported confidence is a weak signal (one model reported 1.0 on a field it
  misread). Thresholds should be fitted against the labelled set.
- **Route by difficulty.** Send clean digital PDFs to a smaller, cheaper model and keep the larger one for
  photos and scans, with the rules as the safety net either way.
- **Live registry lookups.** VIES for EU VAT numbers and the Swiss UID register, cached, in place of format
  and check-digit validation alone.
- **Shared rate limiting and auth** on the upload route; the current limits are per server instance.

## Licence

MIT. See [LICENSE](LICENSE).
