import { describe, expect, it } from "vitest";
import { PliegoError, toErrorCode } from "./errors";

describe("toErrorCode", () => {
  it("keeps Pliego error codes", () => {
    expect(toErrorCode(new PliegoError("tooLarge"))).toBe("tooLarge");
    expect(toErrorCode(new Error("decodeFailed"))).toBe("decodeFailed");
  });
  it("detects memory errors from WASM codecs", () => {
    expect(toErrorCode(new Error("Out of memory"))).toBe("outOfMemory");
  });
  it("never leaks unknown messages", () => {
    expect(toErrorCode(new TypeError("x is undefined"))).toBe("unknown");
    expect(toErrorCode(42)).toBe("unknown");
  });
});
