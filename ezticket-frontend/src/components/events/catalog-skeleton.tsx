export function CatalogSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {[1, 2, 3].map(i => (
        <div key={i} className="h-96 rounded-2xl bg-card border border-border motion-safe:animate-pulse p-4 space-y-4">
          <div className="h-48 rounded-xl bg-muted" />
          <div className="h-4 w-3/4 rounded bg-muted" />
          <div className="h-3 w-1/2 rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}
