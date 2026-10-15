import Image from "next/image";
import Link from "next/link";
import { Card, PipelineDiagram, RouteBadge, money, pct } from "@/components/ui";
import { counts, inbox, PRIMARY_MODEL, primaryEval, processed } from "@/lib/data";

const START_HERE = [
  {
    id: "inv-007",
    route: "hold" as const,
    title: "A supplier \"changed banks\"",
    body: "Valid IBAN, real supplier, correct amounts. It is held because that account has never been on file. Clear it by recording a verified call-back and watch the supplier history gain a new version.",
  },
  {
    id: "inv-006",
    route: "hold" as const,
    title: "The same invoice, twice",
    body: "A phone photo of a payment reminder for an invoice already in the system. Both look legitimate; paying both pays twice.",
  },
  {
    id: "inv-005",
    route: "review" as const,
    title: "The supplier's arithmetic is wrong",
    body: "The lines sum to 1'240 but the invoice charges VAT on 1'420. The model reported what was printed instead of fixing it, so the rule caught it.",
  },
];

export default function InboxPage() {
  const byId = new Map(inbox.map((i) => [i.id, i]));
  const flagsPlanted = inbox.reduce((a, i) => a + i.expected_flags.length, 0);
  return (
    <div className="space-y-10">
      <section className="max-w-3xl">
        <p className="text-xs uppercase tracking-widest text-accent font-medium">Working demo</p>
        <h1 className="mt-2 text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
          Messy supplier documents in. Checked, auditable ledger rows out.
        </h1>
        <p className="mt-4 text-muted leading-relaxed">
          Twelve documents from the accounts-payable inbox of a fictional Lausanne company: clean PDFs, skewed scans,
          phone photos and a crumpled receipt, in German and French, in CHF and EUR. An LLM reads each one into a fixed
          schema. Deterministic rules then check what it read: the arithmetic, Swiss VAT rates, IBAN and QR-reference
          check digits, duplicate payments, and whether the bank account matches the supplier&apos;s history. Each document is then
          routed. Nothing is paid on the model&apos;s word alone.
        </p>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Ready to post" value={counts.approve} tone="text-approve" />
        <Stat label="Needs review" value={counts.review} tone="text-review" />
        <Stat label="Payment hold" value={counts.hold} tone="text-hold" />
        <Stat
          label="Routed to the right queue"
          value={`${Math.round(primaryEval.routeAccuracy * inbox.length)} / ${inbox.length}`}
          note={`${Math.round(primaryEval.flagRecall * flagsPlanted)}/${flagsPlanted} planted problems caught · ${pct(primaryEval.fieldAccuracy)} of fields read correctly. See how this is measured.`}
          href="/accuracy"
        />
      </section>

      <section>
        <h2 className="text-base font-semibold tracking-tight mb-1">Start here: three documents, two minutes</h2>
        <p className="text-sm text-muted mb-3">Each shows a different control. Open one, then try resolving it in the review panel.</p>
        <div className="grid gap-3 md:grid-cols-3">
          {START_HERE.map((s) => (
            <Link key={s.id} href={`/documents/${s.id}`} className="group rounded-lg border border-line bg-card p-4 hover:border-faint transition-colors">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-faint">{s.id}</span>
                <RouteBadge route={s.route} />
              </div>
              <div className="mt-2 font-medium leading-snug">{s.title}</div>
              <p className="text-sm text-muted mt-1 leading-relaxed">{s.body}</p>
              <span className="mt-2 inline-block text-sm text-accent group-hover:underline">Open the document →</span>
            </Link>
          ))}
        </div>
        <p className="text-sm text-muted mt-3">
          For the data side, see the <Link href="/data-model" className="text-accent underline">data model</Link> and the{" "}
          <Link href="/warehouse" className="text-accent underline">warehouse SQL with its results</Link>.
        </p>
      </section>

      <section>
        <PipelineDiagram />
      </section>

      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <h2 className="text-base font-semibold tracking-tight">Inbox, in order of arrival</h2>
          <span className="text-xs text-muted">Extraction by {PRIMARY_MODEL}. Open any document to see every field, check and audit record.</span>
        </div>
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line">
            {processed.map((p) => {
              const item = byId.get(p.id)!;
              const x = p.extraction;
              return (
                <li key={p.id}>
                  <Link href={`/documents/${p.id}`} className="flex gap-4 px-4 py-3 hover:bg-paper transition-colors">
                    <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded border border-line bg-paper">
                      <Image src={item.file} alt="" fill sizes="48px" className="object-cover object-top" />
                    </div>
                    <div className="min-w-0 flex-1 grid gap-1 sm:grid-cols-[1fr_auto] sm:gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-medium truncate">{x?.supplier_name ?? "Unreadable"}</span>
                          <span className="text-xs text-faint">{x?.document_type?.replace("_", " ")} {x?.invoice_number}</span>
                        </div>
                        <p className="text-sm text-muted line-clamp-2 sm:line-clamp-1">{item.scenario}</p>
                        <div className="text-xs text-faint mt-0.5">
                          {item.received_at.slice(0, 10)} · {item.channel}
                        </div>
                      </div>
                      <div className="flex sm:flex-col items-center sm:items-end gap-2 sm:gap-1">
                        <span className="num text-sm font-medium">{money(x?.total_gross, x?.currency)}</span>
                        <RouteBadge route={p.route} />
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      </section>
    </div>
  );
}

function Stat({ label, value, tone = "", note, href }: { label: string; value: React.ReactNode; tone?: string; note?: string; href?: string }) {
  const body = (
    <div className="rounded-lg border border-line bg-card px-4 py-3 h-full">
      <div className="text-xs text-muted">{label}</div>
      <div className={`text-2xl font-semibold num mt-1 ${tone}`}>{value}</div>
      {note && <div className="text-[11px] text-faint mt-1 leading-snug">{note}</div>}
    </div>
  );
  return href ? <Link href={href} className="block hover:opacity-90">{body}</Link> : body;
}
