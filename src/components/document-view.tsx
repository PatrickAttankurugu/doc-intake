import { scoreFields } from "@/lib/evaluate";
import { formatIban } from "@/lib/identifiers";
import type { InboxItem, ProcessedDocument } from "@/lib/types";
import { Card, CheckRow, ROUTE_LABEL, RouteBadge, SectionTitle, money } from "./ui";

const ROUTE_EXPLAIN = {
  approve: "Every check passed. The document can post to the ledger and enter the payment run without a person touching it.",
  review: "Something does not add up or could not be read with confidence. A person looks at the flagged items before it posts.",
  hold: "Payment is blocked. This is a fraud or double-payment control, and it needs to be cleared by someone with authority.",
} as const;

export function DocumentView({
  doc,
  imageSrc,
  truth,
  scenario,
  reviewSlot,
}: {
  doc: ProcessedDocument;
  imageSrc: string | null;
  truth?: InboxItem["truth"];
  scenario?: string;
  reviewSlot?: React.ReactNode;
}) {
  const x = doc.extraction;
  const scored = truth ? new Map(scoreFields(truth, x).map((f) => [f.field, f])) : null;
  const conf = x?.field_confidence;
  const failed = doc.checks.filter((c) => c.status === "fail");

  const fields: { k: string; label: string; v: React.ReactNode; c?: number }[] = x
    ? [
        { k: "document_type", label: "Document type", v: x.document_type.replace("_", " ") },
        { k: "supplier_name", label: "Supplier", v: x.supplier_name, c: conf?.supplier_name },
        { k: "supplier_vat_id", label: "Supplier VAT no.", v: x.supplier_vat_id },
        { k: "invoice_number", label: "Number", v: x.invoice_number, c: conf?.invoice_number },
        { k: "invoice_date", label: "Date", v: x.invoice_date, c: conf?.invoice_date },
        { k: "due_date", label: "Due", v: x.due_date },
        { k: "currency", label: "Currency", v: x.currency },
        { k: "subtotal_net", label: "Net subtotal", v: money(x.subtotal_net) },
        { k: "total_vat", label: "VAT", v: money(x.total_vat) },
        { k: "total_gross", label: "Total", v: money(x.total_gross), c: conf?.total_gross },
        { k: "iban", label: "IBAN", v: x.iban ? formatIban(x.iban) : null, c: conf?.iban },
        { k: "payment_reference", label: "Reference", v: x.payment_reference },
      ]
    : [];

  return (
    <div className="space-y-6">
      {scenario && (
        <div className="rounded-lg border border-accent/20 bg-accent/5 px-4 py-3 text-sm">
          <span className="font-medium text-accent">What this document tests: </span>
          {scenario}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="space-y-3 lg:sticky lg:top-4 self-start">
          {imageSrc ? (
            <a href={imageSrc} target="_blank" rel="noreferrer" className="block rounded-lg border border-line bg-card overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageSrc} alt="Source document" className="w-full h-auto" />
            </a>
          ) : (
            <Card className="p-6 text-sm text-muted">Source preview not available for this file type.</Card>
          )}
          {imageSrc && <p className="text-xs text-faint">The source exactly as received. Click to open full size.</p>}
        </div>

        <div className="space-y-6 min-w-0">
          <Card className="p-4">
            <div className="flex flex-wrap items-center gap-3">
              <RouteBadge route={doc.route} size="lg" />
              {failed.length > 0 && (
                <span className="text-sm text-muted">
                  {failed.length} check{failed.length > 1 ? "s" : ""} failed
                </span>
              )}
            </div>
            <p className="text-sm text-muted mt-2">{ROUTE_EXPLAIN[doc.route]}</p>
            {failed.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {failed.map((c) => (
                  <li key={c.id} className="text-sm">
                    <span className={`font-medium ${c.severity === "hold" ? "text-hold" : "text-review"}`}>{c.label}: </span>
                    {c.detail}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {reviewSlot}

          <div>
            <SectionTitle
              sub={
                truth
                  ? "What the model read, with its own confidence. The last column compares against the answer key used to generate the document."
                  : "What the model read, with its own confidence."
              }
            >
              Extracted fields
            </SectionTitle>
            {x ? (
              <Card className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted text-left">
                    <tr className="border-b border-line">
                      <th className="px-4 py-2 font-medium">Field</th>
                      <th className="px-4 py-2 font-medium">Value</th>
                      <th className="px-4 py-2 font-medium text-right">Conf.</th>
                      {scored && <th className="px-4 py-2 font-medium text-right">Key</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {fields.map((f) => {
                      const s = scored?.get(f.k as never);
                      return (
                        <tr key={f.k}>
                          <td className="px-4 py-2 text-muted whitespace-nowrap">{f.label}</td>
                          <td className="px-4 py-2 num break-all">{f.v ?? <span className="text-faint">none</span>}</td>
                          <td className={`px-4 py-2 text-right num ${f.c !== undefined && f.c < 0.8 ? "text-review font-medium" : "text-faint"}`}>
                            {f.c !== undefined ? f.c.toFixed(2) : ""}
                          </td>
                          {scored && (
                            <td className="px-4 py-2 text-right" title={s && !s.correct ? `Expected ${s.expected}` : undefined}>
                              {s ? (s.correct ? <span className="text-approve">✓</span> : <span className="text-hold">✕ {s.expected}</span>) : ""}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Card>
            ) : (
              <Card className="p-4 text-sm text-hold">The model output could not be parsed. {doc.record.parse_error}</Card>
            )}
          </div>

          {x && x.lines.length > 0 && (
            <div>
              <SectionTitle sub={x.prices_include_vat ? "Amounts include VAT, as printed on the receipt." : "Amounts before VAT, as printed."}>
                Line items ({x.lines.length})
                {scored && (
                  <span className={`ml-2 text-xs font-normal ${scored.get("line_items")?.correct ? "text-approve" : "text-hold"}`}>
                    {scored.get("line_items")?.correct ? "✓ all lines match the key" : "✕ differs from the key"}
                  </span>
                )}
              </SectionTitle>
              <Card className="overflow-x-auto">
                <table className="w-full text-sm min-w-[480px]">
                  <thead className="text-xs text-muted text-left">
                    <tr className="border-b border-line">
                      <th className="px-4 py-2 font-medium">Description</th>
                      <th className="px-4 py-2 font-medium text-right">Qty</th>
                      <th className="px-4 py-2 font-medium text-right">Price</th>
                      <th className="px-4 py-2 font-medium text-right">VAT</th>
                      <th className="px-4 py-2 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line num">
                    {x.lines.map((l, i) => (
                      <tr key={i}>
                        <td className="px-4 py-2">{l.description}</td>
                        <td className="px-4 py-2 text-right">{l.quantity ?? "–"}</td>
                        <td className="px-4 py-2 text-right">{money(l.unit_price)}</td>
                        <td className="px-4 py-2 text-right">{l.vat_rate !== null ? `${l.vat_rate}%` : "–"}</td>
                        <td className="px-4 py-2 text-right">{money(l.line_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </div>
          )}

          <div>
            <SectionTitle sub="Deterministic rules. No model involved, so the same input always gives the same answer.">
              Checks ({doc.checks.filter((c) => c.status === "pass").length} passed of {doc.checks.filter((c) => c.status !== "skip").length} applicable)
            </SectionTitle>
            <Card>
              <ul className="divide-y divide-line">
                {doc.checks.filter((c) => c.status === "fail" || c.status === "warn").map((c) => (
                  <CheckRow key={c.id} c={c} />
                ))}
              </ul>
              <details className={doc.checks.some((c) => c.status === "fail" || c.status === "warn") ? "border-t border-line" : ""}>
                <summary className="cursor-pointer px-4 py-3 text-sm text-accent">
                  {doc.checks.filter((c) => c.status === "pass").length} passed
                  {doc.checks.some((c) => c.status === "skip") ? `, ${doc.checks.filter((c) => c.status === "skip").length} not applicable` : ""}
                </summary>
                <ul className="divide-y divide-line border-t border-line">
                  {doc.checks.filter((c) => c.status === "pass" || c.status === "skip").map((c) => (
                    <CheckRow key={c.id} c={c} />
                  ))}
                </ul>
              </details>
            </Card>
          </div>

          {x && x.uncertain.length > 0 && (
            <div>
              <SectionTitle sub="Notes the model raised about its own reading.">Model uncertainty notes</SectionTitle>
              <Card className="p-4">
                <ul className="list-disc pl-5 text-sm text-muted space-y-1">
                  {x.uncertain.map((u, i) => (
                    <li key={i}>{u}</li>
                  ))}
                </ul>
              </Card>
            </div>
          )}

          <div>
            <SectionTitle sub="Enough to reproduce or re-run this result later, for example when a better model arrives.">Audit record</SectionTitle>
            <Card className="p-4 text-sm">
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
                <dt className="text-muted">Decision</dt>
                <dd>{ROUTE_LABEL[doc.route]}{doc.supplier ? ` · supplier ${doc.supplier.supplier_id}, supplier_sk ${doc.supplier.supplier_sk}` : ""}</dd>
                <dt className="text-muted">Source SHA-256</dt>
                <dd className="font-mono text-xs break-all">{doc.record.source_sha256}</dd>
                <dt className="text-muted">Source</dt>
                <dd>{doc.record.mime_type}, {(doc.record.source_bytes / 1024).toFixed(0)} KB</dd>
                <dt className="text-muted">Model</dt>
                <dd className="font-mono text-xs">{doc.record.model}</dd>
                <dt className="text-muted">Prompt version</dt>
                <dd className="font-mono text-xs">{doc.record.prompt_version}</dd>
                <dt className="text-muted">Extracted at</dt>
                <dd className="num">{doc.record.extracted_at.replace("T", " ").slice(0, 19)} UTC</dd>
                <dt className="text-muted">Latency / tokens</dt>
                <dd className="num">
                  {(doc.record.latency_ms / 1000).toFixed(1)} s · {doc.record.input_tokens ?? "?"} in / {doc.record.output_tokens ?? "?"} out
                </dd>
              </dl>
              <details className="mt-3">
                <summary className="cursor-pointer text-accent text-sm">Raw model output (stored unchanged)</summary>
                <pre className="mt-2 max-h-96 overflow-auto rounded bg-paper border border-line p-3 text-xs font-mono whitespace-pre-wrap break-all">
                  {doc.record.raw_response}
                </pre>
              </details>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
