import { describe, expect, it } from "vitest";
import { contactPayload, contrastRatio, urlPayload, wifiPayload } from "./payload";

describe("QR payloads", () => {
  it("builds WiFi payloads with escaping", () => {
    expect(wifiPayload({ ssid: 'Casa;"1"', password: "a:b\\c", security: "WPA", hidden: false })).toBe(
      'WIFI:T:WPA;S:Casa\\;\\"1\\";P:a\\:b\\\\c;;',
    );
    expect(wifiPayload({ ssid: "Bar", password: "x", security: "nopass", hidden: true })).toBe("WIFI:T:nopass;S:Bar;H:true;;");
  });

  it("builds vCards", () => {
    const card = contactPayload({ name: "Ana María Pérez", phone: "+54 11 5555", email: "ana@example.com", organization: "Pliego, S.A.", url: "" });
    expect(card.split("\r\n")).toEqual([
      "BEGIN:VCARD",
      "VERSION:3.0",
      "N:María Pérez;Ana;;;",
      "FN:Ana María Pérez",
      "ORG:Pliego\\, S.A.",
      "TEL;TYPE=CELL:+54 11 5555",
      "EMAIL:ana@example.com",
      "END:VCARD",
    ]);
  });

  it("adds https to bare domains", () => {
    expect(urlPayload("pliego.app")).toBe("https://pliego.app");
    expect(urlPayload("mailto:a@b.c")).toBe("mailto:a@b.c");
    expect(urlPayload("  ")).toBe("");
  });

  it("measures contrast", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21);
    expect(contrastRatio("#ffffff", "#ffff00")).toBeLessThan(3);
  });
});
