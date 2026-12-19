import * as React from "react"

import { cn } from "@/lib/utils"

interface InputProps extends React.ComponentProps<"input"> {
  label?: string;
  error?: string;
}

function Input({
  className,
  type,
  label,
  error,
  id,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  ...props
}: InputProps) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);
  // Field errors are tied to the input (aria-invalid + aria-describedby); the
  // generated id covers inputs with neither an id nor a label.
  const fallbackId = React.useId();
  const errorId = error ? `${inputId ?? fallbackId}-error` : undefined;
  const describedBy = [ariaDescribedBy, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs text-muted-foreground mb-1.5"
        >
          {label}
        </label>
      )}
      <input
        type={type}
        id={inputId}
        data-slot="input"
        className={cn(
          "h-9 w-full min-w-0 rounded-md border border-input-border bg-transparent px-3 py-1 text-base shadow-xs inset-shadow-xs transition-[color,box-shadow] outline-none caret-primary selection:bg-primary/20 selection:text-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30 contrast-more:border-foreground",
          "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
          "aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
          error && "border-destructive",
          className
        )}
        aria-invalid={error ? true : ariaInvalid}
        aria-describedby={describedBy}
        {...props}
      />
      {error && (
        <p id={errorId} className="text-xs text-destructive mt-1">{error}</p>
      )}
    </div>
  )
}

export { Input }
export type { InputProps }
