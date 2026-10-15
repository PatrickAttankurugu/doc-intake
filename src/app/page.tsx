import Image from "next/image";
import Link from "next/link";
import { Disclosure, RouteBadge, money } from "@/components/ui";
import { counts, inbox, primaryEval, processed } from "@/lib/data";

const START_HERE = [
  { id: "inv-007", route: "hold" as const, title: "New bank details on a known supplier", body: "The IBAN is valid but has never been on file." },
  { id: "inv-006", route: "hold" as const, title: "Reminder for an invoice already received", body: "Paying it would pay the same invoice twice." },
  { id: "inv-005", route: "review" as const, title: "Subtotal that does not match the lines", body: "Transcribed as printed, caught by the arithmetic check." },
];

const DATA_SIDE = [
  { href: "/data-model", title: "Data model", body: "Raw layer, star schema at line grain, supplier history as a type 2 dimension, lineage." },
  { href: "/warehouse", title: "Warehouse", body: "Versioned SQL built in DuckDB, data tests that fail the build, and the queries an auditor asks." },
];

export default function OverviewPage() {
  const byId = new Map(inbox.map((i) => [i.id, i]));
  return (
    <div className="space-y-14">
      <section className="max-w-2xl pt-2">
        <p className="text-sm text-muted">Accounts-payable intake, end to end</p>
        <h1 className="mt-2 text-3xl sm:text-[2.5rem] font-semibold tracking-tight leading-tight">
          Supplier documents to auditable ledger rows
        </h1>
        <p className="mt-4 text-lg text-muted leading-relaxed">
          A model transcribes each invoice, receipt or credit note. Deterministic controls decide whether it posts, goes to
          a reviewer or is held from payment. Every step is stored and modelled in a warehouse.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/try" className="rounded-md bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink/85">Run a document yourself</Link>
          <Link href="/data-model" className="rounded-md border border-line bg-card px-4 py-2 text-sm font-medium hover:border-ink/40">See the data model</Link>
        </div>
      </section>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-lg border border-line bg-line">
        <Stat label="Ready to post" value={counts.approve} tone="text-approve" />
        <Stat label="Needs review" value={counts.review} tone="text-review" />
        <Stat label="Payment hold" value={counts.hold} tone="text-hold" />
        <Stat label="Routed correctly" value={`${Math.round(primaryEval.routeAccuracy * inbox.length)}/${inbox.length}`} href="/accuracy" />
      </section>

      <section>
        <h2 className="text-sm font-medium text-muted mb-3">Three documents from the inbox, three different controls</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {START_HERE.map((s) => (
            <Link key={s.id} href={`/documents/${s.id}`} className="group rounded-lg border border-line bg-card p-5 hover:border-faint transition-colors">
              <RouteBadge route={s.route} />
              <div className="mt-3 font-medium group-hover:underline underline-offset-4">{s.title}</div>
              <p className="mt-1 text-sm text-muted">{s.body}</p>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-sm font-medium text-muted mb-3">Data architecture</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {DATA_SIDE.map((d) => (
            <Link key={d.href} href={d.href} className="group rounded-lg border border-line bg-card p-5 hover:border-faint transition-colors">
              <div className="font-medium group-hover:underline underline-offset-4">{d.title}</div>
              <p className="text-sm text-muted mt-1">{d.body}</p>
            </Link>
          ))}
        </div>
      </section>

      <Disclosure title="All 12 documents" meta="in order of arrival">
        <ul className="divide-y divide-line">
          {processed.map((p) => {
            const item = byId.get(p.id)!;
            const x = p.extraction;
            return (
              <li key={p.id}>
                <Link href={`/documents/${p.id}`} className="flex items-center gap-4 px-4 py-2.5 hover:bg-paper transition-colors">
                  <div className="relative h-10 w-8 shrink-0 overflow-hidden rounded border border-line bg-paper">
                    <Image src={item.file} alt="" fill sizes="32px" className="object-cover object-top" />
                  </div>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{x?.supplier_name ?? "Unreadable"}</span>
                  <span className="num text-sm text-muted hidden sm:inline">{money(x?.total_gross, x?.currency)}</span>
                  <RouteBadge route={p.route} />
                </Link>
              </li>
            );
          })}
        </ul>
      </Disclosure>
    </div>
  );
}

function Stat({ label, value, tone = "", href }: { label: string; value: React.ReactNode; tone?: string; href?: string }) {
  const body = (
    <div className="bg-card px-5 py-4 h-full">
      <div className={`text-3xl font-semibold num ${tone}`}>{value}</div>
      <div className="text-xs text-muted mt-1">{label}</div>
    </div>
  );
  return href ? <Link href={href} className="block hover:opacity-90">{body}</Link> : body;
}
