"use client";

import { useMemo, useState } from "react";
import { decideRoute, runChecks, type SeenDocument } from "@/lib/checks";
import { compact, findTransposition, formatIban, ibanIsValid } from "@/lib/identifiers";
import type { Extraction, ProcessedDocument, Route, SupplierVersion } from "@/lib/types";
import { ROUTE_LABEL, RouteBadge } from "./ui";

type Field = "supplier_name" | "invoice_number" | "invoice_date" | "currency" | "subtotal_net" | "total_vat" | "total_gross" | "iban" | "payment_reference";
const FIELDS: { k: Field; label: string; numeric?: boolean }[] = [
  { k: "iban", label: "IBAN" },
  { k: "total_gross", label: "Total", numeric: true },
  { k: "subtotal_net", label: "Net subtotal", numeric: true },
  { k: "total_vat", label: "VAT", numeric: true },
  { k: "invoice_number", label: "Number" },
  { k: "invoice_date", label: "Date (YYYY-MM-DD)" },
  { k: "supplier_name", label: "Supplier" },
  { k: "currency", label: "Currency" },
  { k: "payment_reference", label: "Payment reference" },
];

type Action =
  | { kind: "correct"; field: Field; from: string; to: string; reason: string }
  | { kind: "bank_change"; supplier_id: string; iban: string; reason: string }
  | { kind: "reject"; reason: string }
  | { kind: "void"; reason: string };

type Logged = Action & { seq: number; at: string };

const show = (v: unknown) => (v === null || v === undefined || v === "" ? "none" : String(v));

export function ReviewPanel({ doc, master, seen }: { doc: ProcessedDocument; master: SupplierVersion[]; seen: SeenDocument[] }) {
  const [log, setLog] = useState<Logged[]>([]);
  const [mode, setMode] = useState<null | "correct" | "bank_change" | "reject" | "void">(null);
  const [field, setField] = useState<Field>("iban");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");

  const x0 = doc.extraction;

  // Replay the append-only log to get current state. Nothing is ever overwritten.
  const state = useMemo(() => {
    let x: Extraction | null = x0 ? { ...x0 } : null;
    let m = master.map((r) => ({ ...r }));
    let closed: "rejected" | "voided" | null = null;
    const scdChanges: { closed: SupplierVersion; opened: SupplierVersion }[] = [];
    for (const a of log) {
      if (a.kind === "correct" && x) {
        const f = FIELDS.find((f) => f.k === a.field)!;
        const v = a.to.trim() === "" ? null : f.numeric ? Number(a.to.replace(/['\s]/g, "")) : a.field === "iban" ? compact(a.to) : a.to.trim();
        x = { ...x, [a.field]: v } as Extraction;
      }
      if (a.kind === "bank_change") {
        const cur = m.find((r) => r.supplier_id === a.supplier_id && r.is_current)!;
        const day = a.at.slice(0, 10);
        const yesterday = new Date(Date.parse(day) - 86400000).toISOString().slice(0, 10);
        const closedRow = { ...cur, valid_to: yesterday, is_current: false };
        const opened: SupplierVersion = {
          ...cur, supplier_sk: Math.max(...m.map((r) => r.supplier_sk)) + 1, iban: a.iban, valid_from: day,
          valid_to: null, is_current: true, change_reason: `Bank change verified by call-back ${day}`,
        };
        m = m.map((r) => (r.supplier_sk === cur.supplier_sk ? closedRow : r)).concat(opened);
        scdChanges.push({ closed: closedRow, opened });
      }
      if (a.kind === "reject") closed = "rejected";
      if (a.kind === "void") closed = "voided";
    }
    const record = { ...doc.record, parsed: x };
    const { checks } = runChecks({ record, master: m, seen, receivedAt: doc.received_at });
    const { route, reasons } = decideRoute(checks);
    return { x, checks, route, reasons, closed, scdChanges };
  }, [log, x0, master, doc.record, doc.received_at, seen]);

  const failing = state.checks.filter((c) => c.status === "fail");
  const failIds = new Set(failing.map((c) => c.id));
  const changed = state.checks.filter((c) => {
    const before = doc.checks.find((b) => b.id === c.id);
    return before && before.status !== c.status;
  });

  const ibanCheck = doc.checks.find((c) => c.id === "iban_checksum");
  const transposition = x0?.iban && !ibanIsValid(x0.iban) ? findTransposition(x0.iban, master.map((m) => m.iban ?? "")) : null;
  const supplierCurrent = doc.supplier ? master.find((m) => m.supplier_id === doc.supplier!.supplier_id && m.is_current) : null;
  const neverOnFile = state.x?.iban && doc.supplier && !master.some((m) => m.supplier_id === doc.supplier!.supplier_id && m.iban && compact(m.iban) === compact(state.x!.iban!));
  const canBankChange = failIds.has("bank_account_history") && neverOnFile && !state.scdChanges.length;

  function submit(a: Action) {
    setLog((l) => [...l, { ...a, seq: l.length + 2, at: new Date().toISOString() }]);
    setMode(null);
    setValue("");
    setReason("");
  }

  const reasonOk = reason.trim().length >= 3;
  const finalLabel = state.closed === "rejected" ? "Rejected, supplier asked for a corrected document" : state.closed === "voided" ? "Voided as a duplicate, will never be paid" : null;

  return (
    <div className="rounded-lg border border-line bg-card">
      <div className="px-4 py-3 border-b border-line flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold">Review this document</div>
          <div className="text-xs text-muted">Act as the reviewer. Every action is appended to the log below and the rules re-run.</div>
        </div>
        {finalLabel ? (
          <span className="rounded-full bg-ink/5 px-3 py-1 text-sm font-medium">{finalLabel}</span>
        ) : (
          <RouteBadge route={state.route} size="lg" />
        )}
      </div>

      {!state.closed && (
        <div className="px-4 py-3 space-y-3">
          {state.route === "approve" ? (
            <p className="text-sm text-approve">All checks now pass. The document can post to the ledger and enter the payment run.</p>
          ) : (
            <p className="text-sm text-muted">
              Open: {state.reasons.join(", ")}.{" "}
              {state.route === "hold" && "There is no approve-anyway button for a hold: it clears only when its cause is fixed."}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Btn on={mode === "correct"} onClick={() => setMode(mode === "correct" ? null : "correct")}>Correct a field</Btn>
            {canBankChange && <Btn on={mode === "bank_change"} onClick={() => setMode(mode === "bank_change" ? null : "bank_change")}>Record verified bank change</Btn>}
            {failIds.has("duplicate") && <Btn on={mode === "void"} onClick={() => setMode(mode === "void" ? null : "void")}>Void as duplicate</Btn>}
            {state.route !== "approve" && <Btn on={mode === "reject"} onClick={() => setMode(mode === "reject" ? null : "reject")}>Reject, request corrected document</Btn>}
          </div>

          {mode === "correct" && state.x && (
            <div className="rounded-md border border-line bg-paper p-3 space-y-2">
              <div className="grid gap-2 sm:grid-cols-[180px_1fr]">
                <select value={field} onChange={(e) => { setField(e.target.value as Field); setValue(""); }} className="rounded border border-line bg-card px-2 py-1.5 text-sm">
                  {FIELDS.map((f) => <option key={f.k} value={f.k}>{f.label}</option>)}
                </select>
                <input value={value} onChange={(e) => setValue(e.target.value)} placeholder={`Currently: ${show(state.x[field])}`} className="rounded border border-line bg-card px-2 py-1.5 text-sm font-mono min-w-0" />
              </div>
              {field === "iban" && transposition && ibanCheck?.status === "fail" && (
                <button className="text-xs text-accent underline" onClick={() => { setValue(formatIban(transposition)); setReason("Typing error on invoice: two digits swapped. Matches the IBAN on file."); }}>
                  Use the IBAN on file ({formatIban(transposition)})
                </button>
              )}
              {field === "iban" && failIds.has("bank_account_history") && !neverOnFile && supplierCurrent?.iban && (
                <button className="text-xs text-accent underline" onClick={() => { setValue(formatIban(supplierCurrent.iban!)); setReason("Supplier confirmed by phone: invoice template carried the closed account. Pay the current account."); }}>
                  Use the current account on file ({formatIban(supplierCurrent.iban)})
                </button>
              )}
              <ReasonInput reason={reason} setReason={setReason} />
              <button
                disabled={!reasonOk || value.trim() === "" || !state.x}
                onClick={() => submit({ kind: "correct", field, from: show(state.x![field]), to: value, reason })}
                className="rounded-md bg-ink text-white px-3 py-1.5 text-sm disabled:opacity-40"
              >
                Save correction as a new version
              </button>
            </div>
          )}

          {mode === "bank_change" && doc.supplier && state.x?.iban && (
            <div className="rounded-md border border-line bg-paper p-3 space-y-2 text-sm">
              <p className="text-muted">
                Only after calling {doc.supplier.name} on the number already on file (not one printed on this invoice) and
                confirming the new account. This closes the current supplier version and opens a new one.
              </p>
              <ReasonInput reason={reason} setReason={setReason} placeholder="e.g. Called accounts on +41 file number, confirmed new UBS account" />
              <button disabled={!reasonOk} onClick={() => submit({ kind: "bank_change", supplier_id: doc.supplier!.supplier_id, iban: compact(state.x!.iban!), reason })} className="rounded-md bg-ink text-white px-3 py-1.5 text-sm disabled:opacity-40">
                Record verified bank change
              </button>
            </div>
          )}

          {(mode === "reject" || mode === "void") && (
            <div className="rounded-md border border-line bg-paper p-3 space-y-2">
              <ReasonInput reason={reason} setReason={setReason} />
              <button disabled={!reasonOk} onClick={() => submit({ kind: mode, reason })} className="rounded-md bg-ink text-white px-3 py-1.5 text-sm disabled:opacity-40">
                {mode === "reject" ? "Reject document" : "Void document"}
              </button>
            </div>
          )}
        </div>
      )}

      {changed.length > 0 && (
        <div className="px-4 py-3 border-t border-line text-sm">
          <div className="font-medium mb-1">Re-checked</div>
          <ul className="space-y-1">
            {changed.map((c) => (
              <li key={c.id}>
                <span className={c.status === "pass" ? "text-approve" : "text-hold"}>{c.status === "pass" ? "✓" : "✕"}</span> {c.label}:{" "}
                <span className="text-muted">{c.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {state.scdChanges.map((s) => (
        <div key={s.opened.supplier_sk} className="px-4 py-3 border-t border-line text-sm">
          <div className="font-medium mb-1">dim_supplier change (type 2)</div>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono">
              <thead className="text-muted"><tr>{["sk", "iban", "valid_from", "valid_to", "current"].map((h) => <th key={h} className="text-left pr-4 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {[s.closed, s.opened].map((r) => (
                  <tr key={r.supplier_sk} className={r.is_current ? "text-approve" : "text-muted"}>
                    <td className="pr-4">{r.supplier_sk}</td><td className="pr-4 whitespace-nowrap">{formatIban(r.iban ?? "")}</td><td className="pr-4">{r.valid_from}</td><td className="pr-4">{r.valid_to ?? "9999-12-31"}</td><td>{r.is_current ? "yes" : "no"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted mt-1">Row {s.closed.supplier_sk} is closed (valid_to set), not deleted. Row {s.opened.supplier_sk} is the new current version. Earlier payments still join to the account that was on file at the time.</p>
        </div>
      ))}

      <div className="px-4 py-3 border-t border-line">
        <div className="text-sm font-medium mb-2">review_action log <span className="text-xs text-muted font-normal">(append-only; this demo keeps it in your browser)</span></div>
        <ol className="space-y-1.5 text-xs">
          <li className="flex gap-2">
            <span className="font-mono text-faint w-6">v1</span>
            <span><span className="font-medium">model extraction</span> by <span className="font-mono">{doc.record.model}</span>, prompt <span className="font-mono">{doc.record.prompt_version}</span>, routed {ROUTE_LABEL[doc.route as Route].toLowerCase()}</span>
          </li>
          {log.map((a) => (
            <li key={a.seq} className="flex gap-2">
              <span className="font-mono text-faint w-6">v{a.seq}</span>
              <span>
                <span className="font-medium">{a.kind === "correct" ? `corrected ${a.field}` : a.kind === "bank_change" ? "verified bank change" : a.kind === "reject" ? "rejected" : "voided"}</span>
                {a.kind === "correct" && <> <span className="font-mono text-hold line-through">{a.from}</span> → <span className="font-mono text-approve">{a.to}</span></>}
                {" "}by demo reviewer at {a.at.slice(11, 19)} UTC. <span className="text-muted">Reason: {a.reason}</span>
              </span>
            </li>
          ))}
        </ol>
        {log.length > 0 && (
          <button onClick={() => setLog([])} className="mt-2 text-xs text-muted underline">Reset demo</button>
        )}
      </div>
    </div>
  );
}

function Btn({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`rounded-md border px-3 py-1.5 text-sm ${on ? "border-ink bg-ink text-white" : "border-line bg-card hover:border-faint"}`}>
      {children}
    </button>
  );
}

function ReasonInput({ reason, setReason, placeholder }: { reason: string; setReason: (s: string) => void; placeholder?: string }) {
  return (
    <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={placeholder ?? "Reason (required, kept in the audit log)"} className="w-full rounded border border-line bg-card px-2 py-1.5 text-sm" />
  );
}
