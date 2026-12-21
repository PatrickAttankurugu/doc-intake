"use client";

import { useEffect, useRef, useState } from "react";
import { DocumentView } from "@/components/document-view";
import { RouteBadge } from "@/components/ui";
import type { RawRows } from "@/lib/raw-layer";
import type { ProcessedDocument } from "@/lib/types";

export type Sample = { id: string; file: string; title: string; note: string };

type Landed = { document_id: string; source_sha256: string; mime_type: string; source_bytes: number };
type Extracted = { model: string; latency_ms: number; parse_error: string | null; replayed?: boolean; recorded_at?: string | null };
type Run = {
  name: string;
  preview: string | null;
  pdf: boolean;
  started: number;
  landed?: Landed & { at: number };
  extracted?: Extracted & { at: number };
  routed?: { result: ProcessedDocument; rows: RawRows; at: number };
  error?: string;
};

const TABLES = ["raw_document", "raw_extraction", "raw_check_result", "raw_routing_decision"] as const;

export function TryClient({ samples }: { samples: Sample[] }) {
  const [run, setRun] = useState<Run | null>(null);
  const [now, setNow] = useState(0);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = !!run && !run.routed && !run.error;

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [busy]);

  async function start(file: File, name: string, sampleId?: string) {
    if (busy) return;
    if (run?.preview?.startsWith("blob:")) URL.revokeObjectURL(run.preview);
    const preview = file.type.startsWith("image/") || file.type === "application/pdf" ? URL.createObjectURL(file) : null;
    const started = Date.now();
    setNow(started);
    setRun({ name, preview, pdf: file.type === "application/pdf", started });
    const update = (patch: Partial<Run>) => setRun((r) => (r && r.started === started ? { ...r, ...patch } : r));

    try {
      const body = new FormData();
      body.append("file", file);
      if (sampleId) body.append("sample", sampleId);
      const res = await fetch("/api/extract", { method: "POST", body });
      if (!res.ok || !res.body) {
        const json = await res.json().catch(() => null);
        update({ error: json?.error ?? "Something went wrong." });
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const e = JSON.parse(line);
          const at = Date.now();
          if (e.stage === "landed") update({ landed: { ...e, at } });
          else if (e.stage === "extracted") update({ extracted: { ...e, at } });
          else if (e.stage === "routed") update({ routed: { result: e.result, rows: e.rows, at } });
          else if (e.stage === "error") update({ error: e.error });
        }
      }
    } catch {
      update({ error: "Network error. Please try again." });
    }
  }

  async function runSample(s: Sample) {
    const blob = await (await fetch(s.file)).blob();
    start(new File([blob], `${s.id}.jpg`, { type: "image/jpeg" }), `${s.id}: ${s.title}`, s.id);
  }

  return (
    <div className="space-y-8">
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) start(f, f.name); }}
          onClick={() => !busy && inputRef.current?.click()}
          onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !busy) { e.preventDefault(); inputRef.current?.click(); } }}
          role="button"
          tabIndex={busy ? -1 : 0}
          aria-disabled={busy}
          className={`flex flex-col justify-center rounded-lg border border-dashed px-6 py-10 text-center transition-colors ${
            busy ? "opacity-50 cursor-not-allowed border-line" : drag ? "cursor-pointer border-accent bg-accent/5" : "cursor-pointer border-faint/60 bg-card hover:border-ink/40"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="hidden"
            tabIndex={-1}
            aria-label="Upload a document"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) start(f, f.name); e.target.value = ""; }}
          />
          <div className="font-medium">Upload a document</div>
          <div className="text-sm text-muted mt-1">Invoice, receipt or credit note. Photo, scan or PDF, up to 4 MB.</div>
        </div>

        <div>
          <div className="text-sm text-muted mb-2">Or run one of the inbox documents again</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {samples.map((s) => (
              <button
                key={s.id}
                disabled={busy}
                onClick={() => runSample(s)}
                className="group text-left rounded-lg border border-line bg-card overflow-hidden hover:border-ink/40 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.file} alt="" className="h-24 w-full object-cover object-top border-b border-line" />
                <div className="px-2.5 py-2">
                  <div className="text-xs font-medium leading-snug">{s.title}</div>
                  <div className="text-[11px] text-muted leading-snug mt-0.5">{s.note}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {run && <Progress run={run} now={now} />}

      {run?.routed && (
        <section className="space-y-6">
          <DocumentView doc={run.routed.result} imageSrc={run.preview} sourceIsPdf={run.pdf} />
          <RowsWritten rows={run.routed.rows} />
        </section>
      )}
    </div>
  );
}

const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function Progress({ run, now }: { run: Run; now: number }) {
  const r = run.routed?.result;
  const passed = r?.checks.filter((c) => c.status === "pass").length ?? 0;
  const applicable = r?.checks.filter((c) => c.status !== "skip").length ?? 0;
  const steps = [
    {
      label: "Landed",
      done: !!run.landed,
      detail: run.landed ? `sha256 ${run.landed.source_sha256.slice(0, 12)}, ${(run.landed.source_bytes / 1024).toFixed(0)} KB ${run.landed.mime_type}` : "Storing the original",
    },
    {
      label: "Extracted",
      done: !!run.extracted,
      detail: run.extracted
        ? run.extracted.replayed
          ? `${run.extracted.model}, stored${run.extracted.recorded_at ? ` ${day(run.extracted.recorded_at).replace(/ /g, "\u00a0")}` : " output"}`
          : `${run.extracted.model}, ${secs(run.extracted.latency_ms)}${run.extracted.parse_error ? `, output rejected: ${run.extracted.parse_error}` : ""}`
        : run.landed ? `Reading the document, ${secs(now - run.landed.at)}` : "",
    },
    { label: "Checked", done: !!r, detail: r ? `${passed} of ${applicable} rules passed` : "" },
    { label: "Routed", done: !!r, detail: r ? <RouteBadge route={r.route} /> : "" },
  ];
  const active = steps.findIndex((s) => !s.done);
  return (
    <section className="rounded-lg border border-line bg-card" aria-live="polite">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 border-b border-line">
        <div className="text-sm font-medium truncate">{run.name}</div>
        <div className="text-xs text-muted num">{run.routed ? `Done in ${secs(run.routed.at - run.started)}` : run.error ? "" : secs(now - run.started)}</div>
      </div>
      <ol className="grid sm:grid-cols-4">
        {steps.map((s, i) => {
          const isActive = !run.error && i === active;
          return (
            <li key={s.label} className={`px-4 py-3 border-line ${i > 0 ? "border-t sm:border-t-0 sm:border-l" : ""}`}>
              <div className="flex items-center gap-2 text-sm">
                <span
                  className={`size-2 rounded-full ${s.done ? "bg-approve" : isActive ? "bg-accent animate-pulse" : run.error && i === active ? "bg-hold" : "bg-line"}`}
                />
                <span className={s.done || isActive ? "font-medium" : "text-muted"}>{s.label}</span>
              </div>
              <div className="text-xs text-muted mt-1 break-words">{s.detail}</div>
            </li>
          );
        })}
      </ol>
      {run.extracted?.replayed && (
        <div className="px-4 py-3 border-t border-line bg-review-bg/60 text-sm">
          <span className="font-medium text-review">Stored model output, not a live call. </span>
          The live model is unavailable on this deployment at the moment, so this is the output{" "}
          {run.extracted.model} returned for this inbox document
          {run.extracted.recorded_at ? ` on ${day(run.extracted.recorded_at)}` : ""}. The rules and the routing below ran just now.
        </div>
      )}
      {run.error && <div role="alert" className="px-4 py-3 border-t border-line text-sm text-hold">{run.error}</div>}
    </section>
  );
}

function RowsWritten({ rows }: { rows: RawRows }) {
  const [table, setTable] = useState<(typeof TABLES)[number]>("raw_document");
  const data = rows[table] as Record<string, unknown>[];
  const columns = Object.keys(data[0] ?? {});
  return (
    <section>
      <h2 className="text-base font-semibold tracking-tight">Rows written to the raw layer</h2>
      <p className="text-sm text-muted mt-0.5 mb-3">
        Exactly what the operational store would append for this document. The warehouse build reads these tables unchanged.
      </p>
      <div className="rounded-lg border border-line bg-card">
        <div className="flex flex-wrap gap-1 border-b border-line px-2 pt-2">
          {TABLES.map((t) => (
            <button
              key={t}
              onClick={() => setTable(t)}
              className={`rounded-t-md px-3 py-1.5 text-xs font-mono ${t === table ? "bg-paper border border-b-0 border-line text-ink" : "text-muted hover:text-ink"}`}
            >
              {t} <span className="text-faint">{(rows[t] as unknown[]).length}</span>
            </button>
          ))}
        </div>
        <div className="overflow-x-auto">
          {data.length === 1 ? (
            <dl className="divide-y divide-line text-xs">
              {columns.map((c) => (
                <div key={c} className="grid grid-cols-[180px_minmax(0,1fr)] gap-4 px-3 py-1.5">
                  <dt className="font-mono text-muted">{c}</dt>
                  <dd className="num break-all"><Cell column={c} value={data[0][c]} /></dd>
                </div>
              ))}
            </dl>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  {columns.map((c) => <th key={c} className="px-3 py-2 font-mono font-medium whitespace-nowrap">{c}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-line num">
                {data.map((row, i) => (
                  <tr key={i}>
                    {columns.map((c) => (
                      <td key={c} className="px-3 py-1.5 align-top">
                        <span className={String(row[c]).length > 48 ? "block min-w-[260px]" : "whitespace-nowrap"}><Cell column={c} value={row[c]} /></span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}

function Cell({ column, value }: { column: string; value: unknown }) {
  if (value === null || value === undefined) return <span className="text-faint">null</span>;
  const s = String(value);
  if (column === "raw_response") {
    return (
      <details>
        <summary className="cursor-pointer text-accent">{s.length.toLocaleString()} characters of model output</summary>
        <pre className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px]">{s}</pre>
      </details>
    );
  }
  return <>{s}</>;
}
