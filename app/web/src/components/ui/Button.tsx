import { ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/cn";

type Variant = "default" | "primary" | "danger" | "ghost" | "outline";
type Size = "sm" | "md" | "icon";

const variants: Record<Variant, string> = {
  default: "bg-muted/60 border border-border hover:bg-muted text-foreground",
  primary: "bg-primary text-primary-foreground border border-transparent hover:brightness-110 shadow-[0_6px_16px_-8px_hsl(var(--primary)/0.8)]",
  danger: "bg-destructive/10 text-destructive border border-destructive/30 hover:bg-destructive/20",
  ghost: "bg-transparent hover:bg-muted/60 text-foreground border border-transparent",
  outline: "bg-transparent border border-border hover:bg-muted/50 text-foreground",
};
const sizes: Record<Size, string> = {
  sm: "h-8 px-2.5 text-xs gap-1.5",
  md: "h-9 px-3.5 text-[13px] gap-2",
  icon: "h-9 w-9 justify-center",
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }>(
  ({ className, variant = "default", size = "md", ...rest }, ref) => (
    <button
      ref={ref}
      className={cn(
        "inline-flex items-center rounded-md font-semibold transition-[background,border-color,transform,box-shadow] active:translate-y-px disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
        variants[variant],
        sizes[size],
        className
      )}
      {...rest}
    />
  )
);
Button.displayName = "Button";
