import { getPublicSettings } from "@/server/services/settings.service";
import { getCategoryTree, isSampleCatalogue } from "@/server/services/catalog.service";
import { getCurrentYear } from "@/server/services/clock";
import { StoreProviders } from "@/components/store/store-providers";
import { SiteHeader } from "@/components/store/header/site-header";
import { SiteFooter } from "@/components/store/footer";
import { MobileBar } from "@/components/store/mobile-bar";

/** Header, footer and floating controls shared by every store page. */
export async function StoreShell({ children }: { children: React.ReactNode }) {
  const [settings, categories, year, sample] = await Promise.all([
    getPublicSettings(),
    getCategoryTree(),
    getCurrentYear(),
    isSampleCatalogue(),
  ]);

  return (
    <StoreProviders>
      <SiteHeader categories={categories} />
      {/* data-store turns on the dark theme (styles/color-theme.css). */}
      <main id="main" data-store tabIndex={-1} className="outline-none">
        {children}
      </main>
      <SiteFooter company={settings.company} categories={categories} year={year} sampleNotice={sample} />
      <MobileBar categories={categories} />
    </StoreProviders>
  );
}
