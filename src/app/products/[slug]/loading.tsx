export default function ProductLoading() {
  return (
    <main className="min-h-screen bg-atemi-ivory" aria-busy="true">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2">
        <div className="aspect-[4/5] animate-pulse rounded-[1.75rem] bg-atemi-sand motion-reduce:animate-none" role="status" aria-label="Chargement du produit" />
        <div>
          <div className="h-4 w-32 animate-pulse rounded bg-atemi-sand motion-reduce:animate-none" />
          <div className="mt-4 h-10 w-3/4 animate-pulse rounded bg-atemi-sand motion-reduce:animate-none" />
          <div className="mt-3 h-6 w-1/4 animate-pulse rounded bg-atemi-sand motion-reduce:animate-none" />
          <div className="mt-8 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-4 animate-pulse rounded bg-atemi-sand motion-reduce:animate-none" style={{ width: `${92 - i * 9}%` }} />
            ))}
          </div>
          <div className="mt-10 h-12 animate-pulse rounded-atemi-pill bg-atemi-sand motion-reduce:animate-none" />
        </div>
      </div>
    </main>
  );
}
