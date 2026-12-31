import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./button";

// Adapted from Kokonut UI "empty-state" and "stacked-empty-state" (MIT, see THIRD-PARTY.md)
const BLANK = "absolute top-4 h-20 w-32 rounded-field border border-border bg-bg-muted";
const LINE = "h-2 rounded-badge bg-bg-selected";

/** Three blank cards. The front one is dashed when the first item can be added here. */
function Cards({ icon: Icon, dashed }: { icon: LucideIcon; dashed?: boolean }) {
  return (
    <span aria-hidden className="relative mb-2 block h-26 w-52">
      <span className={cn(BLANK, "left-1 -rotate-6")} />
      <span className={cn(BLANK, "right-1 rotate-6")} />
      <span
        className={cn(
          "absolute top-0 left-8 flex h-24 w-36 flex-col justify-between rounded-field border bg-bg p-3",
          dashed ? "border-dashed border-border-input" : "border-border",
        )}
      >
        <Icon className="size-6" />
        <span className="flex flex-col gap-1.5">
          <span className={cn(LINE, "w-20")} />
          <span className={cn(LINE, "w-12")} />
        </span>
      </span>
    </span>
  );
}

function Message({ children }: { children: ReactNode }) {
  return <div className="flex flex-col items-center px-4 py-8 text-center text-balance">{children}</div>;
}

type EmptyStateProps = {
  /** Left out when filters match nothing. */
  icon?: LucideIcon;
  /** "No vendors yet." */
  title: string;
  /** "Add the companies you buy stock from." */
  description?: string;
  /** One button or link: "Add vendor", "Clear filters". */
  action?: ReactNode;
};

/** Nothing yet and the first one is made here, or filters that match nothing. */
export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <Message>
      {icon && <Cards icon={icon} dashed />}
      <p className="font-semibold">{title}</p>
      {description && <p className="text-text-secondary">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </Message>
  );
}

/** Nothing yet and it arrives from elsewhere: "No orders yet. They appear here as soon as someone buys." */
export function StackedEmptyState({ icon, title, description }: Required<Omit<EmptyStateProps, "action">>) {
  return (
    <Message>
      <Cards icon={icon} />
      <p className="font-semibold">{title}</p>
      <p className="text-text-secondary">{description}</p>
    </Message>
  );
}

type LoadErrorProps = {
  /** "Couldn't load the orders." */
  title: string;
  /** The number the server sent with the error. */
  reference?: string;
  onRetry: () => void;
  retrying?: boolean;
};

/** It failed. Goes where the list or chart would be; the rest of the page keeps working. */
export function LoadError({ title, reference, onRetry, retrying }: LoadErrorProps) {
  return (
    <Message>
      <div role="alert">
        <p className="font-semibold">{title}</p>
        {reference && (
          <p className="text-xs text-text-secondary">
            Reference <span className="font-mono">{reference}</span>
          </p>
        )}
      </div>
      <Button className="mt-4" loading={retrying} onClick={onRetry}>
        Try again
      </Button>
    </Message>
  );
}
