import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { buildCategoryHref } from "@/lib/catalog-query";
import type { DimensionRange } from "@/lib/dimension-filter";
import { cn } from "@/lib/utils";

type DimensionFacet = {
  range: DimensionRange;
  count: number;
};

type DimensionFilterProps = {
  locale: string;
  slug: string;
  widthFacets: DimensionFacet[];
  heightFacets: DimensionFacet[];
  /** Selected bucket ids, already resolved against the known ranges. */
  activeWidth?: string;
  activeHeight?: string;
  activeBrand?: string;
  activeFilters: string[];
  /** Products in the current listing that state a size, and the listing total. */
  withSize: number;
  total: number;
};

const chipIdle =
  "rounded border border-outline-variant bg-surface-container-high text-on-surface hover:border-primary";
const chipActive = "rounded border border-primary bg-primary text-on-primary";

/**
 * Core-size chips. Sizes are numbers, not categories, so the buckets come from
 * the data: each chip carries the number of products it would show, and the
 * counts follow the brand and category facets the visitor already picked. Every
 * chip is a link, so a size selection is server-rendered, shareable and
 * crawlable exactly like the brand chips above it.
 */
export async function DimensionFilter({
  locale,
  slug,
  widthFacets,
  heightFacets,
  activeWidth,
  activeHeight,
  activeBrand,
  activeFilters,
  withSize,
  total,
}: DimensionFilterProps) {
  const t = await getTranslations({ locale, namespace: "catalog" });
  if (withSize === 0) return null;

  const label = (min: number, max: number | null) =>
    max === null
      ? t("dimensionOver", { min })
      : min === 0
        ? t("dimensionUnder", { max })
        : t("dimensionBetween", { min, max });

  const rows = [
    {
      key: "width" as const,
      title: t("dimensionCoreWidth"),
      facets: widthFacets,
      active: activeWidth,
    },
    {
      key: "height" as const,
      title: t("dimensionCoreHeight"),
      facets: heightFacets,
      active: activeHeight,
    },
  ];

  return (
    <div className="mt-5">
      <p className="mb-2 text-label-caps text-on-surface-variant">{t("dimensionFilter")}</p>
      <div className="space-y-2">
        {rows.map((row) => (
          <div key={row.key} className="flex flex-wrap items-center gap-2">
            <span className="w-28 shrink-0 text-sm text-on-surface-variant">{row.title}</span>
            <Link
              href={buildCategoryHref(slug, {
                brand: activeBrand,
                filters: activeFilters,
                width: row.key === "width" ? undefined : activeWidth,
                height: row.key === "height" ? undefined : activeHeight,
              })}
              aria-current={row.active ? undefined : "page"}
              className={cn(
                "whitespace-nowrap px-3 py-1 text-xs font-bold",
                row.active ? chipIdle : chipActive,
              )}
            >
              {t("dimensionAll")}
            </Link>
            {row.facets.map((facet) => {
              const selected = row.active === facet.range.id;
              return (
                <Link
                  key={facet.range.id}
                  // Choosing a band on one axis keeps the other axis as it was.
                  href={buildCategoryHref(slug, {
                    brand: activeBrand,
                    filters: activeFilters,
                    width:
                      row.key === "width"
                        ? selected
                          ? undefined
                          : facet.range.id
                        : activeWidth,
                    height:
                      row.key === "height"
                        ? selected
                          ? undefined
                          : facet.range.id
                        : activeHeight,
                  })}
                  aria-current={selected ? "page" : undefined}
                  className={cn(
                    "whitespace-nowrap px-3 py-1 text-xs font-bold",
                    selected ? chipActive : chipIdle,
                  )}
                >
                  {label(facet.range.min, facet.range.max)}
                  <span className="ms-1.5 opacity-70">{facet.count}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-2 text-body-sm text-on-surface-variant">
        {t("dimensionOnlyWithData", { count: withSize, total })}
      </p>
    </div>
  );
}
