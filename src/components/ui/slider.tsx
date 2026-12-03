"use client";

import * as React from "react";
import { Slider as SliderPrimitive } from "radix-ui";
import { cn } from "@/lib/cn";

// Based on shadcn/ui's Slider, with a 44px touch area around the thumb.
function Slider({ className, ...props }: React.ComponentProps<typeof SliderPrimitive.Root>) {
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      className={cn(
        "relative flex h-11 w-full touch-none items-center select-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-muted">
        <SliderPrimitive.Range className="absolute h-full bg-primary" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        aria-label={props["aria-label"]}
        aria-labelledby={props["aria-labelledby"]}
        className="block size-5 rounded-full border-2 border-primary bg-surface shadow-sm transition-[box-shadow] focus-visible:ring-4 focus-visible:ring-ring/30 focus-visible:outline-none"
      />
    </SliderPrimitive.Root>
  );
}

export { Slider };
