import { exportRows } from "@/lib/api-contracts";
import { processed } from "@/lib/data";
import { toCsv } from "@/lib/export/csv";
import { toXlsx } from "@/lib/export/xlsx";

const MAX_BYTES = 256 * 1024;

// Approved rows from the demo batch as CSV or XLSX. Decisions come from the reviewer in the request;
// the server re-checks each one against the approval policy and drops any that break it.
export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > MAX_BYTES) return Response.json({ error: "Body is larger than 256 KB." }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "Expected a JSON body." }, { status: 400 });
  }
  const out = exportRows(body, processed);
  if (!out.ok) return Response.json({ error: out.error }, { status: 422 });
  const stamp = new Date().toISOString().slice(0, 10);
  const headers = { "cache-control": "no-store", "x-decisions-dropped": String(out.dropped) };
  if (out.format === "csv") {
    return new Response(toCsv(out.rows), {
      headers: { ...headers, "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="approved-${stamp}.csv"` },
    });
  }
  const bytes = toXlsx(out.rows);
  return new Response(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, {
    headers: {
      ...headers,
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="approved-${stamp}.xlsx"`,
    },
  });
}
