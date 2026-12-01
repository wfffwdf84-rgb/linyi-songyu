import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { SiteShell } from "@/components/layout/SiteShell";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import { MaterialIcon } from "@/components/ui/MaterialIcon";
import { WhatsAppIcon } from "@/components/ui/BrandIcons";
import { getCategory } from "@/lib/data/categories";
import { getAllProductPaths } from "@/lib/data/products";
import { getPublicProduct } from "@/lib/catalog";
import { loc } from "@/lib/locale";
import { siteConfig } from "@/lib/site";
import { routing } from "@/i18n/routing";
import { AddToQuoteButton } from "@/components/quote/AddToQuoteButton";
import { ProductBackButton } from "@/components/product/ProductBackButton";
import { addToQuoteButtonClass } from "@/lib/quote-button";
import { productImageSource, hasProductPhoto } from "@/lib/product-image";
import { cn } from "@/lib/utils";
import { localePath, pageAlternates } from "@/lib/locales";
import { absoluteImageUrl, socialCard } from "@/lib/social-card";
import { brandListLabel } from "@/lib/brand-names";
import { productName, productDescription, tr } from "@/lib/translated";

type PageProps = {
  params: Promise<{ locale: string; category: string; slug: string }>;
};

export async function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    getAllProductPaths().map(({ category, slug }) => ({ locale, category, slug })),
  );
}

/**
 * Products added in the admin panel are not in the build: the seed list above
 * cannot see the overlay, which is read from Blob. The default (true) is stated
 * explicitly because on-demand generation is what makes a new product's page
 * exist at all - a `false` here would 404 every product that was not in the
 * build. The first request renders it, and revalidateProduct() refreshes the
 * cached copy after every save or delete.
 */
export const dynamicParams = true;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, category, slug } = await params;
  const product = await getPublicProduct(category, slug);
  if (!product) return {};
  const name = productName(locale, product.name);

  // The panel-created entries use the model itself as the part number, so the
  // name already opens with it. Prefixing it again read as "Hitachi 360-6 / 330
  // Hitachi 360-6 / 330 Radiator" in the search result.
  const partNumber = product.partNumber.trim();
  const nameHasPartNumber =
    partNumber.length > 0 && name.toLowerCase().includes(partNumber.toLowerCase());
  const title = nameHasPartNumber ? `${name} | OEM` : `${partNumber} ${name} | OEM`;

  return {
    title,
    description: productDescription(locale, product.description, product.name),
    alternates: pageAlternates(locale, `/parts/${category}/${slug}`),
    openGraph: {
      images: [{ url: socialCard(product.image) }],
    },
  };
}

export default async function ProductPage({ params }: PageProps) {
  const { locale, category: categorySlug, slug } = await params;
  setRequestLocale(locale);
  // A delisted product is removed by the public loader, so it 404s here.
  const product = await getPublicProduct(categorySlug, slug);
  const category = getCategory(categorySlug);
  if (!product || !category) notFound();

  const t = await getTranslations("product");
  const tNav = await getTranslations("nav");
  const name = productName(locale, product.name);
  const description = productDescription(locale, product.description, product.name);
  // Imported parts often have no photograph. Their page keeps the 4:3 photo box
  // and shows the part number instead of a grey placeholder, so nothing about
  // the page moves; the box is the same whichever branch renders.
  const hasPhoto = hasProductPhoto(product.image);
  const model = product.partNumber.trim();
  const longModel = model.length > 20;
  const productUrl = `${siteConfig.url}${localePath(locale, `/parts/${categorySlug}/${slug}`)}`;
  // The CMM photo shows a radiator on radiator pages and a transmission housing
  // everywhere else, so the QC shot matches the part being described.
  const qcImage =
    categorySlug === "cooling-parts"
      ? "/images/factory/cmm-radiator.webp"
      : "/images/factory/cmm-inspection.webp";
  const oemNumbers = product.oemNumbers ?? (product.oemPart ? [product.oemPart] : []);
  // Only the fields the operator filled in are listed; a row of dashes would be
  // worse than no block at all.
  const packingRows = [
    product.netWeight !== undefined
      ? { key: "netWeight", label: t("netWeight"), value: `${product.netWeight} kg` }
      : null,
    product.grossWeight !== undefined
      ? { key: "grossWeight", label: t("grossWeight"), value: `${product.grossWeight} kg` }
      : null,
    product.packingSize
      ? { key: "packingSize", label: t("packingSize"), value: product.packingSize }
      : null,
    product.containerQty
      ? { key: "containerQty", label: t("containerQty"), value: product.containerQty }
      : null,
  ].filter((row): row is { key: string; label: string; value: string } => row !== null);

  return (
    <SiteShell showFloatingActions={false} hideBottomNav>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name,
          sku: product.partNumber,
          description,
          // Absolute, and correct for both a site path and an uploaded Blob URL.
          image: absoluteImageUrl(product.image),
          brand: { "@type": "Brand", name: product.brands.join(", ") },
          offers: {
            "@type": "Offer",
            availability: product.inStock
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
            url: productUrl,
          },
          ...(oemNumbers.length > 0
            ? {
                additionalProperty: oemNumbers.map((number) => ({
                  "@type": "PropertyValue",
                  name: "OEM reference",
                  value: number,
                })),
              }
            : {}),
        }}
      />

      <main className="mx-auto mb-[calc(5.75rem+env(safe-area-inset-bottom))] max-w-container-max px-margin-mobile py-gutter md:mb-12 md:px-margin-desktop">
        <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <ProductBackButton fallbackHref={`/parts/${categorySlug}`} />
          <Breadcrumbs
            className="mb-0 min-w-0"
            items={[
              { href: "/", label: tNav("home") },
              { href: "/parts/transmission-systems", label: tNav("products") },
              { href: `/parts/${categorySlug}`, label: tr(locale, category.name.en, category.name.zh) },
              { label: product.partNumber },
            ]}
          />
        </div>

        <div className="mb-16 grid grid-cols-1 gap-gutter md:grid-cols-12">
          <div className="flex flex-col gap-4 md:col-span-7">
            <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
              {hasPhoto ? (
                <Image
                  src={productImageSource(product.image)}
                  alt={name}
                  fill
                  quality={100}
                  unoptimized
                  className="object-contain object-center p-4"
                  sizes="(max-width: 768px) 100vw, 60vw"
                  priority
                />
              ) : (
                <div
                  data-product-model-only
                  className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-surface-container-low px-6 py-4 text-center"
                >
                  <p
                    className={cn(
                      "max-w-full font-technical font-semibold leading-tight tracking-tight break-words text-on-surface",
                      longModel ? "text-[24px]" : "text-[32px] md:text-[40px]",
                    )}
                  >
                    {model}
                  </p>
                  <p className="line-clamp-2 max-w-full text-sm leading-snug text-on-surface-variant">
                    {name}
                  </p>
                  <p className="max-w-full text-xs leading-snug text-outline">
                    {t("noPhotoNote")}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col md:col-span-5">
            <div className="mb-6">
              <div className="mb-3 flex items-center gap-3">
                <span className="rounded bg-surface-tint px-2 py-1 text-label-caps text-on-primary">
                  {brandListLabel(product.brands, locale)}
                </span>
                {product.inStock && (
                  <span className="flex items-center text-technical-data text-primary">
                    <MaterialIcon name="check_circle" className="me-1 text-[16px]" />
                    {t("stockReady")}
                  </span>
                )}
              </div>
              <h1 className="mb-2 text-headline-lg-mobile text-on-surface md:text-headline-lg">
                {name}
              </h1>
              {oemNumbers.length > 0 && (
                <div className="mb-4 rounded-lg border border-outline-variant bg-surface-container-low p-3">
                  <p className="mb-1 flex items-center gap-1.5 text-label-caps text-on-surface-variant">
                    <MaterialIcon name="travel_explore" className="text-[16px]" />
                    {t("oemCrossReference")}
                  </p>
                  {/* The OEM numbers are what buyers search for, so they keep the
                      technical font and stay on one wrapping line separated by ·. */}
                  <p className="break-words text-technical-data text-on-surface">
                    {oemNumbers.join(" · ")}
                  </p>
                </div>
              )}
            </div>

            <div className="mb-6 border-t border-b border-outline-variant py-6">
              <p className="mb-4 text-body-md text-on-surface-variant">{description}</p>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  { icon: "speed", label: t("dynamicBalancing") },
                  { icon: "water_drop", label: t("pressureTested") },
                  { icon: "inventory_2", label: t("exportPacking") },
                  { icon: "local_shipping", label: t("dispatch") },
                ].map((badge) => (
                  <div
                    key={badge.label}
                    className="flex items-center gap-3 rounded-lg border border-outline-variant bg-surface-container p-3"
                  >
                    <MaterialIcon name={badge.icon} filled className="text-primary" />
                    <span className="text-technical-data text-on-surface">{badge.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-auto hidden flex-col gap-4 md:flex">
              <AddToQuoteButton
                product={product}
                icon="request_quote"
                className={addToQuoteButtonClass("primary")}
              />
              <a
                href={siteConfig.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-outline-variant bg-surface-container-lowest py-3 text-technical-data text-on-surface hover:border-primary"
              >
                <WhatsAppIcon className="h-5 w-5" />
                {t("whatsapp")}
              </a>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-gutter md:grid-cols-2">
          <div>
            <h2 className="mb-6 flex items-center gap-2 text-headline-md text-on-surface">
              <MaterialIcon name="table" />
              {t("techParams")}
            </h2>
            <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
              <table className="w-full border-collapse text-left">
                <tbody>
                  {product.technicalSpecs.map((row, i) => (
                    <tr key={row.labelKey} className="border-b border-outline-variant last:border-0">
                      <th className="w-1/3 bg-surface-container-high px-4 py-3 text-technical-data text-on-surface-variant">
                        {/* An operator can add a spec row whose key has no message
                            yet; showing the key beats failing the page. */}
                        {t.has(row.labelKey) ? t(row.labelKey) : row.labelKey}
                      </th>
                      <td
                        className={`px-4 py-3 text-body-sm text-on-surface ${i % 2 === 0 ? "bg-surface" : "bg-surface-container-low"}`}
                      >
                        {tr(locale, row.value.en, row.value.zh)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Packing and freight data answers the three questions a B2B buyer
                asks before booking sea freight. The block only exists when the
                operator has entered something: an empty table would read as
                "we do not know", which is what the seed catalogue means. */}
            {packingRows.length > 0 ? (
              <section className="mt-6">
                <h2 className="mb-3 flex items-center gap-2 text-headline-md text-on-surface">
                  <MaterialIcon name="package_2" />
                  {t("packingTitle")}
                </h2>
                <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
                  <table className="w-full border-collapse text-left">
                    <tbody>
                      {packingRows.map((row, i) => (
                        <tr
                          key={row.key}
                          className="border-b border-outline-variant last:border-0"
                        >
                          <th className="w-1/3 bg-surface-container-high px-4 py-3 text-technical-data text-on-surface-variant">
                            {row.label}
                          </th>
                          <td
                            className={`px-4 py-3 text-body-sm text-on-surface ${i % 2 === 0 ? "bg-surface" : "bg-surface-container-low"}`}
                          >
                            {row.value}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-body-sm text-on-surface-variant">{t("packingNote")}</p>
              </section>
            ) : null}
          </div>

          <div>
            <h2 className="mb-6 flex items-center gap-2 text-headline-md text-on-surface">
              <MaterialIcon name="verified" />
              {t("zeroDefect")}
            </h2>
            <Link
              href="/quality-logistics"
              className="group relative block aspect-video overflow-hidden rounded-xl border border-outline-variant"
            >
              <Image
                src={qcImage}
                alt={t("factoryTest")}
                fill
                quality={100}
                unoptimized
                className="object-cover object-center transition-transform duration-300 group-hover:scale-[1.02]"
                sizes="(max-width: 768px) 100vw, 40vw"
              />
              <div className="absolute inset-0 bg-on-background/20 group-hover:bg-on-background/30" />
              <div className="absolute bottom-4 start-4 end-4 flex items-center justify-between gap-3">
                <span className="rounded bg-surface/90 px-3 py-1 text-technical-data text-on-surface backdrop-blur-sm">
                  {t("factoryTest")}
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-primary-container px-3 py-1 text-technical-data text-on-primary-container">
                  {t("qcLink")}
                  <MaterialIcon name="arrow_forward" className="text-sm" />
                </span>
              </div>
            </Link>
          </div>
        </div>
      </main>

      <div className="fixed bottom-0 left-0 z-50 flex w-full gap-3 border-t border-outline-variant bg-surface p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] md:hidden">
        <ProductBackButton fallbackHref={`/parts/${categorySlug}`} variant="icon" />
        <a
          href={siteConfig.whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest py-3 text-technical-data text-on-surface"
        >
          <WhatsAppIcon className="h-5 w-5" />
          {t("chat")}
        </a>
        <AddToQuoteButton
          product={product}
          icon="request_quote"
          label={t("inquiry")}
          className={addToQuoteButtonClass("mobile")}
        />
      </div>
    </SiteShell>
  );
}
