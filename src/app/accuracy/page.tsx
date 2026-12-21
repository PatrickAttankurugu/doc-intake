import Link from "next/link";
import { Card, SectionTitle, pct } from "@/components/ui";
import { FIELDS } from "@/lib/evaluate";
import { evaluations, inbox } from "@/lib/data";

export const metadata = { title: "Accuracy" };

export default function AccuracyPage() {
  const flagsPlanted = inbox.reduce((a, i) => a + i.expected_flags.length, 0);
  const primary = evaluations[0];
  return (
    <div className="space-y-10">
      <section className="max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight">Accuracy</h1>
        <p className="mt-2 text-muted leading-relaxed">
          Every document was generated from an answer key, so extraction is scored field by field against
          what is printed. The same twelve documents were run through {evaluations.length} models with the same prompt version.
          The routing score asks the question that matters to a finance team: did each document land in the right queue?
        </p>
      </section>

      <section>
        <SectionTitle sub="Same documents, same prompt, same rules. Only the model changes.">Model comparison</SectionTitle>
        <Card className="overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead className="text-xs text-muted text-left">
              <tr className="border-b border-line">
                <th className="px-4 py-2 font-medium">Model</th>
                <th className="px-4 py-2 font-medium text-right">Fields correct</th>
                <th className="px-4 py-2 font-medium text-right">Routed correctly</th>
                <th className="px-4 py-2 font-medium text-right">Planted problems caught</th>
                <th className="px-4 py-2 font-medium text-right">Median latency</th>
                <th className="px-4 py-2 font-medium text-right">Avg tokens in / out</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line num">
              {evaluations.map((e, i) => (
                <tr key={e.model}>
                  <td className="px-4 py-2 font-mono text-xs">
                    {e.model}
                    {i === 0 && <span className="ml-2 font-sans text-[11px] rounded bg-accent/10 text-accent px-1.5 py-0.5">used in this demo</span>}
                  </td>
                  <td className="px-4 py-2 text-right">{pct(e.fieldAccuracy)} <span className="text-faint">({e.misses.length} wrong)</span></td>
                  <td className="px-4 py-2 text-right">{Math.round(e.routeAccuracy * inbox.length)} / {inbox.length}</td>
                  <td className="px-4 py-2 text-right">{Math.round(e.flagRecall * flagsPlanted)} / {flagsPlanted}</td>
                  <td className="px-4 py-2 text-right">{(e.medianLatencyMs / 1000).toFixed(1)} s</td>
                  <td className="px-4 py-2 text-right">{e.avgInputTokens} / {e.avgOutputTokens}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      <section>
        <SectionTitle sub={`${primary.model}, by field, across all ${inbox.length} documents.`}>Field accuracy</SectionTitle>
        <Card className="p-4">
          <ul className="grid sm:grid-cols-2 gap-x-8 gap-y-2">
            {FIELDS.map((f) => {
              const v = primary.perField[f];
              const r = v.correct / v.total;
              return (
                <li key={f} className="text-sm">
                  <div className="flex justify-between"><span className="font-mono text-xs">{f}</span><span className="num text-muted">{v.correct}/{v.total}</span></div>
                  <div className="h-1.5 mt-1 rounded bg-line overflow-hidden">
                    <div className={`h-full ${r === 1 ? "bg-approve" : "bg-review"}`} style={{ width: `${r * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </section>

      <section>
        <SectionTitle sub="Every field any model got wrong, and every document any model routed to the wrong queue.">Every miss</SectionTitle>
        <div className="grid gap-4 lg:grid-cols-2">
          {evaluations.map((e) => (
            <Card key={e.model} className="p-4">
              <div className="font-mono text-xs mb-2">{e.model}</div>
              {e.misses.length === 0 && e.routeMisses.length === 0 ? (
                <p className="text-sm text-muted">No misses.</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {e.routeMisses.map((m) => (
                    <li key={`r-${m.id}`}>
                      <Link href={`/documents/${m.id}`} className="font-mono text-xs text-accent">{m.id}</Link>{" "}
                      <span className="text-hold">routed {m.got}, should be {m.expected}</span>
                    </li>
                  ))}
                  {e.misses.map((m, i) => (
                    <li key={i} className="break-words">
                      <Link href={`/documents/${m.id}`} className="font-mono text-xs text-accent">{m.id}</Link>{" "}
                      <span className="font-mono text-xs">{m.field}</span>: read <span className="num">{m.got}</span>, printed{" "}
                      <span className="num">{m.expected}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ))}
        </div>
      </section>

      <section className="max-w-3xl">
        <SectionTitle>How to read these numbers</SectionTitle>
        <div className="text-sm text-muted leading-relaxed space-y-3">
          <p>
            Twelve documents is a demonstration, not a benchmark. A production evaluation set would be several hundred real
            documents, labelled by the finance team, stratified by supplier, language and capture channel, and re-run on
            every prompt or model change before it ships.
          </p>
          <p>
            gemini-3.8-flash scored one field higher than Claude and took about twice as long per document. On twelve
            documents, one field does not separate two models.
          </p>
          <p>
            The confidence the model reports about itself is a weak signal. gemini-3.1-flash-lite reported 1.0 on every field
            of the hotel folio it misread. That is why routing leans on checks that can be computed: arithmetic, check
            digits, supplier history. In production, confidence thresholds would be calibrated against the labelled set
            instead of trusted as reported.
          </p>
          <p>
            A wrong extraction does not have to mean a wrong payment. gemini-3.1-flash-lite decided the hotel folio&apos;s prices
            included VAT. The VAT arithmetic then failed, and the document went to review instead of the payment run. The
            same applies to a misread digit in an amount or an IBAN: the arithmetic or the check digit breaks.
          </p>
          <p>
            Claude&apos;s one miss is a rule break, not a misreading: the till receipt prints a single VAT rate in its totals,
            and the model copied that rate onto each line, where none is printed. It did not change the routing (the vendor
            is unknown, so the receipt goes to review either way). In a production loop this becomes a prompt change and a
            regression case in the evaluation set.
          </p>
        </div>
      </section>
    </div>
  );
}
