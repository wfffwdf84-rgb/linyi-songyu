import { brandKey, canonicalBrandName } from "@/lib/brand-names";
import { filterProducts, type Product } from "@/lib/data/products";
import {
  dimensionsFromSpecs,
  matchesDimensionRange,
  type DimensionRange,
} from "@/lib/dimension-filter";

/**
 * Category listing query helpers.
 *
 * The listing used to render a whole category and filter it in the browser.
 * With 300+ products in one HTML document that stopped being viable, so the
 * brand facet and the page number live in the URL and are resolved on the
 * server. Everything in this module is a pure function over the products the
 * caller already loaded, so it never touches the catalogue on its own.
 */

/** 3 columns x 8 rows on desktop; the same grid is 2 columns on mobile. */
export const CATALOG_PAGE_SIZE = 24;

export type BrandFacet = {
  /** Canonical brand key; this is what the filter link carries. */
  value: string;
  /** Canonical Latin name, or the stored spelling for a brand we do not know. */
  label: string;
  count: number;
};

export type CatalogSelection = {
  brand?: string;
  filters: string[];
  /** Core width bucket id, e.g. `600-800`; see dimension-filter. */
  width?: string;
  /** Core height bucket id, e.g. `800-1000`. */
  height?: string;
};

export type CatalogPage<T> = {
  rows: T[];
  /** Clamped page number: out-of-range input lands on the first or last page. */
  page: number;
  pageCount: number;
  /** Items after filtering, before slicing. */
  total: number;
};

/** Next gives `string | string[]` for a repeated parameter; the first one wins. */
export function firstParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** `?page=N` — anything that is not a positive integer means page one. */
export function parsePageParam(raw: string | undefined): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

/** `?filter=a,b` — category facet ids, order preserved, duplicates dropped. */
export function parseFilterParam(raw: string | undefined): string[] {
  if (!raw) return [];
  return [...new Set(raw.split(",").map((id) => id.trim()).filter(Boolean))];
}

/**
 * Brand counts for one category, taken from the products that are actually
 * listed there instead of a hand-maintained list.
 *
 * Counts are aggregated on the canonical key, not on the stored string: the
 * catalogue spells one brand several ways ("Liugong"/"LiuGong", "LOVOL"/
 * "Lovol"), and those must become one chip rather than one chip each.
 *
 * Most listed brands sort first; ties fall back to the Latin name so the chip
 * order is stable across locales and renders.
 */
export function brandFacets(products: Product[]): BrandFacet[] {
  const counts = new Map<string, BrandFacet>();
  for (const product of products) {
    // One product counts once per brand, even when the import listed the same
    // brand twice under two spellings: the chip number has to match the number
    // of products its link shows.
    const seen = new Set<string>();
    for (const brand of product.brands) {
      const key = brandKey(brand);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const facet = counts.get(key);
      if (facet) facet.count += 1;
      else counts.set(key, { value: key, label: canonicalBrandName(brand), count: 1 });
    }
  }
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label, "en", { sensitivity: "base" }),
  );
}

/**
 * The canonical key of a brand that is listed in this category. Both the old
 * raw values (`?brand=SDLG`) and the canonical key (`?brand=sdlg`) resolve,
 * because the lookup normalises before it compares. A brand with no products in
 * this category stays as the visitor typed it: the page then renders its empty
 * state instead of pretending the filter did something.
 */
export function resolveBrandValue(facets: BrandFacet[], raw: string): string | undefined {
  const key = brandKey(raw);
  if (!key) return undefined;
  return facets.find((facet) => facet.value === key)?.value;
}

/** Brand first, then the category facets, on top of the caller's own ordering. */
export function filterCatalogProducts(
  products: Product[],
  selection: CatalogSelection,
): Product[] {
  let list = products;
  const key = selection.brand ? brandKey(selection.brand) : "";
  if (key) {
    list = list.filter((product) => product.brands.some((brand) => brandKey(brand) === key));
  }
  if (selection.filters.length > 0) list = filterProducts(list, selection.filters);
  return list;
}

/**
 * The core width and height of every product that states one. Products with no
 * size keep a null so the counts and the filter can both tell "unknown" apart
 * from "out of range".
 */
export function dimensionAxes(products: readonly Product[]): {
  widths: (number | null)[];
  heights: (number | null)[];
} {
  const widths: (number | null)[] = [];
  const heights: (number | null)[] = [];
  for (const product of products) {
    const dimensions = dimensionsFromSpecs(product.specs);
    widths.push(dimensions?.width ?? null);
    heights.push(dimensions?.height ?? null);
  }
  return { widths, heights };
}

/**
 * Applies the size selection. A product whose size could not be parsed is
 * excluded as soon as any size bucket is chosen - it cannot be shown to match -
 * which is why the listing states that only sized products are listed.
 */
export function filterByDimensionRanges(
  products: readonly Product[],
  width: DimensionRange | null,
  height: DimensionRange | null,
): Product[] {
  if (!width && !height) return [...products];
  return products.filter((product) => {
    const dimensions = dimensionsFromSpecs(product.specs);
    if (!dimensions) return false;
    return (
      matchesDimensionRange(dimensions.width, width) &&
      matchesDimensionRange(dimensions.height, height)
    );
  });
}

/** Slices one page out of a filtered list, clamping the requested page. */
export function paginate<T>(
  list: T[],
  requestedPage: number,
  pageSize = CATALOG_PAGE_SIZE,
): CatalogPage<T> {
  const total = list.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, requestedPage), pageCount);
  const start = (page - 1) * pageSize;
  return { rows: list.slice(start, start + pageSize), page, pageCount, total };
}

/**
 * The one place that writes a category listing URL. Page one is left out so a
 * cleared filter and a first page share the same clean address, ``brand`` is
 * written as its canonical key so one brand has exactly one address, and the
 * core-size buckets (`w`, `h`) travel with the rest of the selection so a size
 * link keeps the brand and facet the visitor had chosen.
 */
export function buildCategoryHref(slug: string, state: CatalogSelection & { page?: number } = { filters: [] }) {
  const encode = (value: string) => encodeURIComponent(value).replace(/%2C/gi, ",");
  const params: string[] = [];
  const brand = state.brand ? brandKey(state.brand) : "";
  if (brand) params.push(`brand=${encode(brand)}`);
  if (state.filters.length > 0) params.push(`filter=${state.filters.map(encode).join(",")}`);
  // Bucket ids are already URL-safe (`600-800`, `1200-plus`), but they are
  // encoded anyway so an unknown hand-typed value cannot break the address.
  if (state.width) params.push(`w=${encode(state.width)}`);
  if (state.height) params.push(`h=${encode(state.height)}`);
  if (state.page && state.page > 1) params.push(`page=${state.page}`);
  const query = params.join("&");
  return query ? `/parts/${slug}?${query}` : `/parts/${slug}`;
}
