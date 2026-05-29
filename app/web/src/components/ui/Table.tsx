import { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function TableWrap({ children, className, onMouseEnter, onMouseLeave }: {
  children: ReactNode; className?: string;
  onMouseEnter?: () => void; onMouseLeave?: () => void;
}) {
  return <div className={cn("overflow-auto rounded-lg border", className)} onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>{children}</div>;
}

export function Table({ children }: { children: ReactNode }) {
  return <table className="w-full border-collapse text-[13px]">{children}</table>;
}

export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <th className={cn("sticky top-0 z-[1] border-b bg-card px-3.5 py-2.5 text-left text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground", className)}>
      {children}
    </th>
  );
}

export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={cn("border-b border-border px-3.5 py-2.5 align-middle", className)}>{children}</td>;
}

export function Tr({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <tr onClick={onClick} className={cn("transition-colors hover:bg-muted/40 last:[&>td]:border-b-0", onClick && "cursor-pointer", className)}>
      {children}
    </tr>
  );
}
