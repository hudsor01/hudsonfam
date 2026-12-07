"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";

import { cn } from "@/lib/utils";

const Toaster = ({ toastOptions, ...props }: ToasterProps) => {
  return (
    <Sonner
      // Light-only site (globals.css). Colors map to the popover surface tokens,
      // as in stock shadcn; success/error vars apply only with `richColors`.
      theme="light"
      className="toaster group"
      // sonner's own CSS is unlayered and hard-codes a black-alpha shadow and
      // focus ring on every toast, beating any @layer utilities rule, so the
      // warm shadow needs `!`. The ring composes into the same box-shadow via
      // --tw-ring-shadow (the toast itself sets `outline: none`).
      toastOptions={{
        ...toastOptions,
        classNames: {
          ...toastOptions?.classNames,
          toast: cn(
            "shadow-elevated! focus-visible:ring-2 focus-visible:ring-ring",
            toastOptions?.classNames?.toast,
          ),
        },
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--success-bg": "var(--popover)",
          "--success-text": "var(--success)",
          "--success-border": "var(--border)",
          "--error-bg": "var(--popover)",
          "--error-text": "var(--destructive)",
          "--error-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
