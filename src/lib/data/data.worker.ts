/// <reference lib="webworker" />
import { expose, transfer } from "comlink";
import { PliegoError } from "@/lib/errors";
import { detectDataFormat, parseData, serializeData, type DataFormat } from "./formats";
import type { Table } from "./table";

export const PREVIEW_ROWS = 100;

export interface DataPreview {
  format: DataFormat;
  columns: string[];
  rows: Table["rows"];
  rowCount: number;
}

// The last parsed table stays here, so converting to several formats does not re-parse or copy it.
let current: Table | null = null;

const api = {
  async load(bytes: Uint8Array, name: string, format?: DataFormat): Promise<DataPreview> {
    const detected = format ?? detectDataFormat(name, bytes.subarray(0, 4096));
    if (!detected) throw new PliegoError("unsupportedType");
    current = await parseData(bytes, detected);
    return {
      format: detected,
      columns: current.columns,
      rows: current.rows.slice(0, PREVIEW_ROWS),
      rowCount: current.rows.length,
    };
  },

  hasTable(): boolean {
    return current !== null;
  },

  async convert(format: DataFormat): Promise<Uint8Array> {
    if (!current) throw new PliegoError("unknown");
    const bytes = await serializeData(current, format);
    return transfer(bytes, [bytes.buffer]);
  },
};

export type DataWorkerApi = typeof api;
expose(api);
