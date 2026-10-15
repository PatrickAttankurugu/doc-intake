import Link from "next/link";
import { Card, RouteBadge, SectionTitle, money } from "@/components/ui";
import { DEMO_EUR_CHF, master, processed, toChf } from "@/lib/data";
import { formatIban } from "@/lib/identifiers";

export const metadata = { title: "Ledger · Intake" };

export default function LedgerPage() {
  const posted = processed.filter((p) => p.route === "approve" && p.extraction);
  const lines = posted.flatMap((p) => {
    const x = p.extraction!;
    // VAT is printed per rate, not per line. Allocate each rate's printed VAT across its lines
    // in proportion to their amounts, putting the rounding remainder on the last line, so the
    // ledger's line VAT always sums to exactly what the supplier invoiced.
    const vatByLine = new Map<number, number>();
    const rates = [...new Set(x.lines.map((l) => (x.reverse_charge ? 0 : l.vat_rate ?? 0)))];
    for (const rate of rates) {
      const idx = x.lines.map((l, i) => ({ l, i })).filter(({ l }) => (x.reverse_charge ? 0 : l.vat_rate ?? 0) === rate);
      const base = idx.reduce((a, { l }) => a + (l.line_amount ?? 0), 0);
      const printed = x.vat_summary.find((v) => v.rate === rate)?.vat_amount ?? Math.round(base * rate) / 100;
      let allocated = 0;
      idx.forEach(({ l, i }, k) => {
        const share = k === idx.length - 1 ? printed - allocated : Math.round((printed * (l.line_amount ?? 0)) / (base || 1) * 100) / 100;
        allocated += share;
        vatByLine.set(i, share);
      });
    }
    return x.lines.map((l, i) => {
      const amount = l.line_amount ?? 0;
      const rate = x.reverse_charge ? 0 : l.vat_rate ?? 0;
      const vat = vatByLine.get(i) ?? 0;
      const net = x.prices_include_vat ? amount - vat : amount;
      return {
        key: `${p.id}-${i + 1}`,
        doc: p.id,
        line: i + 1,
        supplier_sk: p.supplier?.supplier_sk ?? null,
        date: x.invoice_date,
        description: l.description,
        rate,
        currency: x.currency,
        net,
        vat,
        net_chf: toChf(net, x.currency),
      };
    });
  });
  const totalChf = lines.reduce((a, l) => a + l.net_chf, 0);
  const notPosted = processed.filter((p) => p.route !== "approve");

  return (
    <div className="space-y-10">
      <section className="max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight">Ledger</h1>
        <p className="mt-2 text-muted leading-relaxed">
          What the pipeline writes for analysis: a supplier dimension that keeps its full history, and a fact table at
          line grain. One row per invoice line, because VAT is set per line. Totals can always be summed up from lines,
          but lines can never be recovered from totals. Only documents that passed every check post here; every row
          traces back to a source file and an extraction record.
        </p>
      </section>

      <section>
        <SectionTitle
          sub={
            <>
              Slowly changing dimension, type 2. A bank change adds a new row with validity dates and keeps the old one.
              That history is how <Link href="/documents/inv-012" className="text-accent underline">inv-012</Link> was caught:
              its IBAN belongs to an account this supplier closed in March 2025.
            </>
          }
        >
          dim_supplier
        </SectionTitle>
        <Card className="overflow-x-auto">
          <table className="w-full text-sm min-w-[860px]">
            <thead className="text-xs text-muted text-left">
              <tr className="border-b border-line">
                {["sk", "supplier_id", "name", "vat_id", "iban", "valid_from", "valid_to", "current", "change_reason"].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium font-mono">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {master.map((m) => (
                <tr key={m.supplier_sk} className={m.is_current ? "" : "text-faint"}>
                  <td className="px-3 py-2 num">{m.supplier_sk}</td>
                  <td className="px-3 py-2 font-mono text-xs">{m.supplier_id}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{m.name}</td>
                  <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">{m.vat_id}</td>
                  <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">{m.iban ? formatIban(m.iban) : ""}</td>
                  <td className="px-3 py-2 num whitespace-nowrap">{m.valid_from}</td>
                  <td className="px-3 py-2 num whitespace-nowrap">{m.valid_to ?? "∞"}</td>
                  <td className="px-3 py-2">{m.is_current ? "yes" : "no"}</td>
                  <td className="px-3 py-2 text-xs">{m.change_reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      <section>
        <SectionTitle
          sub={`${lines.length} lines from ${posted.length} documents. CHF column uses an illustrative fixed EUR rate of ${DEMO_EUR_CHF} for the demo; production would use the rate on the payment date.`}
        >
          fact_ap_line
        </SectionTitle>
        <Card className="overflow-x-auto">
          <table className="w-full text-sm min-w-[860px]">
            <thead className="text-xs text-muted text-left">
              <tr className="border-b border-line">
                {["document", "line", "supplier_sk", "date", "description", "vat_rate", "cur", "net", "vat", "net_chf"].map((h) => (
                  <th key={h} className={`px-3 py-2 font-medium font-mono ${["net", "vat", "net_chf", "vat_rate"].includes(h) ? "text-right" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line num">
              {lines.map((l) => (
                <tr key={l.key}>
                  <td className="px-3 py-2"><Link href={`/documents/${l.doc}`} className="text-accent">{l.doc}</Link></td>
                  <td className="px-3 py-2">{l.line}</td>
                  <td className="px-3 py-2">{l.supplier_sk}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{l.date}</td>
                  <td className="px-3 py-2">{l.description}</td>
                  <td className="px-3 py-2 text-right">{l.rate}%</td>
                  <td className="px-3 py-2">{l.currency}</td>
                  <td className="px-3 py-2 text-right">{money(l.net)}</td>
                  <td className="px-3 py-2 text-right">{money(l.vat)}</td>
                  <td className="px-3 py-2 text-right">{money(l.net_chf)}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td className="px-3 py-2" colSpan={9}>Total posted, net of VAT, in CHF</td>
                <td className="px-3 py-2 text-right">{money(totalChf)}</td>
              </tr>
            </tbody>
          </table>
        </Card>
      </section>

      <section>
        <SectionTitle sub="Kept out of the ledger until a person clears them. Nothing is deleted; each keeps its extraction and check results.">
          Not posted ({notPosted.length})
        </SectionTitle>
        <Card>
          <ul className="divide-y divide-line">
            {notPosted.map((p) => (
              <li key={p.id} className="px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <Link href={`/documents/${p.id}`} className="text-accent font-mono text-xs w-16">{p.id}</Link>
                <span className="flex-1 min-w-40">{p.extraction?.supplier_name}</span>
                <span className="text-muted">{p.reasons.join(", ")}</span>
                <RouteBadge route={p.route} />
              </li>
            ))}
          </ul>
        </Card>
      </section>
    </div>
  );
}
