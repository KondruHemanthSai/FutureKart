import { ReactNode, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

interface FormSectionProps {
  title: string;
  description?: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
}

export function FormSection({
  title,
  description,
  collapsible = false,
  defaultOpen = true,
  children,
}: FormSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="space-y-3 rounded-lg border bg-muted/20 p-3.5">
      {collapsible ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center justify-between text-left"
        >
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-foreground">{title}</h4>
            {description && <p className="text-[11px] text-muted-foreground">{description}</p>}
          </div>
          {open ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
        </button>
      ) : (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-foreground">{title}</h4>
          {description && <p className="text-[11px] text-muted-foreground">{description}</p>}
        </div>
      )}
      {(!collapsible || open) && <div className="space-y-3 pt-1">{children}</div>}
    </div>
  );
}
