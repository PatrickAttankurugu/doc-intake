import { evaluations, inbox } from "./data";

/**
 * The README evaluation table, computed from the extraction records stored in data/runs.json.
 * Nothing here calls a model. Cost is not stored per run, so the table reports tokens; cost is
 * tokens multiplied by the provider's price on the day.
 */
export function evalTableMarkdown(): string {
  const planted = inbox.reduce((a, i) => a + i.expected_flags.length, 0);
  const header = [
    "| Model | Fields correct | Routed correctly | Planted problems caught | Median latency | Avg tokens in / out |",
    "|---|---:|---:|---:|---:|---:|",
  ];
  const rows = evaluations.map((e) => {
    const fields = `${(e.fieldAccuracy * 100).toFixed(1)}% (${e.misses.length} wrong)`;
    const routed = `${Math.round(e.routeAccuracy * inbox.length)} / ${inbox.length}`;
    const caught = `${Math.round(e.flagRecall * planted)} / ${planted}`;
    const latency = `${(e.medianLatencyMs / 1000).toFixed(1)} s`;
    return `| ${e.model} | ${fields} | ${routed} | ${caught} | ${latency} | ${e.avgInputTokens} / ${e.avgOutputTokens} |`;
  });
  return [...header, ...rows].join("\n");
}
