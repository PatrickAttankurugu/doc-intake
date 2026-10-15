import { Card, PipelineDiagram, SectionTitle } from "@/components/ui";
import { PROMPT_VERSION } from "@/lib/extraction-spec";
import { PRIMARY_MODEL } from "@/lib/data";

export const metadata = { title: "Architecture · Intake" };

const decisions = [
  {
    t: "The model transcribes; it never decides.",
    d: "The prompt forbids correcting arithmetic or filling in missing values. On inv-005 the supplier printed a subtotal of 1'420 over lines that sum to 1'240. A model that \"helped\" would have hidden the error. Reading faithfully is what lets the rules catch it.",
  },
  {
    t: "Rules decide, and they are deterministic.",
    d: "VAT recomputation, Swiss rate validity by date, IBAN mod-97, QR-reference mod-10, Swiss UID mod-11, duplicates, bank history. Same input, same answer, every time. Each rule is unit-tested, including a test that feeds the answer key through the pipeline and asserts every planted problem is caught and nothing else is.",
  },
  {
    t: "Land raw, keep everything, replay later.",
    d: "The source file (with its SHA-256), the exact model response, the model id and the prompt version are stored before any validation. When a better model ships, the whole history can be re-extracted and diffed. The accuracy page is that replay, run across two models.",
  },
  {
    t: "Model output is untrusted input.",
    d: "A forced JSON schema at the API, then a second type check at the boundary. Output that fails the parse is stored with its error and routed to review. It never posts.",
  },
  {
    t: "Hold beats review for money movement.",
    d: "Arithmetic and readability problems go to review. Anything that could send money to the wrong place (a new or retired bank account, a second copy of an invoice) blocks payment outright. Payment diversion through changed bank details is one of the most common supplier frauds, and the IBAN is valid every time. Only history catches it.",
  },
  {
    t: "History is a first-class table.",
    d: "The supplier master is a type 2 slowly changing dimension. A bank change adds a row with validity dates and keeps the old one. That answers questions auditors actually ask: which account was on file when we paid this?",
  },
  {
    t: "Line grain in the warehouse.",
    d: "One fact row per invoice line, because VAT is set per line and mixed-rate invoices (food at 2.6%, service at 8.1%) are normal. Header totals can always be summed from lines; the reverse is impossible.",
  },
];

const production = [
  ["Storage", "Object storage for originals (immutable, versioned), Postgres for the operational record, a columnar warehouse (DuckDB to start, Snowflake or BigQuery at scale) for analysis. Transformations as versioned SQL (dbt)."],
  ["Swiss data protection", "Under the revised FADP, supplier invoices carry personal data (sole traders, contact names). Choose a model endpoint with contractual no-training terms and an EU or Swiss region, keep a record of processing, and mask personal fields before anything leaves the ingest boundary where possible."],
  ["Model strategy", "Keep the extraction behind one interface (as here) so the provider is swappable. Route easy documents to a small, cheap model and escalate to a stronger one only on failed checks or low calibrated confidence."],
  ["Evaluation", "A labelled set of several hundred real documents, run in CI on every prompt or model change. Ship only on a non-regression in routing accuracy."],
  ["Review workflow", "Demonstrated on each held or review document: corrections are appended as new versions, bank changes add a supplier version, and the rules re-run. Production persists review_action in Postgres with authenticated reviewers and four-eyes approval on bank changes, and feeds corrections into the evaluation set."],
  ["Volume and cost", "About 1,500 input and 500 output tokens per document in these runs. At 10,000 documents a month that is roughly 15 million input and 5 million output tokens; multiply by the provider's current price. Routing easy documents to a smaller model cuts most of it."],
  ["Integrations", "eBill and QR-bill intake, supplier master sync from the ERP, VIES lookup for EU VAT numbers, UID register lookup for Swiss ones, payment files in ISO 20022 pain.001."],
];

const buildLog = [
  {
    t: "The answer key was wrong, not the model.",
    d: "The first scoring run marked four fields wrong. On inspection, the model had returned \"not printed\" for values that really are not printed: two multi-rate invoices show VAT per rate but no total VAT line, and the till receipt shows no unit prices, no per-line VAT rate and no net subtotal. The generator had written computed values into the key. The key now records only what is printed.",
  },
  {
    t: "A field name caused a model error.",
    d: "Prompt v3 called the line field net_amount. On the till receipt, where amounts include VAT, the model obeyed the name and converted every line to net, against the rule to transcribe only (it said so in its uncertainty notes). v4 renamed it line_amount, \"exactly as printed\". Schema naming is part of the prompt.",
  },
  {
    t: "Free-tier quotas are an architecture constraint.",
    d: "The demo key allows about 20 requests per model per day. One re-run exhausted three models. The batch script now stops on a daily quota instead of retrying, and the upload route falls back across models. A production deployment uses a paid endpoint with contractual data terms anyway.",
  },
];

export default function ArchitecturePage() {
  return (
    <div className="space-y-10">
      <section className="max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight">Architecture</h1>
        <p className="mt-2 text-muted leading-relaxed">
          The core idea is a clean split between what the language model is good at (reading messy, multilingual,
          badly photographed documents) and what it should never be trusted with (deciding whether money moves). Every
          number on this site was produced by the code described here. Extraction ran on <span className="font-mono text-xs">{PRIMARY_MODEL}</span> with
          prompt <span className="font-mono text-xs">{PROMPT_VERSION}</span>.
        </p>
      </section>

      <section>
        <PipelineDiagram />
      </section>

      <section>
        <SectionTitle>Design decisions</SectionTitle>
        <div className="grid gap-3 md:grid-cols-2">
          {decisions.map((d) => (
            <Card key={d.t} className="p-4">
              <h3 className="font-medium text-sm">{d.t}</h3>
              <p className="text-sm text-muted mt-1.5 leading-relaxed">{d.d}</p>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle sub="This demo stores its operational records as files, builds the warehouse with DuckDB at deploy time, and runs one live API route. A production build adds the following.">From demo to production</SectionTitle>
        <Card>
          <dl className="divide-y divide-line">
            {production.map(([k, v]) => (
              <div key={k} className="grid sm:grid-cols-[200px_1fr] gap-1 sm:gap-6 px-4 py-3 text-sm">
                <dt className="font-medium">{k}</dt>
                <dd className="text-muted leading-relaxed">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </section>

      <section>
        <SectionTitle sub="Problems found while building and scoring this demo, and what changed because of them.">What testing caught</SectionTitle>
        <div className="grid gap-3 md:grid-cols-3">
          {buildLog.map((d) => (
            <Card key={d.t} className="p-4">
              <h3 className="font-medium text-sm">{d.t}</h3>
              <p className="text-sm text-muted mt-1.5 leading-relaxed">{d.d}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="max-w-3xl">
        <SectionTitle>How this demo was built</SectionTitle>
        <div className="text-sm text-muted leading-relaxed space-y-3">
          <p>
            The twelve documents were generated by a script: invoices rendered from HTML with valid Swiss identifiers
            (IBANs, QR references, company UIDs) and a QR-bill payment slip, then degraded to look like real scans and
            phone photos. Problems were planted on purpose, and the values printed on each document were saved as the
            answer key.
          </p>
          <p>
            Extraction is real: each image was sent to the model API and the raw responses are stored and shown on each
            document page. The validation rules run when the site is built, and run again live on the upload page. The warehouse is versioned SQL built with DuckDB, with
            data tests that fail the build. Stack: TypeScript, Next.js, Zod for the schema boundary, Vitest for the rules,
            Python and DuckDB for the warehouse.
          </p>
        </div>
      </section>
    </div>
  );
}
