// The home page of the build until the PHP store API exists. `next dev` shows (shop)/page.dev.tsx instead (frontend.md §3).
export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-6">
      <div aria-hidden className="h-[3px] w-16 bg-brand" />
      <h1 className="text-3xl leading-tight font-semibold">Siddhi Vinayak Power Solutions</h1>
      <p className="text-text-secondary">Our online store is being built. Until then, call us on +91 99983 20254.</p>
    </main>
  );
}
