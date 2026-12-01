"use client";

import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { Product } from "@/lib/data/products";
import { dimensionsFromSpecs, formatDimensions } from "@/lib/dimension-filter";
import { loc } from "@/lib/locale";
import { AddToQuoteButton } from "@/components/quote/AddToQuoteButton";
import { addToQuoteButtonClass } from "@/lib/quote-button";
import { rememberProduct, saveScroll } from "@/lib/scroll-memory";
import { hasProductPhoto, productImageSource } from "@/lib/product-image";
import { ModelOnlyPhoto } from "@/components/product/ModelOnlyPhoto";
import { cn } from "@/lib/utils";
import { productName, productDescription, tr } from "@/lib/translated";

type ProductCardProps = {
  product: Product;
};

export function ProductCard({ product }: ProductCardProps) {
  const locale = useLocale();
  const t = useTranslations("catalog");
  const tp = useTranslations("product");
  const href = `/parts/${product.categorySlug}/${product.slug}`;
  const name = productName(locale, product.name);
  // A buyer who knows the core size can check it without opening the product;
  // a row whose size does not parse simply shows nothing here.
  const size = formatDimensions(dimensionsFromSpecs(product.specs));
  // No photograph: the thumbnail keeps its box and shows the part number, which
  // is what the buyer actually searches for. Longer models step down a size so
  // they stay inside the card.
  const model = product.partNumber.trim();
  const longModel = model.length > 14;

  return (
    // `relative` is the anchor for the stretched link below: on a phone the
    // whole card is what a buyer taps, not the 35px-tall button in its footer.
    <article
      data-product={product.slug}
      className="group relative flex flex-col rounded border border-outline-variant bg-surface-container-lowest transition-shadow hover:shadow-lg"
    >
      <div className="relative flex h-36 items-center justify-center overflow-hidden border-b border-outline-variant bg-white p-2 md:h-72 md:p-4">
        {hasProductPhoto(product.image) ? (
          <Image
            src={productImageSource(product.image)}
            alt={name}
            width={400}
            height={300}
            className="mx-auto h-full w-auto max-h-full max-w-full object-contain object-center"
            quality={100}
            unoptimized
          />
        ) : (
          <ModelOnlyPhoto
            partNumber={model}
            className="rounded"
            textClassName={cn(
              "px-1 leading-snug",
              longModel ? "text-[11px] md:text-sm" : "text-sm md:text-lg",
            )}
          />
        )}
      </div>
      <div className="flex flex-1 flex-col p-3 md:p-4">
        <div className="mb-0.5 truncate text-[11px] text-on-surface-variant md:mb-1 md:text-technical-data">
          PN: {product.partNumber}
        </div>
        <h3 className="mb-2 line-clamp-2 text-sm font-bold leading-snug text-on-surface md:mb-3 md:text-headline-md">
          {name}
        </h3>
        {size ? (
          <p className="mb-2 text-[11px] text-on-surface-variant md:text-technical-data">
            <span className="text-on-surface-variant">{tp("dimensions")}: </span>
            <span className="font-semibold text-on-surface">{size} mm</span>
          </p>
        ) : null}
        <div className="mt-auto mb-4 hidden space-y-2 md:block">
          {product.specs
            .filter(
              (spec) =>
                spec.labelKey !== "weight" &&
                spec.labelKey !== "location" &&
                // The size already has its own line above.
                spec.labelKey !== "dimensions",
            )
            .map((spec) => (
            <div
              key={spec.labelKey}
              className="flex items-center justify-between border-b border-surface-variant py-1 last:border-0"
            >
              <span className="text-sm text-on-surface-variant">
                {tp.has(spec.labelKey) ? tp(spec.labelKey) : spec.labelKey}:
              </span>
              <span className="text-technical-data font-semibold text-on-surface">
                {tr(locale, spec.value.en, spec.value.zh)}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-auto flex flex-col gap-1.5 md:mt-2 md:flex-row md:gap-2">
          {/* Stretched link: the ::after covers the whole card, so a tap
              anywhere on the photo, part number or title opens the product.
              The anchor itself stays in its footer slot so the layout and the
              visible "view specs" button are unchanged. */}
          <Link
            href={href}
            aria-label={`${name} - ${t("viewSpecs")}`}
            onClick={() => {
              saveScroll();
              rememberProduct(product.slug);
            }}
            className="flex-1 rounded border border-outline-variant bg-surface-variant py-2 text-center text-[11px] font-bold text-on-surface after:absolute after:inset-0 after:content-[''] hover:bg-surface-container-high md:py-3 md:text-label-caps"
          >
            {t("viewSpecs")}
          </Link>
          {/* Above the stretched link, so quoting never navigates. */}
          <AddToQuoteButton
            product={product}
            label={t("quote")}
            className={cn(addToQuoteButtonClass("catalog"), "relative z-10")}
          />
        </div>
      </div>
    </article>
  );
}
