import { type HTMLAttributes, forwardRef } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface SectionHeaderProps extends HTMLAttributes<HTMLDivElement> {
  /** Small uppercase label (used in sidebars and section dividers) */
  label?: string;
  /** Large serif heading (used as page title) */
  title?: string;
  /** Subtitle text below the title */
  subtitle?: string;
  action?: {
    text: string;
    href: string;
  };
}

const SectionHeader = forwardRef<HTMLDivElement, SectionHeaderProps>(
  ({ label, title, subtitle, action, className, ...props }, ref) => {
    // Page-level header with title + subtitle
    if (title) {
      return (
        <div
          ref={ref}
          className={cn("mb-4", className)}
          {...props}
        >
          <div className="flex items-center justify-between">
            <h1 className="text-3xl font-serif text-foreground text-balance">{title}</h1>
            {action && (
              <Link
                href={action.href}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                {action.text}
              </Link>
            )}
          </div>
          {subtitle && (
            <p className="text-muted-foreground text-sm mt-1">{subtitle}</p>
          )}
        </div>
      );
    }

    // Inline section label (original behavior)
    return (
      <div
        ref={ref}
        className={cn("flex items-center justify-between mb-4", className)}
        {...props}
      >
        <h3 className="text-xs font-sans font-semibold tracking-[3px] text-primary uppercase">
          {label}
        </h3>
        {action && (
          <Link
            href={action.href}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            {action.text}
          </Link>
        )}
      </div>
    );
  }
);

SectionHeader.displayName = "SectionHeader";

export { SectionHeader, type SectionHeaderProps };
