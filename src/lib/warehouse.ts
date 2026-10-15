import warehouseJson from "../../data/warehouse.json";

type Cell = string | number | boolean | null;

export type WarehouseModel = {
  name: string;
  file: string;
  layer: "staging" | "mart";
  materialization: "view" | "table";
  grain: string;
  description: string;
  sql: string;
  columns: { name: string; type: string }[];
  row_count: number;
  sample_columns: string[];
  sample_rows: Cell[][];
};

export type Warehouse = {
  engine: string;
  built_at: string;
  sources: { name: string; layer: "raw" | "seed"; row_count: number; columns: string[] }[];
  models: WarehouseModel[];
  tests: { name: string; file: string; description: string; sql: string; failing_rows: number }[];
  queries: { name: string; file: string; title: string; question: string; sql: string; columns: string[]; rows: Cell[][] }[];
};

export const warehouse = warehouseJson as unknown as Warehouse;
export const model = (name: string) => warehouse.models.find((m) => m.name === name)!;
export const testsPassed = warehouse.tests.filter((t) => t.failing_rows === 0).length;
