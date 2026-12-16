export default function Loading() {
  return (
    <main className="route-loading" aria-live="polite" aria-label="Loading page">
      <span className="route-loading-spinner" aria-hidden="true" />
      <p>Loading page…</p>
    </main>
  );
}
