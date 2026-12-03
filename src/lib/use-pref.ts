"use client";

import { useCallback, useEffect, useState } from "react";
import { readPref, writePref } from "./storage";

/**
 * State remembered in localStorage between visits (e.g. a tool's last options).
 * Starts from `fallback` so server and client HTML match, then restores after hydration.
 */
export function usePref<T>(
  key: string,
  fallback: T,
  validate: (value: unknown) => value is T,
): [T, (patch: Partial<T> | ((previous: T) => T)) => void] {
  const [value, setValue] = useState<T>(fallback);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is client-only
    setValue(readPref(key, fallback, validate));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restore once per key
  }, [key]);

  const update = useCallback(
    (patch: Partial<T> | ((previous: T) => T)) => {
      setValue((previous) => {
        const next =
          typeof patch === "function"
            ? (patch as (previous: T) => T)(previous)
            : typeof previous === "object" && previous !== null
              ? ({ ...previous, ...patch } as T)
              : (patch as T);
        writePref(key, next);
        return next;
      });
    },
    [key],
  );

  return [value, update];
}

/** Builds a validator from a default object: same keys, same primitive types. */
export function shapeOf<T extends object>(template: T) {
  return (value: unknown): value is T =>
    typeof value === "object" &&
    value !== null &&
    Object.entries(template).every(
      ([key, sample]) => typeof (value as Record<string, unknown>)[key] === typeof sample,
    );
}
