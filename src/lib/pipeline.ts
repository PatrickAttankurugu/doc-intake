import { decideRoute, runChecks, type SeenDocument } from "./checks";
import type { ExtractionRecord, ProcessedDocument, SupplierVersion } from "./types";

/**
 * Process documents in arrival order. Each document is checked against the supplier
 * master and against every document that arrived before it (for duplicates).
 * Pure function: same records in, same decisions out. That is what makes it replayable.
 */
export function processBatch(
  items: { id: string; received_at: string; record: ExtractionRecord }[],
  master: SupplierVersion[],
): ProcessedDocument[] {
  const ordered = [...items].sort((a, b) => a.received_at.localeCompare(b.received_at));
  const seen: SeenDocument[] = [];
  const out: ProcessedDocument[] = [];
  for (const item of ordered) {
    const { checks, supplier } = runChecks({ record: item.record, master, seen, receivedAt: item.received_at });
    const { route, reasons } = decideRoute(checks);
    const x = item.record.parsed;
    out.push({ id: item.id, received_at: item.received_at, record: item.record, extraction: x, supplier, checks, route, reasons });
    if (x) {
      seen.push({
        id: item.id,
        supplier_id: supplier?.supplier_id ?? null,
        invoice_number: x.invoice_number,
        invoice_date: x.invoice_date,
        total_gross: x.total_gross,
        document_type: x.document_type,
      });
    }
  }
  return out;
}

/** The duplicate-check history as seen by a given document: everything that arrived before it. */
export function seenBefore(history: ProcessedDocument[], id: string): SeenDocument[] {
  const me = history.find((d) => d.id === id);
  return history
    .filter((d) => d.extraction && (!me || d.received_at < me.received_at))
    .map((d) => ({
      id: d.id,
      supplier_id: d.supplier?.supplier_id ?? null,
      invoice_number: d.extraction!.invoice_number,
      invoice_date: d.extraction!.invoice_date,
      total_gross: d.extraction!.total_gross,
      document_type: d.extraction!.document_type,
    }));
}

/** Process one uploaded document against the demo batch (used by the live upload page). */
export function processSingle(
  record: ExtractionRecord,
  master: SupplierVersion[],
  history: ProcessedDocument[],
): ProcessedDocument {
  const seen: SeenDocument[] = history.filter((d) => d.extraction).map((d) => ({
    id: d.id,
    supplier_id: d.supplier?.supplier_id ?? null,
    invoice_number: d.extraction!.invoice_number,
    invoice_date: d.extraction!.invoice_date,
    total_gross: d.extraction!.total_gross,
    document_type: d.extraction!.document_type,
  }));
  const receivedAt = new Date().toISOString();
  const { checks, supplier } = runChecks({ record, master, seen, receivedAt });
  const { route, reasons } = decideRoute(checks);
  return { id: record.document_id, received_at: receivedAt, record, extraction: record.parsed, supplier, checks, route, reasons };
}
