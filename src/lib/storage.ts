/**
 * Tiny wrapper over localStorage for remembering tool options.
 * localStorage can throw (private mode, blocked storage, quota), so every access is guarded
 * and the app always works without it.
 */
const PREFIX = "pliego:";

export function readPref<T>(key: string, fallback: T, validate: (value: unknown) => value is T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw === null) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return validate(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function writePref(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage unavailable: options simply won't be remembered.
  }
}
