// Print the README evaluation table from the stored runs (no model calls).
// Usage: npx tsx scripts/eval-table.ts            print the table
//        npx tsx scripts/eval-table.ts --check    fail if README.md does not contain exactly this table
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { evalTableMarkdown } from "../src/lib/eval-table";

const table = evalTableMarkdown();
if (process.argv.includes("--check")) {
  const readme = readFileSync(join(__dirname, "..", "README.md"), "utf8").replace(/\r\n/g, "\n");
  const m = readme.match(/<!-- eval-table:start -->\n([\s\S]*?)\n<!-- eval-table:end -->/);
  if (!m || m[1].trim() !== table) {
    console.error("README.md eval table is out of date. Run `npm run eval:table` and paste the output between the markers.");
    process.exit(1);
  }
  console.log("README eval table matches data/runs.json");
} else {
  console.log(table);
}
