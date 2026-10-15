import inboxJson from "../../data/ground-truth.json";
import masterJson from "../../data/supplier-master.json";
import runsJson from "../../data/runs.json";
import { evaluateRun } from "./evaluate";
import { processBatch } from "./pipeline";
import type { ExtractionRecord, InboxItem, ProcessedDocument, SupplierVersion } from "./types";

export const inbox = inboxJson as InboxItem[];
export const master = masterJson as SupplierVersion[];
const runs = runsJson as unknown as { primary: string; models: string[]; records: Record<string, Record<string, ExtractionRecord>> };

export const PRIMARY_MODEL = runs.primary;
export const MODELS = runs.models;

function runFor(model: string): ProcessedDocument[] {
  const recs = runs.records[model];
  return processBatch(
    inbox.filter((i) => recs[i.id]).map((i) => ({ id: i.id, received_at: i.received_at, record: recs[i.id] })),
    master,
  );
}

export const processed = runFor(PRIMARY_MODEL);
export const evaluations = MODELS.map((m) => evaluateRun(m, inbox, runFor(m)));
export const primaryEval = evaluations[0];

export const getItem = (id: string) => inbox.find((i) => i.id === id);
export const getProcessed = (id: string) => processed.find((p) => p.id === id);

// Illustrative fixed rate for the demo ledger only; production uses the payment-date rate.
export const DEMO_EUR_CHF = 0.94;
export const toChf = (amount: number, currency: string | null) => (currency === "EUR" ? amount * DEMO_EUR_CHF : amount);

export const counts = {
  approve: processed.filter((p) => p.route === "approve").length,
  review: processed.filter((p) => p.route === "review").length,
  hold: processed.filter((p) => p.route === "hold").length,
};
