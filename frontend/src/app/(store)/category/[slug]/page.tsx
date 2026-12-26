import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SITE_ORIGIN } from "@/lib/site";
import { getAllCategorySlugs, getCategory, getCategoryTree } from "@/server/services/catalog.service";
import { ListingHeader } from "@/components/store/listing/listing-header";
import { ListingResults, ListingSkeleton } from "@/components/store/listing/listing-results";

/** Cables and panels are compared on specs, so they open in list view on desktop. */
const LIST_FIRST = new Set(["wires-cables", "switchgear-panels"]);

export async function generateStaticParams() {
  return (await getAllCategorySlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/category/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategory(slug);
  if (!category) return { title: "Category not found" };
  return {
    title: category.parent ? `${category.name} · ${category.parent.name}` : category.name,
    description: `${category.name}: ${category.blurb}. GST invoice on every order, fast dispatch from Palsana, Surat.`,
    alternates: { canonical: `/category/${category.slug}` },
  };
}

/**
 * Unknown slugs must answer with a real 404, which only works when notFound()
 * runs before the response starts streaming, so this page waits for its slug
 * (known slugs are prerendered, so they still load fast).
 */
export const instant = false;

export default async function CategoryPage({ params, searchParams }: PageProps<"/category/[slug]">) {
  const { slug } = await params;
  const [category, tree] = await Promise.all([getCategory(slug), getCategoryTree()]);
  if (!category) notFound();

  const topSlug = category.parent?.slug ?? category.slug;
  const top = tree.find((c) => c.slug === topSlug);
  const crumbs = [
    { href: "/", label: "Home" },
    ...(category.parent ? [{ href: `/category/${category.parent.slug}`, label: category.parent.name }] : []),
    { href: `/category/${category.slug}`, label: category.name },
  ];
  const links = top
    ? [
        { href: `/category/${top.slug}`, label: `All ${top.name.toLowerCase()}`, current: !category.parent },
        ...top.children.map((c) => ({ href: `/category/${c.slug}`, label: c.name, current: c.slug === category.slug })),
      ]
    : [];

  return (
    <>
      <ListingHeader
        crumbs={crumbs}
        origin={SITE_ORIGIN}
        eyebrow={category.parent?.name}
        title={category.name}
        blurb={category.blurb}
        links={links}
      />
      <section aria-label={`${category.name} products`} className="page-wrap pb-20">
        <Suspense fallback={<ListingSkeleton />}>
          <ListingResults
            scope={{ kind: "category", slug: category.slug }}
            basePath={`/category/${category.slug}`}
            searchParams={searchParams}
            defaultView={LIST_FIRST.has(topSlug) ? "list" : "grid"}
            categoryTitle={category.parent ? undefined : "Type"}
          />
        </Suspense>
      </section>
    </>
  );
}
