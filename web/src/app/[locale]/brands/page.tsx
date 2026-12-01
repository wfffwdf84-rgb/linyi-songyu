import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { SiteShell } from "@/components/layout/SiteShell";
import { JsonLd } from "@/components/seo/JsonLd";
import { MaterialIcon } from "@/components/ui/MaterialIcon";
import { getBrandSummaries } from "@/lib/brand-pages";
import { brandLabel } from "@/lib/brand-names";
import { pageAlternates, localePath } from "@/lib/locales";
import { siteConfig } from "@/lib/site";

type Props = {
  params: Promise<{ locale: string }>;
};

/**
 * Rendered per request, like the sitemap and for the same reason: the directory
 * lists counts taken from the live catalogue, which includes the products added
 * through the admin overlay. A page prerendered at build time could only ever
 * show the seed catalogue and would keep advertising the wrong numbers until a
 * product happened to be saved.
 */
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "brands" });
  return {
    // Absolute, because the layout title template appends the company name and
    // this title already ends with it.
    title: { absolute: t("indexTitle") },
    description: t("indexDescription"),
    alternates: pageAlternates(locale, "/brands"),
    robots: { index: true, follow: true },
  };
}

/**
 * The brand directory: every brand with a listed product, busiest first.
 *
 * It exists so the per-brand pages are one click from a crawlable page instead
 * of being reachable only from the sitemap, and so a buyer can see which machine
 * makers the catalogue actually covers.
 */
export default async function BrandsIndexPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("brands");
  const tNav = await getTranslations("nav");
  const summaries = await getBrandSummaries();
  const url = `${siteConfig.url}${localePath(locale, "/brands")}`;

  return (
    <SiteShell>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: t("indexH1"),
          url,
          numberOfItems: summaries.length,
          itemListElement: summaries.map((summary, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: brandLabel(summary.key, locale),
            url: `${siteConfig.url}${localePath(locale, `/brands/${summary.key}`)}`,
          })),
        }}
      />
      <main className="mx-auto w-full max-w-container-max px-margin-mobile py-8 md:px-margin-desktop md:py-12">
        <Breadcrumbs items={[{ href: "/", label: tNav("home") }, { label: t("breadcrumb") }]} />
        <h1 className="mb-4 text-headline-lg-mobile text-on-surface md:text-headline-xl">
          {t("indexH1")}
        </h1>
        <p className="mb-8 max-w-3xl text-body-md text-on-surface-variant md:text-body-lg">
          {t("indexLead")}
        </p>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
          {summaries.map((summary) => (
            <li key={summary.key}>
              <Link
                href={`/brands/${summary.key}`}
                className="flex h-full flex-col justify-between gap-2 rounded border border-outline-variant bg-surface-container-lowest p-4 transition-shadow hover:border-primary hover:shadow-md"
              >
                <span className="flex items-center gap-1 text-technical-data font-bold text-on-surface">
                  {brandLabel(summary.key, locale)}
                  <MaterialIcon name="arrow_forward" className="text-sm text-primary" />
                </span>
                <span className="text-body-sm text-on-surface-variant">
                  {t("indexProducts", { count: summary.total })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </SiteShell>
  );
}
