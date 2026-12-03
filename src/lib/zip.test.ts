import { unzipSync, strFromU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { createZip } from "./zip";

describe("createZip", () => {
  it("stores every file, renaming duplicates", async () => {
    const zip = await createZip([
      { name: "a.txt", blob: new Blob(["one"]) },
      { name: "a.txt", blob: new Blob(["two"]) },
    ]);
    expect(zip.type).toBe("application/zip");
    const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(Object.keys(files).sort()).toEqual(["a (1).txt", "a.txt"]);
    expect(strFromU8(files["a (1).txt"]!)).toBe("two");
  });
});
