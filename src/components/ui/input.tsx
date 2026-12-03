import * as React from "react";
import { cn } from "@/lib/cn";

// Based on shadcn/ui's Input.
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex min-h-11 w-full rounded-lg border border-input bg-surface px-3 py-2 text-base placeholder:text-muted-foreground disabled:opacity-50 md:text-sm",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
