import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/** Rótulo + controle + dica, no visual do app. */
export function Field({
  label,
  hint,
  children,
  className,
  action,
}: {
  label: string
  hint?: string
  children: ReactNode
  className?: string
  /** Controle opcional à direita do rótulo (ex.: puxar do Internet Archive). */
  action?: ReactNode
}) {
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      <span className="flex min-h-5 items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          {label}
        </span>
        {action}
      </span>
      {children}
      {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  )
}
