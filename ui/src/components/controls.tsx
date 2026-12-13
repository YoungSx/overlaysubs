import { Copy } from "lucide-react"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"

export interface Option<T extends string | number> {
  value: T
  label: string
  hint?: string
}

/** A select that reads as text until hovered, so a settings list is not a wall of boxes. */
export function InlineSelect<T extends string>({
  value,
  onChange,
  onOpenChange,
  options,
  placeholder,
  ariaLabel,
  className,
  disabled,
}: {
  value: T | null
  onChange: (v: T) => void
  onOpenChange?: (open: boolean) => void
  options: Option<T>[]
  placeholder?: string
  ariaLabel: string
  className?: string
  disabled?: boolean
}) {
  return (
    <Select
      value={value ?? ""}
      onValueChange={(v) => onChange(v as T)}
      onOpenChange={onOpenChange}
      disabled={disabled}
    >
      <SelectTrigger
        size="sm"
        aria-label={ariaLabel}
        className={cn(
          "h-8 min-w-[9rem] max-w-[17rem] justify-between gap-2 rounded-md border-border/70 bg-card px-2.5 text-[13px] shadow-none hover:bg-accent/60",
          // A value that does not fit ends in "…" rather than being cut off mid-word.
          "*:data-[slot=select-value]:block *:data-[slot=select-value]:truncate",
          className,
        )}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper" align="end" className="min-w-[var(--radix-select-trigger-width)]">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="text-[13px]">
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** A segmented choice for two to four short options; the selected one is filled. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  className,
}: {
  value: T
  onChange: (v: T) => void
  options: Option<T>[]
  ariaLabel: string
  className?: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn("inline-flex items-center gap-0.5 rounded-lg bg-muted p-[3px]", className)}
    >
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "h-6.5 rounded-md px-2.5 text-[12.5px] font-medium whitespace-nowrap transition-all outline-none",
              "focus-visible:ring-[3px] focus-visible:ring-ring/50",
              on
                ? "bg-card text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.08)]"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** A slider with the value on the right, the way the overlay's numbers are tuned. */
export function SliderField({
  value,
  onChange,
  min,
  max,
  step,
  format,
  ariaLabel,
  className,
}: {
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  step: number
  format: (v: number) => string
  ariaLabel: string
  className?: string
}) {
  return (
    <div className={cn("flex w-[15rem] items-center gap-3", className)}>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        aria-label={ariaLabel}
        aria-valuetext={format(value)}
        onValueChange={([v]) => onChange(v)}
        className="flex-1"
      />
      <output className="w-11 shrink-0 text-right font-mono text-[12px] tabular-nums text-muted-foreground">
        {format(value)}
      </output>
    </div>
  )
}

/** A colour swatch that opens the OS picker; the hex value sits beside it for copying. */
export function ColorField({
  value,
  onChange,
  ariaLabel,
}: {
  value: string
  onChange: (v: string) => void
  ariaLabel: string
}) {
  return (
    <div className="flex items-center gap-2.5">
      <label
        className="relative size-7 cursor-pointer overflow-hidden rounded-md border border-border/80 shadow-[inset_0_0_0_1px_rgb(0_0_0/0.06)] transition-transform hover:scale-105 focus-within:ring-[3px] focus-within:ring-ring/50"
        style={{ backgroundColor: value }}
      >
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={ariaLabel}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
      <span className="font-mono text-[12px] tracking-tight text-muted-foreground uppercase">{value}</span>
    </div>
  )
}

/** A switch with its own label, for rows whose label lives with the control. */
export function Toggle({
  checked,
  onChange,
  ariaLabel,
  disabled,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  ariaLabel: string
  disabled?: boolean
}) {
  return <Switch checked={checked} onCheckedChange={onChange} aria-label={ariaLabel} disabled={disabled} />
}

/** A compact native-feeling multi-line text area for the glossary and similar free text. */
export function TextArea({
  value,
  onChange,
  onBlur,
  placeholder,
  ariaLabel,
  rows = 4,
  className,
}: {
  value: string
  onChange: (v: string) => void
  onBlur?: () => void
  placeholder?: string
  ariaLabel: string
  rows?: number
  className?: string
}) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      placeholder={placeholder}
      aria-label={ariaLabel}
      rows={rows}
      spellCheck={false}
      className={cn(
        "w-full resize-y rounded-md border border-border/80 bg-card px-2.5 py-2 font-mono text-[12.5px] leading-relaxed shadow-none outline-none transition-[border-color,box-shadow] placeholder:font-sans placeholder:text-muted-foreground/70",
        "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40",
        className,
      )}
    />
  )
}

/** A read-only value with a copy button, for URLs and paths. */
export function CopyValue({ value, copyLabel, onCopy }: { value: string; copyLabel: string; onCopy: () => void }) {
  return (
    <div className="flex max-w-full items-center gap-1.5">
      <code className="truncate rounded-md bg-muted px-2 py-1 font-mono text-[12px] text-muted-foreground">{value}</code>
      <button
        type="button"
        onClick={onCopy}
        className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <Copy className="size-3" />
        {copyLabel}
      </button>
    </div>
  )
}

