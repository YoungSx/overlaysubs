import * as React from "react"
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { cn } from "@/lib/utils"

/**
 * A label on the left and its control on the right, on one line — the rhythm every settings
 * list in this window follows. Long helpers drop under the label, never under the control.
 */
export function SettingRow({
  label,
  description,
  htmlFor,
  children,
  className,
  align = "center",
}: {
  label: React.ReactNode
  description?: React.ReactNode
  htmlFor?: string
  children: React.ReactNode
  className?: string
  align?: "center" | "start"
}) {
  return (
    <Field
      orientation="horizontal"
      className={cn(
        "gap-6 border-b border-border/60 py-3.5 last:border-b-0",
        align === "start" && "items-start",
        className,
      )}
    >
      {/* The control keeps its natural width; the label column absorbs what is left, so a long
          select cannot squeeze the label into a ragged wrap. */}
      <FieldContent className="min-w-0 flex-[1_1_0]">
        <FieldLabel htmlFor={htmlFor} className="text-[13.5px] leading-snug font-medium">
          {label}
        </FieldLabel>
        {description && (
          <FieldDescription className="mt-0.5 text-[12.5px] leading-snug text-muted-foreground">
            {description}
          </FieldDescription>
        )}
      </FieldContent>
      <div className={cn("flex shrink-0 items-center justify-end gap-2", align === "start" && "pt-0.5")}>{children}</div>
    </Field>
  )
}

/** A settings group card: a hairline box, no shadow, no nested cards. */
export function SettingsCard({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("rounded-xl border border-border/80 bg-card px-4 shadow-[0_1px_2px_rgb(0_0_0/0.03)]", className)}>
      {children}
    </div>
  )
}
