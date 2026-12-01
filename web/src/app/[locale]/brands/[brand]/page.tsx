import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { ProductCard } from "@/components/catalog/ProductCard";
import { HomeInquiry } from "@/components/home/HomeInquiry";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { SiteShell } from "@/components/layout/SiteShell";
import { JsonLd } from "@/components/seo/JsonLd";
import { MaterialIcon } from "@/components/ui/MaterialIcon";
import { brandLabel } from "@/lib/brand-names";
import {
  brandCategoryName,
  getBrandSummary,
  type BrandGroup,
} from "@/lib/brand-pages";
import { localePath, pageAlternates } from "@/lib/locales";
import { siteConfig } from "@/lib/site";
import { productName, tr } from "@/lib/translated";
import { buildCategoryHref } from "@/lib/catalog-query";

type PageProps = {
  params: Promise<{ locale: string; brand: string }>;
};

/**
 * Rendered per request. Every number on this page - the counts in the intro, the
 * groups, the category counts - comes from the live catalogue, and a build-time
 * prerender can only see the seed catalogue (the admin overlay is read at
 * runtime). A static page would therefore state the wrong counts with full
 * confidence, which is the one thing this page must not do; it also means a
 * brand that only exists in the overlay has a page the moment its first product
 * is saved. `dynamicParams` is not needed: with no `generateStaticParams` every
 * brand is resolved on demand.
 */
export const dynamic = "force-dynamic";

/** The brand's own copy for one summary: H1, meta and the intro sentences. */
async function brandCopy(locale: string, brand: string) {
  const summary = await getBrandSummary(brand);
  if (!summary) return null;
  const t = await getTranslations({ locale, namespace: "brands" });
  const name = brandLabel(summary.key, locale);
  /**
   * "Radiators & Parts" is the one H1 every brand page uses. It names both
   * concepts the page actually lists - radiators (plus intercoolers) and the
   * other parts - so no brand loses the "radiator" keyword, which is what these
   * pages are found by. The counts below still say which is which; the heading
   * does not depend on the mix, because no brand in the catalogue is
   * radiators-only.
   */
  const coolingOnly = summary.radiators + summary.intercoolers === summary.total;
  const otherCount = summary.total - summary.radiators - summary.intercoolers;

  const items: string[] = [];
  if (summary.radiators > 0) {
    items.push(t("countRadiators", { count: summary.radiators }));
  }
  if (summary.intercoolers > 0) {
    items.push(t("countIntercoolers", { count: summary.intercoolers }));
  }
  // Parts that are neither radiator nor intercooler are named in the intro too,
  // so a mixed brand's list adds up to the number under the H1.
  if (otherCount > 0) items.push(t("countParts", { count: otherCount }));
  if (items.length === 0) items.push(t("countParts", { count: summary.total }));

  const separator = t("listSeparator");
  const intro = t(coolingOnly ? "introLeadCooling" : "introLeadParts", {
    brand: name,
    items: items.join(separator),
  });
  // A model list is only quoted when the catalogue names one: a brand whose rows
  // carry no `fits` data gets the counts sentence alone rather than an invented
  // machine name.
  const machines = summary.machines.map((machine) => tr(locale, machine.en, machine.zh));
  const fits =
    machines.length > 0
      ? t("introFits", { machines: machines.join(separator) })
      : null;

  return {
    summary,
    name,
    coolingOnly,
    title: t("titleRadiatorsParts", { brand: name }),
    h1: t("h1RadiatorsParts", { brand: name }),
    description: t(coolingOnly ? "metaDescriptionCooling" : "metaDescriptionParts", {
      brand: name,
      radiators: summary.radiators,
      intercoolers: summary.intercoolers,
      others: otherCount,
      total: summary.total,
    }),
    intro,
    fits,
    labels: {
      radiators: t("groupRadiators"),
      intercoolers: t("groupIntercoolers"),
      other: t("groupOther"),
      viewAll: t("viewAll"),
      categoryLinksTitle: t("categoryLinksTitle", { brand: name }),
      products: t("indexProducts", { count: summary.total }),
      breadcrumb: t("breadcrumb"),
    },
  };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, brand } = await params;
  const copy = await brandCopy(locale, brand);
  if (!copy) return {};
  // The canonical URL always carries the canonical key, so /brands/SDLG and
  // /brands/sdlg (and a pasted Chinese spelling) fold into one address.
  const path = `/brands/${copy.summary.key}`;
  return {
    title: { absolute: copy.title },
    description: copy.description,
    alternates: pageAlternates(locale, path),
    // The opposite of `?brand=`, which stays out of the index: this page is the
    // one that should answer "SDLG radiator".
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      title: copy.title,
      description: copy.description,
    },
  };
}

function groupHeading(group: BrandGroup, labels: { radiators: string; intercoolers: string; other: string }) {
  if (group.id === "radiators") return labels.radiators;
  if (group.id === "intercoolers") return labels.intercoolers;
  return labels.other;
}

export default async function BrandPage({ params }: PageProps) {
  const { locale, brand } = await params;
  setRequestLocale(locale);
  const copy = await brandCopy(locale, brand);
  if (!copy) notFound();

  const { summary, name, labels, intro, fits } = copy;
  const tNav = await getTranslations("nav");
  const tBrands = await getTranslations({ locale, namespace: "brands" });
  const path = `/brands/${summary.key}`;
  const canonicalUrl = `${siteConfig.url}${localePath(locale, path)}`;
  const homeUrl = `${siteConfig.url}${localePath(locale, "/")}`;
  const brandsUrl = `${siteConfig.url}${localePath(locale, "/brands")}`;
  const shownProducts = summary.groups.flatMap((group) => group.products);

  return (
    <SiteShell>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: tNav("home"), item: homeUrl },
                { "@type": "ListItem", position: 2, name: labels.breadcrumb, item: brandsUrl },
                { "@type": "ListItem", position: 3, name, item: canonicalUrl },
              ],
            },
            {
              "@type": "ItemList",
              name: copy.h1,
              url: canonicalUrl,
              numberOfItems: shownProducts.length,
              itemListElement: shownProducts.map((product, index) => ({
                "@type": "ListItem",
                position: index + 1,
                name: productName(locale, product.name),
                url: `${siteConfig.url}${localePath(locale, `/parts/${product.categorySlug}/${product.slug}`)}`,
              })),
            },
          ],
        }}
      />
      <main className="mx-auto w-full max-w-container-max px-margin-mobile py-6 md:px-margin-desktop md:py-8">
        <div className="mb-6 rounded border border-outline-variant bg-surface-container-lowest p-4 shadow-sm md:mb-8 md:p-6">
          <Breadcrumbs
            items={[
              { href: "/", label: tNav("home") },
              { href: "/brands", label: labels.breadcrumb },
              { label: name },
            ]}
          />
          <h1 className="mb-4 text-headline-lg-mobile text-on-surface md:mb-5 md:text-headline-xl">
            {copy.h1}
          </h1>
          <p className="max-w-3xl text-body-md text-on-surface-variant md:text-body-lg">{intro}</p>
          {fits ? (
            <p className="mt-2 max-w-3xl text-body-md text-on-surface-variant md:text-body-lg">
              {fits}
            </p>
          ) : null}
          <p className="mt-3 text-technical-data text-primary">{labels.products}</p>
        </div>

        {summary.groups.map((group) => {
          const viewAllHref = group.categorySlug
            ? buildCategoryHref(group.categorySlug, { brand: summary.key, filters: [] })
            : null;
          return (
            <section key={group.id} className="mb-10">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-outline-variant pb-2">
                <h2 className="text-headline-md text-on-surface">
                  {groupHeading(group, labels)}
                  <span className="ms-2 text-body-sm text-on-surface-variant">{group.total}</span>
                </h2>
                {viewAllHref ? (
                  <Link
                    href={viewAllHref}
                    className="inline-flex items-center gap-1 text-technical-data text-primary hover:underline"
                  >
                    {group.id === "other" && group.categorySlug
                      ? tBrands("viewAllGroup", {
                          category: brandCategoryName(group.categorySlug, locale),
                        })
                      : labels.viewAll}
                    <MaterialIcon name="arrow_forward" className="text-sm" />
                  </Link>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-2 md:gap-6 xl:grid-cols-3">
                {group.products.map((product) => (
                  <ProductCard
                    key={`${product.categorySlug}-${product.slug}`}
                    product={product}
                  />
                ))}
              </div>
            </section>
          );
        })}

        <section className="mb-10 rounded border border-outline-variant bg-surface-container-low p-4 md:p-6">
          <h2 className="mb-3 text-headline-md text-on-surface">{labels.categoryLinksTitle}</h2>
          <ul className="flex flex-wrap gap-2">
            {summary.categories.map((category) => (
              <li key={category.slug}>
                <Link
                  href={buildCategoryHref(category.slug, { brand: summary.key, filters: [] })}
                  className="inline-flex items-center gap-1.5 rounded border border-outline-variant bg-surface-container-high px-3 py-1 text-xs font-bold text-on-surface hover:border-primary"
                >
                  {brandCategoryName(category.slug, locale)}
                  <span className="opacity-70">{category.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <HomeInquiry />
    </SiteShell>
  );
}
