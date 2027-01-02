/**
 * A link to a product's page: a real page load. PHP fills in each product's title there
 * (backend/public-website/page.php), so Next.js has no built page to switch to.
 */
export function ProductLink({ slug, pick, ...rest }: { slug: string; /** the option to start with */ pick?: string } & Omit<React.ComponentProps<"a">, "href">) {
  return <a href={`/product/${slug}${pick ? `?v=${encodeURIComponent(pick)}` : ""}`} {...rest} />;
}
