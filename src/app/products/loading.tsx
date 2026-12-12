export default function ProductsLoading() {
  return (
    <main className="min-h-screen bg-atemi-ivory" aria-busy="true">
      <div className="mx-auto max-w-7xl px-3 py-8 sm:px-6 sm:py-12">
        <div className="mb-4 h-4 w-40 animate-pulse rounded bg-atemi-sand motion-reduce:animate-none" />
        <div className="mb-6 h-12 animate-pulse rounded-atemi-md bg-atemi-sand motion-reduce:animate-none" />
        <div className="mb-7 hidden h-10 gap-2 lg:flex">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-10 w-24 animate-pulse rounded-atemi-pill bg-atemi-sand motion-reduce:animate-none" />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4" role="status" aria-label="Chargement du catalogue">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i}>
              <div className="mb-3 aspect-[4/5] animate-pulse rounded-[1.25rem] bg-atemi-sand motion-reduce:animate-none" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-atemi-sand motion-reduce:animate-none" />
              <div className="mt-2 h-4 w-2/3 animate-pulse rounded bg-atemi-sand motion-reduce:animate-none" />
              <div className="mt-2 h-4 w-1/4 animate-pulse rounded bg-atemi-sand motion-reduce:animate-none" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
