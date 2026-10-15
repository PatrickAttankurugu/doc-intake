# Intake: financial document pipeline (demo)

Messy supplier documents in, checked and auditable ledger rows out. Live at https://intake-ap-demo.vercel.app

Everything here is synthetic: companies, VAT numbers, IBANs and documents.

## How it fits together

1. `scripts/generate_docs.py` renders 12 Swiss accounts-payable documents from HTML (valid IBANs, QR references,
   company UIDs), degrades them into scans and phone photos, and writes the answer key to `data/ground-truth.json`.
2. `scripts/extract.ts <model>` sends each image to Gemini with a forced JSON schema (`src/lib/extraction-spec.ts`)
   and stores the raw record: source SHA-256, model, prompt version, exact response (`data/extractions/`).
3. `src/lib/checks.ts` runs deterministic rules (VAT arithmetic and rates, IBAN mod-97, QR reference mod-10,
   Swiss UID mod-11, supplier history, duplicates) and routes each document: approve, review or hold.
4. `npm run data:warehouse` exports the raw layer (`warehouse/raw/`) and builds the DuckDB warehouse from
   `warehouse/models/*.sql`, runs `warehouse/tests/*.sql` (each must return zero rows, or the build fails),
   runs `warehouse/queries/*.sql`, and writes `data/warehouse.json` for the site.
5. The Next.js app renders all of it; `/api/extract` runs the same extraction and rules live on an upload.

## Commands

    npm test                    # rule unit tests, incl. answer key through the pipeline
    npm run data:warehouse      # build the warehouse and run data tests (needs Python + duckdb)
    npx tsx scripts/bundle.ts gemini-3.8-flash   # choose the model shown on the site
    npm run build

`GEMINI_API_KEY` is required for extraction and the live upload route. `GEMINI_MODELS` sets the fallback order.
