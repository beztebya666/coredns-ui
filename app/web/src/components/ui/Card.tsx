import { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, children, ...rest }: { className?: string; children?: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-lg border bg-card text-foreground animate-in",
        "shadow-[0_1px_2px_rgb(0_0_0/0.30),0_18px_40px_-22px_rgb(0_0_0/0.55)]",
        className
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  icon,
  right,
  children,
  className,
  bodyClassName,
  noPad,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  right?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
  noPad?: boolean;
}) {
  return (
    <Card className={className}>
      {(title || right) && (
        <div className={cn("flex items-start justify-between gap-3 px-5 pt-5 pb-4", !noPad && "border-b border-border/60")}>
          <div className="min-w-0">
            {title && (
              <div className="flex items-center gap-2 text-[13.5px] font-semibold tracking-tight">
                {icon && <span className="text-muted-foreground">{icon}</span>}
                {title}
              </div>
            )}
            {subtitle && <div className="mt-1 text-xs text-muted-foreground">{subtitle}</div>}
          </div>
          {right && <div className="flex-none">{right}</div>}
        </div>
      )}
      <div className={cn(noPad ? "" : "p-5 pt-4", bodyClassName)}>{children}</div>
    </Card>
  );
}
