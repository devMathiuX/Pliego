import { describe, expect, it } from "vitest";
import { encodeIco } from "./ico";

describe("encodeIco", () => {
  it("writes a valid ICO directory pointing at each PNG", () => {
    const a = new Uint8Array([1, 2, 3]);
    const b = new Uint8Array([4, 5]);
    const ico = encodeIco([
      { size: 16, png: a },
      { size: 256, png: b },
    ]);
    const view = new DataView(ico.buffer);
    expect(view.getUint16(2, true)).toBe(1); // icon
    expect(view.getUint16(4, true)).toBe(2); // two images
    expect(ico[6]).toBe(16);
    expect(ico[6 + 16]).toBe(0); // 256 is stored as 0
    const firstOffset = view.getUint32(6 + 12, true);
    const secondOffset = view.getUint32(6 + 16 + 12, true);
    expect(firstOffset).toBe(6 + 32);
    expect([...ico.subarray(firstOffset, firstOffset + 3)]).toEqual([1, 2, 3]);
    expect([...ico.subarray(secondOffset)]).toEqual([4, 5]);
  });
});
