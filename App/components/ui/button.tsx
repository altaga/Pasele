import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/** Un solo botón para toda la app: 48 px de alto, ancho completo salvo que se pida lo contrario. */
export const buttonVariants = cva(
  "inline-flex min-h-13 items-center justify-center gap-2 rounded-full px-5 text-base font-bold transition-opacity disabled:pointer-events-none disabled:opacity-40",
  {
    variants: {
      variant: {
        primary: "bg-brand text-on-brand active:opacity-85",
        secondary: "border border-control-line bg-surface text-text active:bg-sunken",
        danger: "border border-control-line bg-surface text-danger active:bg-danger-soft",
        quiet: "text-muted active:text-text",
      },
      width: { full: "w-full", auto: "" },
    },
    defaultVariants: { variant: "primary", width: "full" },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, width, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ variant, width }), className)} {...props} />;
}
