# Intake: accounts-payable pipeline

Supplier invoices, receipts and credit notes in; checked, auditable ledger rows out.
Live at https://intake-ap-demo.vercel.app (upload your own document at `/try`).

The inbox is synthetic: companies, VAT numbers, IBANs and documents.

## How it fits together

1. `scripts/generate_docs.py` renders 12 Swiss accounts-payable documents from HTML (valid IBANs, QR references,
   company UIDs), degrades them into scans and phone photos, and writes the answer key to `data/ground-truth.json`.
2. `scripts/extract.ts <model>` sends each image to the model with a fixed output contract
   (`src/lib/extraction-spec.ts`; Claude via structured outputs in `src/lib/claude.ts`, Gemini via `responseSchema`)
   and stores the raw record: source SHA-256, model, prompt version, exact response (`data/extractions/<model>/`).
3. `src/lib/checks.ts` runs deterministic rules (VAT arithmetic and rates, IBAN mod-97, QR reference mod-10,
   Swiss UID mod-11, supplier history, duplicates) and routes each document: approve, review or hold.
4. `src/lib/raw-layer.ts` maps each processed document to raw-layer rows. `npm run data:warehouse` exports them
   (`warehouse/raw/`), builds the DuckDB warehouse from `warehouse/models/*.sql`, runs `warehouse/tests/*.sql`
   (each must return zero rows, or the build fails), runs `warehouse/queries/*.sql`, and writes `data/warehouse.json`.
5. The Next.js app renders all of it. `POST /api/extract` runs the same extraction, rules and raw-layer mapping on
   an upload and streams each stage back as NDJSON.

## Commands

    npm test                                     # rule unit tests, incl. answer key through the pipeline
    npx tsx scripts/extract.ts claude-opus-5-5   # re-extract the inbox (ANTHROPIC_API_KEY)
    npx tsx scripts/bundle.ts claude-opus-5-5    # choose the model the site shows; others are scored for comparison
    npm run data:warehouse                       # build the warehouse and run data tests (Python + duckdb)
    npm run build

Environment: `ANTHROPIC_API_KEY` for the live upload route and Claude extraction; `CLAUDE_MODEL` overrides the
model; `GEMINI_API_KEY` only for re-running the Gemini comparison; `TRY_DISABLED=1` switches the upload off.
