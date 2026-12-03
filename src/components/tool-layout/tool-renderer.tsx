"use client";

import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from "react";
import type { ToolProps } from "@/tools/types";
import { availableTools } from "@/tools/registry";

// One lazy component per tool, created once. Each tool's UI (and its worker/WASM)
// lands in its own chunk, downloaded only when its page is opened.
const LAZY_TOOLS: Record<string, LazyExoticComponent<ComponentType<ToolProps>>> = Object.fromEntries(
  availableTools.map((tool) => [tool.id, lazy(tool.load)]),
);

export function ToolRenderer({ toolId }: { toolId: string }) {
  const preset = availableTools.find((tool) => tool.id === toolId)?.preset;
  const Tool = LAZY_TOOLS[toolId];
  if (!Tool) return null;
  return (
    <Suspense fallback={<div className="h-72 animate-pulse rounded-xl border bg-surface" />}>
      <Tool preset={preset} />
    </Suspense>
  );
}
