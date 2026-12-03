"use client";

import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from "react";
import { availableTools } from "@/tools/registry";

// One lazy component per tool, created once. Each tool's UI (and its worker/WASM)
// lands in its own chunk, downloaded only when its page is opened.
const LAZY_TOOLS: Record<string, LazyExoticComponent<ComponentType>> = Object.fromEntries(
  availableTools.map((tool) => [tool.id, lazy(tool.load)]),
);

export function ToolRenderer({ toolId }: { toolId: string }) {
  const Tool = LAZY_TOOLS[toolId];
  if (!Tool) return null;
  return (
    <Suspense fallback={<div className="h-72 animate-pulse rounded-xl border bg-surface" />}>
      <Tool />
    </Suspense>
  );
}
