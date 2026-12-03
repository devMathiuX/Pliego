/** Kinds of files Pliego processes; each has its own size limit. */
export type FileKind = "image" | "pdf" | "video" | "audio" | "data" | "archive" | "office";

export interface DeviceProfile {
  /** Touch-first, small-screen device. */
  isMobile: boolean;
  /** `navigator.deviceMemory` in GB, when the browser exposes it (Chromium only). */
  deviceMemory?: number;
}

const MB = 1_000_000;

/**
 * Maximum size per file, in bytes.
 *
 * Browsers keep the whole file (and usually a decoded copy) in memory, so phones and
 * low-memory devices get lower limits for the heavy formats.
 */
export function getSizeLimit(kind: FileKind, device: DeviceProfile): number {
  const constrained =
    device.isMobile || (device.deviceMemory !== undefined && device.deviceMemory <= 4);
  switch (kind) {
    case "image":
      return 50 * MB;
    case "pdf":
      return 100 * MB;
    case "video":
      return constrained ? 150 * MB : 500 * MB;
    case "audio":
      return constrained ? 100 * MB : 200 * MB;
    case "data":
      return 50 * MB;
    case "archive":
      return constrained ? 200 * MB : 500 * MB;
    case "office":
      // Sent to the conversion server; see lib/office/formats.ts.
      return 20 * MB;
  }
}

/** Reads the current device profile. Safe to call during SSR (returns a desktop profile). */
export function detectDevice(): DeviceProfile {
  if (typeof window === "undefined") return { isMobile: false };
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    userAgentData?: { mobile?: boolean };
  };
  const isMobile =
    nav.userAgentData?.mobile ??
    (window.matchMedia?.("(pointer: coarse)").matches === true &&
      window.matchMedia?.("(max-width: 1024px)").matches === true);
  return { isMobile, deviceMemory: nav.deviceMemory };
}
