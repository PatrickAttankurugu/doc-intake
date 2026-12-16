import { processed } from "@/lib/data";
import { ApprovalsClient, type QueueDoc } from "./approvals-client";

export const metadata = { title: "Approvals · Intake" };

export default function ApprovalsPage() {
  const docs: QueueDoc[] = processed.map((p) => ({
    id: p.id,
    received_at: p.received_at,
    route: p.route,
    reasons: p.reasons,
    supplier: p.supplier?.name ?? p.extraction?.supplier_name ?? null,
    document_type: p.extraction?.document_type ?? null,
    invoice_number: p.extraction?.invoice_number ?? null,
    currency: p.extraction?.currency ?? null,
    total_gross: p.extraction?.total_gross ?? null,
  }));
  return (
    <div className="space-y-8">
      <section className="max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-tight">Approvals</h1>
        <p className="mt-2 text-muted leading-relaxed">
          The rules propose a queue; a named reviewer decides. Only approved documents reach the spreadsheet export, and
          each exported row carries who approved it, when, why, and the model, prompt and rules versions behind it.
        </p>
        <ul className="mt-3 text-sm text-muted list-disc pl-5 space-y-1">
          <li>Ready to post: approve with one click, or reject with a note.</li>
          <li>Needs review: approving needs a note saying why the failed check is acceptable.</li>
          <li>Payment hold: cannot be approved here. Fix the cause on the document page first, or reject.</li>
        </ul>
        <p className="mt-3 text-xs text-muted">Decisions live in this browser tab only. Nothing is stored by this site.</p>
      </section>
      <ApprovalsClient docs={docs} />
    </div>
  );
}
