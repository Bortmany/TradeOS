export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    // Title and buttons share a row only while both fit; otherwise the
    // buttons drop to their own row (and wrap there) instead of being squeezed
    // past the right edge and pushing the page sideways.
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-border pb-5">
      <div className="min-w-0 flex-[1_1_16rem]">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children && (
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{children}</div>
      )}
    </div>
  );
}
