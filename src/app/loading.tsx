export default function Loading() {
  return (
    <main className="route-loading" aria-live="polite" aria-label="Loading">
      <div className="route-loading-mark" aria-hidden="true">
        <img src="/church-logo.png" alt="" className="size-[68px] rounded-full" />
      </div>
      <p className="max-w-xs text-center text-sm leading-6">የደብረ ምጥማቅ ቅዱስ ፊልጶስ ካትድራል ክብረ ሃይማኖት ሰንበት ትምህርት ቤት</p>
    </main>
  );
}
