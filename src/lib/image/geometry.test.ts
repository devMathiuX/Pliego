import { describe, expect, it } from "vitest";
import { centeredCrop, computeResize, placeAt, toPixelRect } from "./geometry";

const photo = { width: 4000, height: 3000 };

describe("computeResize", () => {
  it("scales by percent", () => {
    expect(computeResize(photo, { mode: "percent", percent: 50 })).toEqual({ width: 2000, height: 1500 });
  });
  it("derives the missing side when keeping the aspect ratio", () => {
    expect(computeResize(photo, { mode: "pixels", width: 1000, keepAspect: true })).toEqual({ width: 1000, height: 750 });
    expect(computeResize(photo, { mode: "pixels", height: 300, keepAspect: true })).toEqual({ width: 400, height: 300 });
  });
  it("fits inside a box when both sides are given", () => {
    expect(computeResize(photo, { mode: "pixels", width: 1000, height: 1000, keepAspect: true })).toEqual({
      width: 1000,
      height: 750,
    });
  });
  it("stretches when the aspect ratio is not kept", () => {
    expect(computeResize(photo, { mode: "pixels", width: 100, height: 100, keepAspect: false })).toEqual({
      width: 100,
      height: 100,
    });
  });
  it("never returns a zero size", () => {
    expect(computeResize({ width: 10, height: 1000 }, { mode: "percent", percent: 1 }).width).toBe(1);
  });
});

describe("centeredCrop", () => {
  it("crops the sides of a wide image to a square", () => {
    const rect = centeredCrop(photo, 1);
    expect(rect.height).toBe(1);
    expect(rect.width).toBeCloseTo(0.75);
    expect(rect.x).toBeCloseTo(0.125);
    expect(toPixelRect(photo, rect)).toEqual({ x: 500, y: 0, width: 3000, height: 3000 });
  });
  it("crops top and bottom for a wider ratio", () => {
    const rect = centeredCrop(photo, 16 / 9);
    expect(rect.width).toBe(1);
    expect(toPixelRect(photo, rect).height).toBe(2250);
  });
});

describe("placeAt", () => {
  it("places items in the 3×3 grid with a margin", () => {
    const canvas = { width: 1000, height: 500 };
    const item = { width: 100, height: 50 };
    expect(placeAt(canvas, item, "top-left", 10)).toEqual({ x: 60, y: 35 });
    expect(placeAt(canvas, item, "center", 10)).toEqual({ x: 500, y: 250 });
    expect(placeAt(canvas, item, "bottom-right", 10)).toEqual({ x: 940, y: 465 });
  });
});
