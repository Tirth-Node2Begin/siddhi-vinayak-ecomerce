import { SiteFrame } from "@/components/site-frame";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Every page needs it, so it is asked for before the JavaScript is there. */}
      <link rel="preload" as="fetch" href="/api/v1/store/catalogue" crossOrigin="anonymous" />
      <SiteFrame>{children}</SiteFrame>
    </>
  );
}
