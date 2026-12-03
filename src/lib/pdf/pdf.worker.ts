/// <reference lib="webworker" />
import { expose, transfer } from "comlink";
import * as ops from "./ops";

type Progress = (done: number) => void;

const out = (bytes: Uint8Array) => transfer(bytes, [bytes.buffer]);
const outMany = (list: Uint8Array[]) => transfer(list, list.map((bytes) => bytes.buffer));

/** pdf-lib runs here so big documents never block the page. */
const api = {
  getPageCount: (bytes: Uint8Array) => ops.getPageCount(bytes),
  needsPassword: (bytes: Uint8Array) => ops.needsPassword(bytes),
  merge: async (files: Uint8Array[], onProgress?: Progress) => out(await ops.mergePdfs(files, onProgress)),
  split: async (bytes: Uint8Array, groups: number[][], onProgress?: Progress) => outMany(await ops.splitPdf(bytes, groups, onProgress)),
  organize: async (bytes: Uint8Array, edits: ops.PageEdit[]) => out(await ops.organizePdf(bytes, edits)),
  protect: async (bytes: Uint8Array, password: string) => out(await ops.protectPdf(bytes, password)),
  unlock: async (bytes: Uint8Array, password: string) => out(await ops.unlockPdf(bytes, password)),
  watermark: async (bytes: Uint8Array, mark: ops.PdfWatermark) => out(await ops.watermarkPdf(bytes, mark)),
  imagesToPdf: async (images: ops.PdfImage[], options: ops.ImagesToPdfOptions, onProgress?: Progress) =>
    out(await ops.imagesToPdf(images, options, onProgress)),
};

export type PdfWorkerApi = typeof api;
expose(api);
