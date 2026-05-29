import * as RT from "@radix-ui/react-tooltip";
import { ReactNode } from "react";

export function TooltipProvider({ children }: { children: ReactNode }) {
  return <RT.Provider delayDuration={200}>{children}</RT.Provider>;
}

export function Tooltip({ content, children }: { content: ReactNode; children: ReactNode }) {
  if (!content) return <>{children}</>;
  return (
    <RT.Root>
      <RT.Trigger asChild>{children}</RT.Trigger>
      <RT.Portal>
        <RT.Content
          sideOffset={6}
          className="z-50 max-w-xs rounded-md border bg-popover px-2.5 py-1.5 text-xs text-foreground shadow-lg animate-in"
        >
          {content}
          <RT.Arrow className="fill-[hsl(var(--popover))]" />
        </RT.Content>
      </RT.Portal>
    </RT.Root>
  );
}
