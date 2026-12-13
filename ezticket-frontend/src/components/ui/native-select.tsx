import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface NativeSelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  wrapperClassName?: string;
}

/**
 * Styled native <select> ensuring >=16px font on mobile (<sm) to avoid iOS auto-zoom
 * while keeping consistent rounded styling and native Playwright selectOption support.
 */
export function NativeSelect({
  className,
  wrapperClassName,
  children,
  ...props
}: NativeSelectProps) {
  return (
    <div className={cn("relative inline-flex items-center", wrapperClassName)}>
      <select
        className={cn(
          "h-10 sm:h-9 w-full appearance-none rounded-xl border border-border bg-card pl-3.5 pr-9 text-base sm:text-xs font-medium text-foreground transition-colors",
          "focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]",
          "disabled:cursor-not-allowed disabled:opacity-60",
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
      />
    </div>
  );
}
