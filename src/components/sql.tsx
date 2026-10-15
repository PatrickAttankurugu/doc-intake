// Minimal SQL highlighting for display. Server-renderable, no dependencies.
const KEYWORDS = new Set(
  ("select from where join left inner cross lateral on and or not as case when then else end group by order having " +
    "with window over partition union all distinct exists in is null between asc desc limit filter cast try_cast " +
    "coalesce sum count round abs row_number string_agg unnest range generate_series interval date timestamp " +
    "decimal integer boolean varchar bigint json replace upper year month quarter dayofweek date_diff json_array_length")
    .split(" "),
);

export function Sql({ code }: { code: string }) {
  const parts = code.split(/('(?:[^']|'')*'|--[^\n]*|\b[A-Za-z_][A-Za-z0-9_]*\b|\d+(?:\.\d+)?)/g);
  return (
    <pre className="overflow-x-auto rounded-md border border-line bg-[#fbfaf7] p-3 text-[12px] leading-relaxed font-mono">
      <code>
        {parts.map((p, i) => {
          if (!p) return null;
          if (p.startsWith("--")) return <span key={i} className="text-faint italic">{p}</span>;
          if (p.startsWith("'")) return <span key={i} className="text-approve">{p}</span>;
          if (/^\d/.test(p)) return <span key={i} className="text-review">{p}</span>;
          if (KEYWORDS.has(p.toLowerCase())) return <span key={i} className="text-accent">{p}</span>;
          return <span key={i}>{p}</span>;
        })}
      </code>
    </pre>
  );
}

type Cell = string | number | boolean | null;

export function ResultTable({
  columns,
  rows,
  caption,
  tone,
}: {
  columns: string[];
  rows: Cell[][];
  caption?: string;
  // Optional per-cell class, used to colour the answer column of a business query.
  tone?: (column: string, value: Cell) => string;
}) {
  const numeric = columns.map((_, c) => rows.length > 0 && rows.every((r) => r[c] === null || typeof r[c] === "number" || /^-?\d+(\.\d+)?$/.test(String(r[c]))));
  return (
    <div className="overflow-x-auto rounded-md border border-line bg-card">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-line text-muted text-left">
            {columns.map((c, i) => (
              <th key={c} className={`px-3 py-2 font-medium font-mono whitespace-nowrap ${numeric[i] ? "text-right" : ""}`}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line num">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j} className={`px-3 py-1.5 align-top ${numeric[j] ? "text-right whitespace-nowrap" : ""} ${v === null ? "text-faint" : ""} ${String(v).length > 60 ? "min-w-[280px]" : "whitespace-nowrap"} ${tone?.(columns[j], v) ?? ""}`}>
                  {v === null ? "null" : String(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {caption && <div className="px-3 py-1.5 text-[11px] text-faint border-t border-line">{caption}</div>}
    </div>
  );
}
