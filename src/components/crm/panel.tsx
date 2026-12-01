import { cn } from "@/lib/utils";

export function Panel({
  title,
  icon: Icon,
  action,
  className,
  bodyClassName,
  children,
}: {
  title?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-lg border bg-card shadow-xs",
        className,
      )}
    >
      {title && (
        <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold">
            {Icon && <Icon className="size-4 text-primary" />}
            {title}
          </h2>
          {action}
        </header>
      )}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

export function EmptyState({
  children,
  icon: Icon,
  title,
  action,
  tone = "default",
  className,
}: {
  children?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  title?: React.ReactNode;
  action?: React.ReactNode;
  tone?: "default" | "destructive";
  className?: string;
}) {
  if (!title) {
    return (
      <div
        className={cn(
          "rounded-md border border-dashed bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground",
          className,
        )}
      >
        {Icon && (
          <span className="mx-auto mb-3 grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
            <Icon className="size-5" />
          </span>
        )}
        {children}
      </div>
    );
  }
  return (
    <div
      className={cn(
        "flex flex-col items-center rounded-lg border border-dashed bg-card px-6 py-16 text-center",
        className,
      )}
    >
      {Icon && (
        <span
          className={cn(
            "mb-4 grid size-12 place-items-center rounded-full",
            tone === "destructive"
              ? "bg-destructive/10 text-destructive"
              : "bg-muted text-muted-foreground",
          )}
        >
          <Icon className="size-6" />
        </span>
      )}
      <h3 className="text-base font-semibold">{title}</h3>
      {children && (
        <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
          {children}
        </p>
      )}
      {action && (
        <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>
      )}
    </div>
  );
}
