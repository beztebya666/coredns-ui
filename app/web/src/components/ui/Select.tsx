import * as RS from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

export interface Option {
  label: string;
  value: string;
}

export function Select({
  value,
  onChange,
  options,
  placeholder,
  className,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Option[];
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <RS.Root value={value} onValueChange={onChange}>
      <RS.Trigger
        aria-label={ariaLabel}
        className={cn(
          "inline-flex h-9 items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 text-[13px] font-medium outline-none transition hover:bg-muted/70 focus:border-primary focus:ring-2 focus:ring-ring/40 data-[placeholder]:text-muted-foreground",
          className
        )}
      >
        <RS.Value placeholder={placeholder} />
        <RS.Icon><ChevronDown size={15} className="text-muted-foreground" /></RS.Icon>
      </RS.Trigger>
      <RS.Portal>
        <RS.Content
          position="popper"
          sideOffset={6}
          className="z-50 max-h-[320px] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border bg-popover shadow-[0_24px_50px_-20px_rgb(0_0_0/0.7)] animate-in"
        >
          <RS.Viewport className="p-1.5">
            {options.map((o) => (
              <RS.Item
                key={o.value}
                value={o.value}
                className="relative flex cursor-pointer select-none items-center rounded-md py-1.5 pl-3 pr-8 text-[13px] outline-none data-[highlighted]:bg-muted data-[state=checked]:text-primary"
              >
                <RS.ItemText>{o.label}</RS.ItemText>
                <RS.ItemIndicator className="absolute right-2.5 inline-flex items-center">
                  <Check size={15} />
                </RS.ItemIndicator>
              </RS.Item>
            ))}
          </RS.Viewport>
        </RS.Content>
      </RS.Portal>
    </RS.Root>
  );
}
