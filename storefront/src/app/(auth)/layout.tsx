import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { AuthTabs } from "@/components/auth-form";
import { Logo } from "@/components/logo";
import { getUser } from "@/lib/auth";

/** Log in and Register share this frame, so switching between them only changes the form. The tabs sit at a fixed height: the two forms differ in length and centring them would make the tabs jump. */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  // Outside the catch below: who is logged in is only known when somebody visits.
  await connection();
  // Without an answer the form still shows, and says so when it is sent.
  if (await getUser().catch(() => null)) redirect("/account");
  return (
    <main id="main" className="grid min-h-svh content-start gap-3 p-2 min-[960px]:grid-cols-[1.1fr_1fr] min-[960px]:p-3">
      <div className="on-red relative flex min-h-[190px] flex-col justify-between overflow-clip rounded-band bg-red-900 p-6 min-[960px]:sticky min-[960px]:top-3 min-[960px]:h-[calc(100svh-24px)] min-[960px]:p-10">
        <Image src="/images/street-dusk.jpg" alt="" fill priority sizes="(min-width: 960px) 52vw, 100vw" className="auth-photo object-cover object-[50%_62%]" />
        <span className="absolute inset-0 bg-[linear-gradient(to_top,rgb(59_9_9/0.9),rgb(59_9_9/0.1)_55%,rgb(59_9_9/0.65))]" />
        <div className="relative self-start">
          <Logo />
        </div>
        <p className="relative max-w-[11ch] text-[clamp(1.75rem,1rem+4vw,4.75rem)] leading-none font-bold tracking-[-0.045em] max-[959px]:max-w-none">Powering industries efficiently</p>
      </div>

      <div className="flex flex-col px-3 pb-8 min-[960px]:pt-1 min-[960px]:pl-2">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 self-start rounded-full px-4 text-[15px] text-ink-2 transition-colors hover:bg-raised hover:text-ink">
          <ArrowLeft size={18} strokeWidth={1.75} />
          Back to site
        </Link>
        <div className="mx-auto w-full max-w-[500px] pt-4 min-[960px]:pt-[clamp(16px,9svh,110px)]">
          <AuthTabs />
          {children}
        </div>
      </div>
    </main>
  );
}
