import { inbox } from "@/lib/data";
import { TryClient } from "./try-client";

export const metadata = { title: "Try your own · Intake" };

export default function TryPage() {
  const samples = inbox.map((i) => ({ id: i.id, file: i.file, label: `${i.truth.supplier_name} (${i.channel})` }));
  return (
    <div className="space-y-6">
      <section className="max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight">Try your own document</h1>
        <p className="mt-2 text-muted leading-relaxed">
          Upload an invoice, credit note or receipt (photo, scan or PDF, up to 4 MB). It goes through the same extraction
          and the same rules, live. It usually takes 10 to 30 seconds, and up to two minutes when the model provider is busy. Your file is checked against the demo&apos;s fictional
          supplier master, so a real supplier will show as unknown. That is the correct behaviour for a supplier nobody
          has onboarded.
        </p>
        <p className="mt-3 text-sm rounded-md border border-review/30 bg-review-bg px-3 py-2 text-ink">
          Please use sample or anonymised documents. This demo sends the file to Google&apos;s Gemini API on a free-tier
          key, whose terms allow the provider to use inputs to improve its services. Nothing is stored by this site.
        </p>
      </section>
      <TryClient samples={samples} />
    </div>
  );
}
