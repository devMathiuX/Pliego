/** A cell value that every data format can represent. */
export type Cell = string | number | boolean | null;

/** Tabular data: the common model every format is converted through. */
export interface Table {
  columns: string[];
  rows: Cell[][];
}

type Json = Cell | Json[] | { [key: string]: Json };

/**
 * Turns text into a number or boolean only when nothing is lost:
 * "42" → 42, "true" → true, but "007", "1e3" and "12.50" stay text.
 */
export function inferValue(text: string): Cell {
  if (text === "") return null;
  if (text === "true") return true;
  if (text === "false") return false;
  if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(text)) {
    const value = Number(text);
    if (Number.isFinite(value) && String(value) === text) return value;
  }
  return text;
}

function isPlainObject(value: unknown): value is Record<string, Json> {
  return typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof Date);
}

function toCell(value: unknown): Cell {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Date) return value.toISOString();
  return JSON.stringify(value);
}

/**
 * Flattens nested objects into dotted keys: { a: { b: 1 } } → { "a.b": 1 }.
 * Arrays of plain values are joined into one cell as JSON; arrays of objects use indexes ("items.0.name").
 */
export function flatten(value: unknown, prefix = "", out: Record<string, Cell> = {}): Record<string, Cell> {
  if (isPlainObject(value)) {
    const keys = Object.keys(value);
    if (keys.length === 0 && prefix) out[prefix] = null;
    for (const key of keys) flatten(value[key], prefix ? `${prefix}.${key}` : key, out);
  } else if (Array.isArray(value) && value.some((item) => isPlainObject(item) || Array.isArray(item))) {
    value.forEach((item, index) => flatten(item, prefix ? `${prefix}.${index}` : String(index), out));
  } else {
    out[prefix || "value"] = toCell(value);
  }
  return out;
}

/** Reverses `flatten`: dotted keys become nested objects again (numeric parts become arrays). */
export function unflatten(record: Record<string, Cell>): Record<string, Json> {
  const root: Record<string, Json> = {};
  for (const [path, value] of Object.entries(record)) {
    const parts = path.split(".");
    let node: Record<string, Json> | Json[] = root;
    parts.forEach((part, index) => {
      const last = index === parts.length - 1;
      const container = node as Record<string, Json>;
      if (last) {
        container[part] = value;
        return;
      }
      const nextIsIndex = /^\d+$/.test(parts[index + 1] ?? "");
      const existing = container[part];
      if (typeof existing !== "object" || existing === null) {
        container[part] = nextIsIndex ? [] : {};
      }
      node = container[part] as Record<string, Json> | Json[];
    });
  }
  return root;
}

/** Builds a table from a list of records (objects or plain values), keeping the first-seen column order. */
export function recordsToTable(records: unknown[]): Table {
  const columns: string[] = [];
  const seen = new Set<string>();
  const flat = records.map((record) => flatten(isPlainObject(record) || Array.isArray(record) ? record : { value: record }));
  for (const record of flat) {
    for (const key of Object.keys(record)) {
      if (!seen.has(key)) {
        seen.add(key);
        columns.push(key);
      }
    }
  }
  return { columns, rows: flat.map((record) => columns.map((column) => record[column] ?? null)) };
}

/** Table rows as records; dotted column names become nested objects when `nest` is true. */
export function tableToRecords(table: Table, nest = true): Record<string, Json>[] {
  return table.rows.map((row) => {
    const record: Record<string, Cell> = {};
    table.columns.forEach((column, index) => {
      record[column] = row[index] ?? null;
    });
    return nest ? unflatten(record) : record;
  });
}

/** Header row + data rows as arrays (for CSV and XLSX). */
export function tableFromArrays(arrays: unknown[][], hasHeader = true): Table {
  const width = Math.max(0, ...arrays.map((row) => row.length));
  const header = hasHeader ? (arrays[0] ?? []) : [];
  const columns = Array.from({ length: width }, (_, index) => {
    const name = header[index];
    return name === null || name === undefined || name === "" ? `column${index + 1}` : String(name);
  });
  const body = hasHeader ? arrays.slice(1) : arrays;
  return {
    columns: dedupeColumns(columns),
    rows: body
      .filter((row) => row.some((cell) => cell !== null && cell !== undefined && cell !== ""))
      .map((row) => columns.map((_, index) => toCell(row[index]))),
  };
}

function dedupeColumns(columns: string[]): string[] {
  const counts = new Map<string, number>();
  return columns.map((column) => {
    const count = counts.get(column) ?? 0;
    counts.set(column, count + 1);
    return count === 0 ? column : `${column}_${count + 1}`;
  });
}
