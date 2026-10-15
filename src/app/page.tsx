import Image from "next/image";
import Link from "next/link";
import { Card, PipelineDiagram, RouteBadge, money, pct } from "@/components/ui";
import { counts, inbox, PRIMARY_MODEL, primaryEval, processed } from "@/lib/data";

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
