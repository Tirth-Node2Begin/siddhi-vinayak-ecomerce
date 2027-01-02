/** Keeps the place of the product cards while the catalogue is on its way. */
export function CardsToCome({ className = "" }: { className?: string }) {
  return (
    <div role="status" className={`grid grid-cols-2 gap-3 md:grid-cols-3 min-[960px]:gap-4 ${className}`}>
      <span className="sr-only">Loading products</span>
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} aria-hidden className="rounded-[24px] border border-line bg-card p-2">
          <div className="aspect-square rounded-[16px] bg-raised motion-safe:animate-pulse" />
          <div className="mx-1.5 mt-4 h-4 w-3/4 rounded bg-raised" />
          <div className="mx-1.5 mt-2.5 mb-28 h-3.5 w-1/2 rounded bg-raised" />
        </div>
      ))}
    </div>
  );
}
