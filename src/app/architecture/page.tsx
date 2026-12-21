import { Disclosure, PipelineDiagram, SectionTitle } from "@/components/ui";
import { PROMPT_VERSION } from "@/lib/extraction-spec";
import { PRIMARY_MODEL } from "@/lib/data";

export const metadata = { title: "Design" };

const decisions = [
  {
    t: "Extraction is transcription only",
    d: "The prompt forbids correcting arithmetic or filling in missing values. On inv-005 the supplier printed a subtotal of 1'420 over lines that sum to 1'240. A model that corrected it would have hidden the error; transcribing it faithfully lets the arithmetic check catch it.",
  },
  {
    t: "Routing is decided by deterministic rules",
    d: "VAT recomputation, Swiss rate validity by date, IBAN mod-97, QR-reference mod-10, Swiss UID mod-11, duplicates, bank history. Same input, same answer, every time. Each rule is unit-tested, including a test that feeds the answer key through the pipeline and asserts every planted problem is caught and nothing else is.",
  },
  {
    t: "Originals and raw model output are kept and replayable",
    d: "The source file (with its SHA-256), the exact model response, the model id and the prompt version are stored before any validation. When a better model ships, the whole history can be re-extracted and diffed. The accuracy page is that replay, run across three models, and the upload page falls back to the stored output of an inbox document when the live model is unavailable.",
  },
  {
    t: "Model output is validated like any external input",
    d: "A forced JSON schema at the API, then a second type check at the boundary. Output that fails the parse is stored with its error and routed to review. It never posts.",
  },
  {
    t: "Payment-risk failures block payment; data problems go to review",
    d: "Arithmetic and readability problems go to review. Anything that could send money to the wrong place (a new or retired bank account, a second copy of an invoice) blocks payment outright. In payment diversion through changed bank details the IBAN is valid, so the checksum cannot catch it; the supplier's account history can.",
  },
  {
    t: "Supplier master keeps history (SCD type 2)",
    d: "The supplier master is a type 2 slowly changing dimension. A bank change adds a row with validity dates and keeps the old one, which answers the audit question: which account was on file when this was paid?",
  },
  {
    t: "Warehouse facts at invoice-line grain",
    d: "One fact row per invoice line, because VAT is set per line and mixed-rate invoices (food at 2.6%, service at 8.1%) are normal. Header totals can always be summed from lines; the reverse is impossible.",
  },
];

const production = [
  ["Storage", "Object storage for originals (immutable, versioned), Postgres for the operational record, a columnar warehouse (DuckDB to start, Snowflake or BigQuery at scale) for analysis. Transformations as versioned SQL (dbt)."],
  ["Swiss data protection", "Under the revised FADP, supplier invoices carry personal data (sole traders, contact names). Choose a model endpoint with contractual no-training terms and an EU or Swiss region, keep a record of processing, and mask personal fields before anything leaves the ingest boundary where possible."],
  ["Model strategy", "Extraction sits behind one interface with a fixed output contract, so the provider is swappable: the accuracy page scores Claude and two Gemini models on the same prompt version. In production, route easy documents to a smaller model and escalate only on failed checks or low calibrated confidence."],
  ["Evaluation", "A labelled set of several hundred real documents, run in CI on every prompt or model change. Ship only on a non-regression in routing accuracy."],
  ["Review workflow", "Demonstrated on each held or review document: corrections are appended as new versions, bank changes add a supplier version, and the rules re-run. Production persists review_action in Postgres with authenticated reviewers and four-eyes approval on bank changes, and feeds corrections into the evaluation set."],
  ["Volume and cost", "About 3,400 input and 550 output tokens per document with Claude (the page image is most of the input). At 10,000 documents a month that is roughly 34 million input and 5.5 million output tokens; multiply by the current price. Routing easy documents to a smaller model cuts most of it."],
  ["Integrations", "eBill and QR-bill intake, supplier master sync from the ERP, VIES lookup for EU VAT numbers, UID register lookup for Swiss ones, payment files in ISO 20022 pain.001."],
];

const buildLog = [
  {
    t: "The answer key was wrong, not the model",
    d: "The first scoring run marked four fields wrong. On inspection, the model had returned \"not printed\" for values that really are not printed: two multi-rate invoices show VAT per rate but no total VAT line, and the till receipt shows no unit prices, no per-line VAT rate and no net subtotal. The generator had written computed values into the key. The key now records only what is printed.",
  },
  {
    t: "A field name caused a model error",
    d: "Prompt v3 called the line field net_amount. On the till receipt, where amounts include VAT, the model obeyed the name and converted every line to net, against the rule to transcribe only (it said so in its uncertainty notes). v4 renamed it line_amount, \"exactly as printed\". Schema naming is part of the prompt.",
  },
  {
    t: "Quotas shaped the first live version",
    d: "The first version ran on a free Gemini tier capped at about 20 requests per model per day; one re-run exhausted three models. The batch script now stops on a quota error instead of retrying, and stops on any request error that a retry cannot fix. The live upload runs on a paid Claude endpoint, with per-IP and daily limits in front of it.",
  },
];

export default function ArchitecturePage() {
  return (
    <div className="space-y-10">
      <section className="max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight">Design</h1>
        <p className="mt-2 text-muted leading-relaxed">
          A model transcribes; rules decide whether money moves. Inbox extraction ran on{" "}
          <span className="font-mono text-xs">{PRIMARY_MODEL}</span> with prompt <span className="font-mono text-xs">{PROMPT_VERSION}</span>.
        </p>
      </section>

      <section>
        <PipelineDiagram />
      </section>

      <section>
        <SectionTitle>Design decisions</SectionTitle>
        <div className="space-y-2">
          {decisions.map((d) => (
            <Disclosure key={d.t} title={d.t}>
              <p className="px-4 py-3 text-sm text-muted leading-relaxed">{d.d}</p>
            </Disclosure>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle>From demo to production</SectionTitle>
        <div className="space-y-2">
          {production.map(([k, v]) => (
            <Disclosure key={k} title={k}>
              <p className="px-4 py-3 text-sm text-muted leading-relaxed">{v}</p>
            </Disclosure>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle>What testing caught</SectionTitle>
        <div className="space-y-2">
          {buildLog.map((d) => (
            <Disclosure key={d.t} title={d.t}>
              <p className="px-4 py-3 text-sm text-muted leading-relaxed">{d.d}</p>
            </Disclosure>
          ))}
        </div>
      </section>

      <Disclosure title="How this demo was built">
        <div className="px-4 py-3 text-sm text-muted leading-relaxed space-y-3">
          <p>
            The twelve documents were generated by a script: invoices rendered from HTML with valid Swiss identifiers
            (IBANs, QR references, company UIDs) and a QR-bill payment slip, then degraded to look like real scans and
            phone photos. Problems were planted on purpose, and the values printed on each document were saved as the
            answer key.
          </p>
          <p>
            Extraction is real: each image was sent to the model API, and the raw responses are stored and shown on each
            document page. The validation rules run when the site is built, and run again live on the upload page. The warehouse is versioned SQL built with DuckDB, with
            data tests that fail the build. Stack: TypeScript, Next.js, the Anthropic SDK with structured outputs, Zod at the
            schema boundary, Vitest for the rules, Python and DuckDB for the warehouse.
          </p>
        </div>
      </Disclosure>
    </div>
  );
}
