export function LoadingSkeleton({ gallery = false, label = "Loading page" }: { gallery?: boolean; label?: string }) {
  return <div role="status" className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8">
    <span className="sr-only">{label}</span>
    <div aria-hidden="true" className="space-y-5 motion-safe:animate-pulse">
      <div className="h-3 w-24 bg-frame"/><div className="h-9 w-2/3 max-w-sm bg-mat"/>
      {gallery ? <div className="grid grid-cols-2 gap-5 md:grid-cols-3">
        {[1, 2, 3].map(n => <div key={n} className="space-y-3"><div className="aspect-[4/3] bg-mat"/><div className="h-4 w-2/3 bg-frame"/></div>)}
      </div> : <div className="max-w-2xl space-y-4 border border-border bg-surface p-6">
        <div className="h-5 w-3/4 bg-mat"/><div className="h-5 bg-mat"/><div className="h-5 w-1/2 bg-mat"/>
      </div>}
    </div>
  </div>;
}
