import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { MaterialIcon } from "@/components/ui/MaterialIcon";
import { tr } from "@/lib/translated";

/**
 * The phone-only category index served at `/[locale]/parts`.
 *
 * Only a phone user agent reaches this component: the page sends every other
 * visitor on to the first category with the 307 it always answered with, so
 * nothing here can change what a desktop visitor sees. Every count is measured
 * from the live catalogue; nothing is hand-written per category.
 *
 * There is no search field here on purpose: the site header already carries one
 * on every phone page, and a second box right below it is just clutter.
 *
 * Touch first: the anchor is the card, so the whole rectangle is the tap target
 * (about 148px tall) rather than a small link inside it.
 */

export type MobileCategory = {
  slug: string;
  name: { en: string; zh: string };
  icon: string;
  count: number;
};

type MobileCategoryIndexProps = {
  locale: string;
  categories: MobileCategory[];
  /** Where the "all products" link goes; the first category owns the full list. */
  allProductsHref: string;
};

export async function MobileCategoryIndex({
  locale,
  categories,
  allProductsHref,
}: MobileCategoryIndexProps) {
  const t = await getTranslations({ locale, namespace: "catalog" });

  return (
    <main className="mx-auto w-full max-w-container-max px-4 pt-5 pb-24">
      <header>
        <h1 className="text-headline-lg-mobile text-on-surface">{t("mobileTitle")}</h1>
        <p className="mt-1 text-body-sm text-on-surface-variant">{t("mobileSubtitle")}</p>
      </header>

      <nav aria-label={t("mobileTitle")} className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {categories.map((category) => (
          <Link
            key={category.slug}
            href={`/parts/${category.slug}`}
            data-mobile-category={category.slug}
            className="group flex min-h-[148px] flex-col justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 shadow-sm transition-colors duration-150 hover:border-primary/40 hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-[0.98] active:bg-primary-container/25"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-container/20 text-primary">
              <MaterialIcon name={category.icon} className="text-[40px]" />
            </span>
            <span className="mt-auto block">
              <span className="block text-body-md font-bold leading-snug text-on-surface">
                {tr(locale, category.name.en, category.name.zh)}
              </span>
              <span className="mt-1 block text-technical-data text-on-surface-variant">
                {t("mobileCatCount", { count: category.count })}
              </span>
            </span>
          </Link>
        ))}
      </nav>

      <div className="mt-7">
        <Link
          href={allProductsHref}
          className="inline-flex min-h-11 items-center gap-1 rounded border border-outline-variant bg-surface-container-lowest px-4 text-body-sm font-bold text-primary transition-colors hover:bg-surface-container-high"
        >
          {t("mobileAllProducts")}
          <MaterialIcon name="arrow_forward" className="text-[18px] rtl:rotate-180" />
        </Link>
      </div>
    </main>
  );
}
