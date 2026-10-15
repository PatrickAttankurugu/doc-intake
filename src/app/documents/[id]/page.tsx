import Link from "next/link";
import { notFound } from "next/navigation";
import { DocumentView } from "@/components/document-view";
import { ReviewPanel } from "@/components/review-panel";
import { getItem, getProcessed, master, processed } from "@/lib/data";
import { seenBefore } from "@/lib/pipeline";

export function generateStaticParams() {
  return processed.map((p) => ({ id: p.id }));
}

export async function generateMetadata({ params }: PageProps<"/documents/[id]">) {
  const { id } = await params;
  const p = getProcessed(id);
  return { title: `${p?.extraction?.supplier_name ?? id} · Intake` };
}

export default async function DocumentPage({ params }: PageProps<"/documents/[id]">) {
  const { id } = await params;
  const doc = getProcessed(id);
  const item = getItem(id);
  if (!doc || !item) notFound();
  const idx = processed.findIndex((p) => p.id === id);
  const prev = processed[idx - 1];
  const next = processed[idx + 1];
  const x = doc.extraction;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <Link href="/" className="text-muted hover:text-ink">← Overview</Link>
        <div className="flex gap-4">
          {prev ? <Link href={`/documents/${prev.id}`} className="text-muted hover:text-ink">← Previous</Link> : <span />}
          {next && <Link href={`/documents/${next.id}`} className="text-muted hover:text-ink">Next →</Link>}
        </div>
      </div>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {x?.supplier_name ?? id} <span className="text-muted font-normal">{x?.invoice_number}</span>
        </h1>
        <p className="text-sm text-muted mt-1">
          Received {item.received_at.replace("T", " ").slice(0, 16)} UTC · {item.channel} · document {idx + 1} of {processed.length}
        </p>
      </div>
      <DocumentView
        doc={doc}
        imageSrc={item.file}
        truth={item.truth}
        scenario={item.scenario}
        reviewSlot={doc.route !== "approve" ? <ReviewPanel doc={doc} master={master} seen={seenBefore(processed, doc.id)} /> : undefined}
      />
    </div>
  );
}
