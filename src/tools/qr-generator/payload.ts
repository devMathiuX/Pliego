/** Builders for the text encoded in a QR code (pure, unit-tested). */

export type QrKind = "url" | "text" | "wifi" | "contact";

export interface WifiData {
  ssid: string;
  password: string;
  security: "WPA" | "WEP" | "nopass";
  hidden: boolean;
}

export interface ContactData {
  name: string;
  phone: string;
  email: string;
  organization: string;
  url: string;
}

/** Escapes \ ; , : " as the WIFI: format requires. */
const escapeWifi = (value: string) => value.replace(/([\\;,:"])/g, "\\$1");

/** WIFI:T:WPA;S:my network;P:secret;H:false;; (understood by iOS and Android cameras). */
export function wifiPayload({ ssid, password, security, hidden }: WifiData): string {
  const parts = [`T:${security}`, `S:${escapeWifi(ssid)}`];
  if (security !== "nopass") parts.push(`P:${escapeWifi(password)}`);
  if (hidden) parts.push("H:true");
  return `WIFI:${parts.join(";")};;`;
}

/** vCard text escaping: backslash, comma, semicolon and newlines. */
const escapeVcard = (value: string) =>
  value.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n");

/** vCard 3.0, the version every phone reads. */
export function contactPayload(data: ContactData): string {
  const lines = ["BEGIN:VCARD", "VERSION:3.0"];
  const name = data.name.trim();
  if (name) {
    const [first, ...rest] = name.split(/\s+/);
    lines.push(`N:${escapeVcard(rest.join(" "))};${escapeVcard(first ?? "")};;;`, `FN:${escapeVcard(name)}`);
  }
  if (data.organization.trim()) lines.push(`ORG:${escapeVcard(data.organization.trim())}`);
  if (data.phone.trim()) lines.push(`TEL;TYPE=CELL:${data.phone.trim()}`);
  if (data.email.trim()) lines.push(`EMAIL:${data.email.trim()}`);
  if (data.url.trim()) lines.push(`URL:${data.url.trim()}`);
  lines.push("END:VCARD");
  return lines.join("\r\n");
}

/** Adds https:// to bare domains, so "pliego.app" becomes a link phones open directly. */
export function urlPayload(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/** WCAG relative luminance contrast between two hex colors. QR readers need roughly ≥ 3:1. */
export function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const value = Number.parseInt(hex.replace("#", ""), 16);
    const channel = (c: number) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel((value >> 16) & 255) + 0.7152 * channel((value >> 8) & 255) + 0.0722 * channel(value & 255);
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}
