/// <reference lib="webworker" />
import { expose, transfer } from "comlink";
import { unzipSync, zipSync, type Zippable } from "fflate";
import { PliegoError } from "@/lib/errors";

export interface ArchiveEntry {
  path: string;
  size: number;
}

/** Formats that are already compressed: storing them is as small and much faster. */
const STORED = /\.(jpe?g|png|gif|webp|avif|heic|mp4|mov|webm|mkv|mp3|m4a|aac|ogg|opus|zip|gz|7z|rar|xz|bz2|docx|xlsx|pptx|pdf)$/i;

let extracted: Record<string, Uint8Array> | null = null;

const api = {
  create(files: { path: string; bytes: Uint8Array }[], level: 0 | 6 | 9): Uint8Array {
    const tree: Zippable = {};
    for (const file of files) {
      tree[file.path] = [file.bytes, { level: level === 0 || STORED.test(file.path) ? 0 : level }];
    }
    const zip = zipSync(tree);
    return transfer(zip, [zip.buffer]);
  },

  open(bytes: Uint8Array): ArchiveEntry[] {
    try {
      extracted = unzipSync(bytes, { filter: (file) => !file.name.endsWith("/") });
    } catch {
      throw new PliegoError("decodeFailed");
    }
    return Object.entries(extracted).map(([path, data]) => ({ path, size: data.length }));
  },

  read(path: string): Uint8Array {
    const data = extracted?.[path];
    if (!data) throw new PliegoError("unknown");
    return data.slice();
  },

  close(): void {
    extracted = null;
  },
};

export type ArchiveWorkerApi = typeof api;
expose(api);
