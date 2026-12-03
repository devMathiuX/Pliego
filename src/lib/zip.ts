import { zip, type AsyncZippable } from "fflate";
import { dedupeFileNames } from "./file-name";

export interface ZipEntry {
  name: string;
  blob: Blob;
}

/**
 * Builds a ZIP archive in the browser.
 *
 * Images, video and audio are already compressed, so entries are stored without
 * compression (level 0): the ZIP is created almost instantly and is no bigger.
 * Duplicate names get a " (1)" suffix instead of overwriting each other.
 */
export async function createZip(entries: ZipEntry[]): Promise<Blob> {
  const names = dedupeFileNames(entries.map((entry) => entry.name));
  const files: AsyncZippable = {};
  await Promise.all(
    entries.map(async (entry, index) => {
      const name = names[index] ?? entry.name;
      files[name] = [new Uint8Array(await entry.blob.arrayBuffer()), { level: 0 }];
    }),
  );

  const data = await new Promise<Uint8Array>((resolve, reject) => {
    zip(files, (error, result) => (error ? reject(error) : resolve(result)));
  });
  return new Blob([data as Uint8Array<ArrayBuffer>], { type: "application/zip" });
}
