import Papa from "papaparse";
import { XMLBuilder, XMLParser } from "fast-xml-parser";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { PliegoError } from "@/lib/errors";
import { inferValue, recordsToTable, tableFromArrays, tableToRecords, type Table } from "./table";

export const DATA_FORMATS = ["csv", "tsv", "json", "xml", "yaml", "xlsx"] as const;
export type DataFormat = (typeof DATA_FORMATS)[number];

export const DATA_FORMAT_INFO: Record<DataFormat, { label: string; extension: string; mime: string }> = {
  csv: { label: "CSV", extension: "csv", mime: "text/csv" },
  tsv: { label: "TSV", extension: "tsv", mime: "text/tab-separated-values" },
  json: { label: "JSON", extension: "json", mime: "application/json" },
  xml: { label: "XML", extension: "xml", mime: "application/xml" },
  yaml: { label: "YAML", extension: "yaml", mime: "application/yaml" },
  xlsx: {
    label: "Excel",
    extension: "xlsx",
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  },
};

export { DATA_ACCEPT } from "./accept";

const EXTENSIONS: Record<string, DataFormat> = {
  csv: "csv",
  tsv: "tsv",
  tab: "tsv",
  json: "json",
  xml: "xml",
  yaml: "yaml",
  yml: "yaml",
  xlsx: "xlsx",
};

/** Detects the format from the first bytes, falling back to the file extension. */
export function detectDataFormat(name: string, head: Uint8Array): DataFormat | null {
  if (head[0] === 0x50 && head[1] === 0x4b) return "xlsx"; // ZIP container
  const text = new TextDecoder().decode(head.subarray(0, 512)).replace(/^﻿/, "").trimStart();
  const byExtension = EXTENSIONS[name.split(".").pop()?.toLowerCase() ?? ""];
  if (byExtension && byExtension !== "xlsx") return byExtension;
  if (text.startsWith("<")) return "xml";
  if (text.startsWith("{") || text.startsWith("[")) return "json";
  if (/^---\s/.test(text) || /^- /.test(text)) return "yaml";
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  if (firstLine.includes("\t")) return "tsv";
  if (firstLine.length > 0) return "csv";
  return null;
}

/** Finds the list of records in a parsed document: the top array, or the largest array inside it. */
export function findRecords(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  let best: unknown[] | null = null;
  const visit = (node: unknown, depth: number) => {
    if (depth > 6 || typeof node !== "object" || node === null) return;
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) {
        if (!best || child.length > best.length) best = child;
      } else visit(child, depth + 1);
    }
  };
  visit(value, 0);
  if (best) return best;
  if (value && typeof value === "object") {
    // <rows><row>…</row></rows> with a single row: unwrap one level.
    const entries = Object.values(value);
    if (entries.length === 1 && entries[0] && typeof entries[0] === "object") {
      const inner = Object.values(entries[0]);
      if (inner.length === 1 && inner[0] && typeof inner[0] === "object") return [inner[0]];
      return [entries[0]];
    }
  }
  return [value];
}

function typeLeaves(value: unknown): unknown {
  if (typeof value === "string") return inferValue(value);
  if (Array.isArray(value)) return value.map(typeLeaves);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, typeLeaves(child)]));
  }
  return value;
}

function decodeText(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes).replace(/^﻿/, "");
}

export async function parseData(bytes: Uint8Array, format: DataFormat): Promise<Table> {
  try {
    switch (format) {
      case "csv":
      case "tsv": {
        const result = Papa.parse<string[]>(decodeText(bytes), {
          delimiter: format === "tsv" ? "\t" : "",
          skipEmptyLines: "greedy",
        });
        if (result.data.length === 0) throw new PliegoError("parseFailed");
        return tableFromArrays(result.data.map((row) => row.map(inferValue)));
      }
      case "json":
        return recordsToTable(findRecords(JSON.parse(decodeText(bytes))));
      case "yaml":
        return recordsToTable(findRecords(parseYaml(decodeText(bytes))));
      case "xml": {
        const parser = new XMLParser({
          ignoreAttributes: false,
          attributeNamePrefix: "@",
          parseTagValue: false,
          parseAttributeValue: false,
          ignoreDeclaration: true,
          ignorePiTags: true,
        });
        const document = parser.parse(decodeText(bytes), true);
        return recordsToTable(findRecords(typeLeaves(document)));
      }
      case "xlsx": {
        const { default: readXlsxFile } = await import("read-excel-file/universal");
        const [sheet] = await readXlsxFile(bytes);
        if (!sheet) throw new PliegoError("parseFailed");
        return tableFromArrays(sheet.data as unknown[][]);
      }
    }
  } catch (error) {
    if (error instanceof PliegoError) throw error;
    throw new PliegoError("parseFailed");
  }
}

/** Makes a string usable as an XML element name. */
export function xmlName(name: string): string {
  const cleaned = name.replace(/[^\p{L}\p{N}_.-]/gu, "_");
  return /^[\p{L}_]/u.test(cleaned) && !/^xml/i.test(cleaned) ? cleaned : `_${cleaned}`;
}

function xmlKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(xmlKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [xmlName(key), xmlKeys(child)]));
  }
  return value;
}

export async function serializeData(table: Table, format: DataFormat): Promise<Uint8Array> {
  const encode = (text: string) => new TextEncoder().encode(text);
  switch (format) {
    case "csv":
    case "tsv":
      // The BOM makes Excel open accents correctly.
      return encode(
        "﻿" +
          Papa.unparse(
            { fields: table.columns, data: table.rows.map((row) => row.map((cell) => cell ?? "")) },
            { delimiter: format === "tsv" ? "\t" : ",", newline: "\r\n" },
          ),
      );
    case "json":
      return encode(JSON.stringify(tableToRecords(table), null, 2) + "\n");
    case "yaml":
      return encode(stringifyYaml(tableToRecords(table)));
    case "xml": {
      const records = tableToRecords(table).map(xmlKeys);
      const builder = new XMLBuilder({ format: true, ignoreAttributes: false, attributeNamePrefix: "@", suppressEmptyNode: true });
      return encode(`<?xml version="1.0" encoding="UTF-8"?>\n${builder.build({ rows: { row: records } })}`);
    }
    case "xlsx": {
      const { default: writeXlsxFile } = await import("write-excel-file/universal");
      const header = table.columns.map((column) => ({ value: column, fontWeight: "bold" as const }));
      const rows = table.rows.map((row) => row.map((cell) => (cell === null ? null : { value: cell })));
      const blob = await writeXlsxFile([header, ...rows], { stickyRowsCount: 1 }).toBlob();
      return new Uint8Array(await blob.arrayBuffer());
    }
  }
}
