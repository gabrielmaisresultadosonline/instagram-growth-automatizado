import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { formatBRL, type Plan } from "@/lib/plans";
import { cn } from "@/lib/utils";

export function PlanCard({
  plan,
  selected = false,
  children,
}: {
  plan: Plan;
  selected?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative flex h-full flex-col rounded-3xl border bg-card p-6 text-left transition sm:p-8",
        plan.highlight && "border-primary/60",
        selected && "border-primary ring-3 ring-primary/40",
      )}
    >
      {plan.highlight && (
        <span className="bg-brand absolute -top-3 left-6 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide">
          Mais alcance
        </span>
      )}
      <p className="text-sm font-medium text-muted-foreground">{plan.name}</p>
      <p className="font-display mt-2 text-5xl font-extrabold">{formatBRL(plan.priceCents)}</p>
      <p className="mt-4 flex items-start gap-2 text-base font-semibold uppercase leading-snug">
        <Check className="mt-0.5 size-5 shrink-0 text-success" />
        {plan.reach}
      </p>
      {children && <div className="mt-auto pt-6">{children}</div>}
    </div>
  );
}
