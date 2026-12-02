import type { Metadata } from "next";
import { headers } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { CategorySidebar } from "@/components/catalog/CategorySidebar";
import { MobileCategoryIndex } from "@/components/catalog/MobileCategoryIndex";
import { ProductCard } from "@/components/catalog/ProductCard";
import { ProductSearchForm } from "@/components/catalog/ProductSearchForm";
import { SiteShell } from "@/components/layout/SiteShell";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { getPublicProductsByCategory, searchPublicProducts } from "@/lib/catalog";
import { categories } from "@/lib/data/categories";
import { pageAlternates } from "@/lib/locales";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string | string[] }>;
};

/** `/parts` with no query sends a desktop visitor on to the first category. */
const FIRST_CATEGORY_HREF = "/parts/transmission-systems";

/**
 * Phones are recognised on the server because the desktop visitor's response to
 * this URL is a redirect: a 307 carries no CSS, so a purely responsive split
 * cannot keep the desktop behaviour while a phone gets a page. A phone user
 * agent therefore gets the category index, and everything else gets exactly the
 * redirect this URL answered with before (unchanged status, unchanged target).
 */
const MOBILE_USER_AGENT = /android|iphone|ipad|ipod|iemobile|opera mini|webos|blackberry|mobile/i;

function isPhoneRequest(userAgent: string | null) {
  return Boolean(userAgent && MOBILE_USER_AGENT.test(userAgent));
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  const query = await searchParams;
  const q = Array.isArray(query.q) ? query.q[0] : query.q;
  const t = await getTranslations({ locale, namespace: "catalog" });
  if (!q?.trim()) {
    return {
      alternates: pageAlternates(locale, "/parts"),
    };
  }
  return {
    title: t("searchTitle", { q: q.trim() }),
    robots: { index: false, follow: true },
    alternates: pageAlternates(locale, "/parts"),
  };
}

export default async function PartsIndexPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  const q = (Array.isArray(query.q) ? query.q[0] : query.q)?.trim() ?? "";

  if (!q) {
    if (isPhoneRequest((await headers()).get("user-agent"))) {
      // Counts come from the live catalogue, so a category with nothing listed
      // drops out instead of offering an empty card.
      const categorized = await Promise.all(
        categories.map(async (category) => ({
          slug: category.slug,
          name: category.name,
          icon: category.icon,
          count: (await getPublicProductsByCategory(category.slug)).length,
        })),
      );

      return (
        <SiteShell>
          <MobileCategoryIndex
            locale={locale}
            categories={categorized.filter((category) => category.count > 0)}
            allProductsHref={FIRST_CATEGORY_HREF}
          />
        </SiteShell>
      );
    }

    redirect({ href: FIRST_CATEGORY_HREF, locale });
  }

  const t = await getTranslations("catalog");
  const tNav = await getTranslations("nav");
  const results = await searchPublicProducts(q, locale);

  return (
    <SiteShell>
      <div className="mx-auto flex min-h-screen w-full max-w-container-max">
        <CategorySidebar activeSlug="" />
        <main className="min-w-0 flex-1 px-4 py-6 pb-24 md:px-margin-desktop md:py-8 md:pb-8">
          <div className="mb-6 rounded border border-outline-variant bg-surface-container-lowest p-4 shadow-sm md:mb-8 md:p-6">
            <Breadcrumbs
              items={[
                { href: "/", label: tNav("home") },
                { href: "/parts/transmission-systems", label: tNav("products") },
                { label: t("searchResults") },
              ]}
            />
            <h1 className="mb-4 text-headline-lg-mobile text-on-surface md:text-headline-xl">{t("searchResults")}</h1>
            <p className="mb-6 text-body-lg text-on-surface-variant">
              {t("searchCount", { q, count: results.length })}
            </p>
            <ProductSearchForm defaultValue={q} />
          </div>
          {results.length === 0 ? (
            <p className="rounded border border-outline-variant bg-surface p-8 text-body-md text-on-surface-variant">
              {t("searchEmpty")}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-2 md:gap-6 xl:grid-cols-3">
              {results.map((product) => (
                <ProductCard key={`${product.categorySlug}-${product.slug}`} product={product} />
              ))}
            </div>
          )}
        </main>
      </div>
    </SiteShell>
  );
}
