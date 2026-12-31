import { PageBackground } from "@/components/shared/page-background"

/** Shown at once while a page reads its data. */
export function PageLoading() {
  return (
    <main className="relative min-h-screen bg-[#090B14] text-white" aria-busy="true">
      <PageBackground />
      <p role="status" className="sr-only">
        Loading...
      </p>
      <div
        aria-hidden="true"
        className="relative z-10 mx-auto max-w-[1400px] animate-pulse px-6 py-10 motion-reduce:animate-none sm:px-10"
      >
        <div className="h-9 w-48 rounded-full bg-white/10" />
        <div className="mt-10 h-56 rounded-[28px] bg-white/[0.06]" />
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <div className="h-44 rounded-[28px] bg-white/[0.06]" />
          <div className="h-44 rounded-[28px] bg-white/[0.06]" />
        </div>
      </div>
    </main>
  )
}
