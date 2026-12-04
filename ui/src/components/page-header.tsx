import * as React from "react"
import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Button } from "@/components/ui/button"

/**
 * The page's own title block. The title is the largest thing in the window and the description
 * is one quiet sentence under it; anything the page wants to say about *state* goes in the
 * badge slot, not in another paragraph.
 */
export function PageHeader({
  title,
  description,
  badge,
  actions,
  className,
}: {
  title: string
  description?: React.ReactNode
  badge?: React.ReactNode
  actions?: React.ReactNode
  className?: string
}) {
  return (
    <header className={cn("mb-9 flex flex-wrap items-end justify-between gap-x-6 gap-y-4", className)}>
      <div className="min-w-0">
        <div className="flex items-center gap-3">
          <h1 className="text-[26px] leading-none font-semibold tracking-[-0.025em] text-balance">{title}</h1>
          {badge}
        </div>
        {description && (
          <p className="mt-2.5 max-w-[58ch] text-[13px] leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}

/** A titled group of settings. The heading sits outside the card so the card holds only controls. */
export function Section({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: string
  description?: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={cn("mb-10", className)}>
      {(title || actions) && (
        <div className="mb-3 flex items-end justify-between gap-4">
          <div>
            {title && (
              <h2 className="text-[10.5px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">{title}</h2>
            )}
            {description && <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

/**
 * Secondary settings that most people never touch: a hairline header that opens in place.
 * The summary line stays visible when closed, so the current value is still readable.
 */
export function Disclosure({
  title,
  summary,
  children,
  className,
  open,
  onOpenChange,
}: {
  title: string
  summary?: React.ReactNode
  children: React.ReactNode
  className?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange} className={className}>
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        <CollapsibleTrigger asChild>
          <Button
            variant="ghost"
            className="group flex h-auto w-full items-center justify-between gap-4 rounded-none px-4 py-3 text-left hover:bg-accent/40"
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="text-[13.5px] font-medium">{title}</span>
              {summary && (
                <span className="min-w-0 truncate font-mono text-[11.5px] tracking-tight text-muted-foreground/80">
                  {summary}
                </span>
              )}
            </span>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="border-t border-border/60 px-4">{children}</div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  )
}
