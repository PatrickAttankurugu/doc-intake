import { ImageResponse } from "next/og";
import { inbox, primaryEval } from "@/lib/data";
import { SITE } from "@/lib/site";

export const alt = `${SITE.name}: ${SITE.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Built from the same stored runs as the accuracy page, so the card cannot drift from the data.
export default function Image() {
  const e = primaryEval;
  const fields = Object.values(e.perField).reduce((a, v) => a + v.total, 0);
  const flags = inbox.reduce((a, i) => a + i.expected_flags.length, 0);
  const figures = [
    { value: `${(e.fieldAccuracy * 100).toFixed(1)}%`, label: `of ${fields} fields correct` },
    { value: `${Math.round(e.routeAccuracy * inbox.length)} / ${inbox.length}`, label: "routed correctly" },
    { value: `${Math.round(e.flagRecall * flags)} / ${flags}`, label: "planted problems caught" },
  ];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#f7f6f2", color: "#16202e", padding: 72 }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 28, color: "#5b6370" }}>{SITE.tagline}</div>
          <div style={{ display: "flex", fontSize: 88, fontWeight: 700, letterSpacing: -2, marginTop: 12 }}>{SITE.name}</div>
          <div style={{ display: "flex", fontSize: 32, color: "#5b6370", marginTop: 20, maxWidth: 940, lineHeight: 1.35 }}>
            A model transcribes each supplier document. Rules a person can recompute by hand decide what happens to it.
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", gap: 56 }}>
            {figures.map((f) => (
              <div key={f.label} style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", fontSize: 64, fontWeight: 700 }}>{f.value}</div>
                <div style={{ display: "flex", fontSize: 24, color: "#5b6370" }}>{f.label}</div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, color: "#8a919c", marginTop: 36, borderTop: "2px solid #e4e2db", paddingTop: 20 }}>
            <div style={{ display: "flex" }}>Measured on {inbox.length} synthetic documents</div>
            <div style={{ display: "flex" }}>{SITE.author}</div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
