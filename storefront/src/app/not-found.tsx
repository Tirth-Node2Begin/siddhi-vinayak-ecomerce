import Link from "next/link";

import { Logo } from "@/components/logo";

export default function NotFound() {
  return (
    <main id="main" className="wrap flex min-h-svh flex-col py-8">
      <div className="self-start">
        <Logo />
      </div>
      <div className="my-auto grid justify-items-start gap-5 py-16">
        <h1 className="text-[clamp(2.5rem,1.4rem+5vw,6rem)] leading-[0.98] font-bold tracking-[-0.05em]">This page isn&apos;t here</h1>
        <p className="max-w-md text-lg text-ink-2">The link may be old or mistyped.</p>
        <Link href="/" className="btn btn-red">
          Back to home
        </Link>
      </div>
    </main>
  );
}
