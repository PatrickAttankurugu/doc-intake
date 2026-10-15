"use client";

import { useEffect, useRef, useState } from "react";
import { DocumentView } from "@/components/document-view";
import { Card } from "@/components/ui";
import type { ProcessedDocument } from "@/lib/types";

type Sample = { id: string; file: string; label: string };

export function TryClient({ samples }: { samples: Sample[] }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessedDocument | null>(null);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!busy) return;
    const started = Date.now();
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 500);
    return () => clearInterval(t);
  }, [busy]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function choose(f: File) {
    setError(null);
    setResult(null);
    setFile(f);
    setPreview(f.type.startsWith("image/") ? URL.createObjectURL(f) : null);
  }

  async function loadSample(s: Sample) {
    const blob = await (await fetch(s.file)).blob();
    choose(new File([blob], `${s.id}.jpg`, { type: "image/jpeg" }));
  }

  async function run() {
    if (!file) return;
    setBusy(true);
    setElapsed(0);
    setError(null);
    setResult(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/extract", { method: "POST", body });
      const json = await res.json().catch(() => ({ error: "Unexpected response from the server." }));
      if (!res.ok) setError(json.error ?? "Something went wrong.");
      else setResult(json.result);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="p-4 space-y-4">
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) choose(f); }}
          onClick={() => inputRef.current?.click()}
          className={`cursor-pointer rounded-md border-2 border-dashed px-4 py-8 text-center transition-colors ${drag ? "border-accent bg-accent/5" : "border-line hover:border-faint"}`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) choose(f); }}
          />
          <div className="text-sm font-medium">{file ? file.name : "Drop a document here, or click to choose"}</div>
          <div className="text-xs text-muted mt-1">
            {file ? `${(file.size / 1024).toFixed(0)} KB · ${file.type}` : "JPEG, PNG, WebP or PDF, up to 4 MB"}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Or re-run a sample live:</span>
          <select
            className="rounded border border-line bg-card px-2 py-1 text-sm max-w-full"
            defaultValue=""
            onChange={(e) => { const s = samples.find((x) => x.id === e.target.value); if (s) loadSample(s); }}
          >
            <option value="" disabled>choose a document</option>
            {samples.map((s) => <option key={s.id} value={s.id}>{s.id}: {s.label}</option>)}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={run}
            disabled={!file || busy}
            className="rounded-md bg-ink text-white px-4 py-2 text-sm font-medium disabled:opacity-40"
          >
            {busy ? `Extracting… ${elapsed}s` : "Run the pipeline"}
          </button>
          {error && <span className="text-sm text-hold">{error}</span>}
        </div>
      </Card>

      {result && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">Result</h2>
          {result.id && samples.some((s) => file?.name.startsWith(s.id)) && (
            <p className="text-sm text-muted">
              This sample is already in the demo inbox, so a document from a known supplier with the same number is held as a duplicate. That is the duplicate control working.
            </p>
          )}
          <DocumentView doc={result} imageSrc={preview} />
        </div>
      )}
    </div>
  );
}
