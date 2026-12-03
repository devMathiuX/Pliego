"use client";

import { useId, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/cn";
import { FORMAT_INFO, type FormatChoice, type OutputFormat } from "@/lib/image/formats";
import { POSITIONS, type Position } from "@/lib/image/geometry";

/** Labeled field wrapper. */
export function Field({
  label,
  hint,
  value,
  children,
  id,
}: {
  label: string;
  hint?: ReactNode;
  value?: ReactNode;
  children: ReactNode;
  id: string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <p id={id} className="text-sm font-medium">
          {label}
        </p>
        {value !== undefined && <span className="font-mono text-sm text-muted-foreground">{value}</span>}
      </div>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Segmented control for a small set of choices. */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  hint?: ReactNode;
}) {
  const id = useId();
  return (
    <Field label={label} id={id} hint={hint}>
      <ToggleGroup
        type="single"
        aria-labelledby={id}
        value={value}
        onValueChange={(next) => next && onChange(next as T)}
      >
        {options.map((option) => (
          <ToggleGroupItem key={option.value} value={option.value}>
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Field>
  );
}

export function FormatChoiceField({
  value,
  onChange,
  formats,
  includeOriginal = true,
}: {
  value: FormatChoice;
  onChange: (value: FormatChoice) => void;
  formats: readonly OutputFormat[];
  includeOriginal?: boolean;
}) {
  const t = useTranslations("imageTool");
  return (
    <Choice<FormatChoice>
      label={t("format")}
      value={value}
      onChange={onChange}
      options={[
        ...(includeOriginal ? [{ value: "original" as const, label: t("formatOriginal") }] : []),
        ...formats.map((format) => ({ value: format, label: FORMAT_INFO[format].label })),
      ]}
    />
  );
}

export function RangeField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  display,
  hint,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  display?: string;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <Field label={label} id={id} value={display ?? String(value)} hint={hint}>
      <Slider
        aria-labelledby={id}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={[value]}
        onValueChange={([next]) => next !== undefined && onChange(next)}
      />
    </Field>
  );
}

export function QualityField({ value, onChange, lossless }: { value: number; onChange: (v: number) => void; lossless: boolean }) {
  const t = useTranslations("imageTool");
  return (
    <RangeField
      label={t("quality")}
      value={value}
      min={1}
      max={100}
      onChange={onChange}
      disabled={lossless}
      display={lossless ? "—" : String(value)}
      hint={lossless ? t("lossless") : t("qualityHint")}
    />
  );
}

/** 3×3 grid to pick where a mark goes. */
export function PositionField({ value, onChange }: { value: Position; onChange: (value: Position) => void }) {
  const t = useTranslations("imageTool");
  const id = useId();
  return (
    <Field label={t("position")} id={id}>
      <div role="radiogroup" aria-labelledby={id} className="grid w-fit grid-cols-3 gap-1 rounded-lg border bg-muted p-1">
        {POSITIONS.map((position) => (
          <button
            key={position}
            type="button"
            role="radio"
            aria-checked={value === position}
            aria-label={t(`positions.${position}`)}
            onClick={() => onChange(position)}
            className={cn(
              "flex size-11 items-center justify-center rounded-md",
              value === position ? "bg-surface shadow-sm" : "hover:bg-surface/60",
            )}
          >
            <span
              aria-hidden="true"
              className={cn("size-2.5 rounded-full", value === position ? "bg-primary" : "bg-muted-foreground/40")}
            />
          </button>
        ))}
      </div>
    </Field>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min = 1,
  max = 20000,
  suffix,
  placeholder,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  min?: number;
  max?: number;
  suffix?: string;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="block space-y-2">
      <span className="text-sm font-medium">{label}</span>
      <span className="flex items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={value ?? ""}
          placeholder={placeholder}
          onChange={(event) => {
            const parsed = Number.parseInt(event.target.value, 10);
            onChange(Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : null);
          }}
          className="min-h-11 w-28 rounded-lg border border-input bg-surface px-3 font-mono text-base md:text-sm"
        />
        {suffix && <span className="text-sm text-muted-foreground">{suffix}</span>}
      </span>
    </label>
  );
}
