import { cache } from "react";
import { brandKey, brandLabel, canonicalBrandName } from "@/lib/brand-names";
import { getPublicProducts } from "@/lib/catalog";
import { getCategory } from "@/lib/data/categories";
import type { Product } from "@/lib/data/products";
import { tr } from "@/lib/translated";

/**
 * The data behind `/[locale]/brands` and `/[locale]/brands/[brand]`.
 *
 * A brand page is built from the catalogue and nothing else: the counts, the
 * product groups and the machine models all come from products that are live
 * right now. Nothing here is hand-written per brand, so a page can never claim a
 * model or a model count the catalogue does not have. That is also why a brand
 * with no listed product is a 404 rather than an empty page.
 *
 * Locale-independent data lives here; the page turns it into copy.
 */

/** The category that owns the "radiators" group on a brand page. */
export const BRAND_RADIATOR_CATEGORY = "cooling-parts";

/** The category that owns the "intercoolers" group on a brand page. */
export const BRAND_INTERCOOLER_CATEGORY = "intercoolers";

/** Cards rendered per group; the rest sit behind the "view all" link. */
export const BRAND_GROUP_SIZE = 12;

/** Machine models quoted in the intro; the page is a listing, not a spec sheet. */
export const BRAND_MACHINE_LIMIT = 8;

/**
 * Brands that never get a landing page. "Unbranded" is a catalogue bucket for
 * parts whose maker is unknown, not a brand a buyer searches for, so it stays
 * out of the index and 404s on its own URL.
 */
const HIDDEN_BRAND_KEYS = new Set(["unbranded"]);

/** Spec keys whose value is a machine model. `application` is a part function. */
const MACHINE_SPEC_KEYS = new Set(["fits", "compatibleMachines"]);

export type BrandGroupId = "radiators" | "intercoolers" | "other";

export type BrandGroup = {
  id: BrandGroupId;
  /** For a "view all" link: the category listing filtered by this brand. */
  categorySlug?: string;
  /** At most BRAND_GROUP_SIZE products, in catalogue order. */
  products: Product[];
  /** Products in this group, before the card limit. */
  total: number;
};

export type BrandCategoryCount = {
  slug: string;
  count: number;
};

/** One machine model quoted from the catalogue, with both stored spellings. */
export type BrandMachine = {
  en: string;
  zh: string;
  /** How many products of this brand list the model. */
  count: number;
};

export type BrandSummary = {
  /** Canonical brand key: the URL segment. */
  key: string;
  /** Canonical Latin spelling, used for sorting and for non-Chinese locales. */
  name: string;
  total: number;
  radiators: number;
  intercoolers: number;
  /** Every category the brand has products in, busiest first. */
  categories: BrandCategoryCount[];
  /** Machine models named by the products' `fits` specs, most common first. */
  machines: BrandMachine[];
  groups: BrandGroup[];
  /** Every listed product of the brand, in catalogue order. */
  products: Product[];
};

/**
 * A machine model as stored is "SDLG 953-2" / "临工953-2" / "柳工 CLG856": the
 * brand is repeated on every row, so quoting twenty of them would read as a wall
 * of brand names. The leading brand spelling is dropped when the value starts
 * with one of the product's own brand names - with or without a space after it,
 * because the imported rows are not consistent about it.
 */
function stripBrandPrefix(product: Product, localized: { en: string; zh: string }) {
  const prefixes: string[] = [];
  for (const brand of product.brands) {
    prefixes.push(canonicalBrandName(brand));
    prefixes.push(brandLabel(brand, "zh"));
  }

  const strip = (value: string) => {
    const trimmed = value.trim();
    for (const prefix of prefixes) {
      if (!prefix) continue;
      if (!trimmed.toLowerCase().startsWith(prefix.toLowerCase())) continue;
      const rest = trimmed.slice(prefix.length).trim();
      // Require a model to be left over: "临工" alone is a brand, not a machine.
      if (rest.length < 2) continue;
      return rest;
    }
    return trimmed;
  };

  return { en: strip(localized.en), zh: strip(localized.zh) };
}

/**
 * Words that describe the part rather than the machine it goes into. The imported
 * catalogue mixes both meanings into the `fits` column: the truck radiator and
 * intercooler batches carry OEM part numbers plus notes such as "Alu-plastic" or
 * "Tube-root reinforced", while the wheel loader and excavator batches carry
 * machine models. Quoting the former as machine models would be a false claim,
 * so a value has to look like a model to be printed at all.
 */
const MACHINE_DESCRIPTION_WORDS =
  /\b(alu|plastic|aluminium|aluminum|full|new|energy|copper|brass|oil|cooler|radiator|intercooler|condenser|fan|core|net|type|complete|with|without)\b/i;

/**
 * A machine model is short and number-bearing ("953N", "PC200-8", "E349E"). The
 * rules below drop dimensions and mangled brackets, part-number lists ("/"),
 * long digit runs ("712W06100"), build notes ("(Tube-root reinforced)"), and any
 * value that needs more than two words to say.
 */
function isCleanMachineName(value: string): boolean {
  if (value.length < 2 || value.length > 18) return false;
  if (/[^A-Za-z0-9 .'-]/.test(value)) return false;
  if (!/[0-9]/.test(value)) return false;
  if (/[0-9]{5,}/.test(value)) return false;
  if (value.split(/\s+/).length > 2) return false;
  if (MACHINE_DESCRIPTION_WORDS.test(value)) return false;
  return true;
}

function collectMachines(product: Product): BrandMachine[] {
  const found = new Map<string, BrandMachine>();
  const add = (localized: { en: string; zh: string }) => {
    const stripped = stripBrandPrefix(product, localized);
    if (!isCleanMachineName(stripped.en)) return;
    // One product lists a model once, even when the row carries both the `fits`
    // spec and the duplicate "compatibleMachines" spec.
    found.set(stripped.en.toLowerCase(), {
      en: stripped.en,
      zh: stripped.zh || stripped.en,
      count: 1,
    });
  };

  for (const spec of product.specs) {
    if (!MACHINE_SPEC_KEYS.has(spec.labelKey)) continue;
    add(spec.value);
  }
  // The legacy single field duplicates the "compatibleMachines" spec on most
  // rows; it is read separately so a product that only has the field still
  // contributes its models.
  const legacy = product.compatibleMachines?.trim();
  if (legacy) add({ en: legacy, zh: legacy });
  return [...found.values()];
}

/**
 * One entry per brand key, busiest brand first. The overlay is read through the
 * shared public loader, so a product added in the panel appears here without a
 * rebuild and a delisted one disappears.
 */
export const getBrandSummaries = cache(async (): Promise<BrandSummary[]> => {
  const products = await getPublicProducts();
  const byKey = new Map<string, Product[]>();

  for (const product of products) {
    // A product counts once per brand even when the row lists two spellings of
    // the same brand, so the number on a brand page matches what it lists.
    const seen = new Set<string>();
    for (const brand of product.brands) {
      const key = brandKey(brand);
      if (!key || seen.has(key) || HIDDEN_BRAND_KEYS.has(key)) continue;
      seen.add(key);
      const list = byKey.get(key);
      if (list) list.push(product);
      else byKey.set(key, [product]);
    }
  }

  const summaries: BrandSummary[] = [];
  for (const [key, brandProducts] of byKey) {
    const machineCounts = new Map<string, BrandMachine>();
    for (const product of brandProducts) {
      for (const machine of collectMachines(product)) {
        const id = machine.en.toLowerCase();
        const existing = machineCounts.get(id);
        if (existing) {
          existing.count += 1;
          // Some imported rows store the model but leave the Chinese spelling
          // empty; a later row that does carry one shows for the Chinese site.
          if (existing.zh === existing.en && machine.zh !== machine.en) {
            existing.zh = machine.zh;
          }
        } else {
          machineCounts.set(id, machine);
        }
      }
    }

    const categoryCounts = new Map<string, number>();
    for (const product of brandProducts) {
      categoryCounts.set(
        product.categorySlug,
        (categoryCounts.get(product.categorySlug) ?? 0) + 1,
      );
    }

    const radiators = brandProducts.filter(
      (product) => product.categorySlug === BRAND_RADIATOR_CATEGORY,
    );
    const intercoolers = brandProducts.filter(
      (product) => product.categorySlug === BRAND_INTERCOOLER_CATEGORY,
    );
    const others = brandProducts.filter(
      (product) =>
        product.categorySlug !== BRAND_RADIATOR_CATEGORY &&
        product.categorySlug !== BRAND_INTERCOOLER_CATEGORY,
    );

    const groups: BrandGroup[] = [];
    if (radiators.length > 0) {
      groups.push({
        id: "radiators",
        categorySlug: BRAND_RADIATOR_CATEGORY,
        products: radiators.slice(0, BRAND_GROUP_SIZE),
        total: radiators.length,
      });
    }
    if (intercoolers.length > 0) {
      groups.push({
        id: "intercoolers",
        categorySlug: BRAND_INTERCOOLER_CATEGORY,
        products: intercoolers.slice(0, BRAND_GROUP_SIZE),
        total: intercoolers.length,
      });
    }
    if (others.length > 0) {
      groups.push({
        id: "other",
        // The busiest other category is the useful "view all" destination; the
        // category link list below the groups covers the rest.
        categorySlug: busiestCategory(others) ?? undefined,
        products: others.slice(0, BRAND_GROUP_SIZE),
        total: others.length,
      });
    }

    summaries.push({
      key,
      name: canonicalBrandName(brandProducts[0].brands.find((b) => brandKey(b) === key) ?? key),
      total: brandProducts.length,
      radiators: radiators.length,
      intercoolers: intercoolers.length,
      categories: [...categoryCounts.entries()]
        .map(([slug, count]) => ({ slug, count }))
        .sort(
          (a, b) =>
            b.count - a.count ||
            categoryName(a.slug, "en").localeCompare(categoryName(b.slug, "en"), "en"),
        ),
      machines: [...machineCounts.values()]
        .sort(
          (a, b) => b.count - a.count || a.en.localeCompare(b.en, "en", { sensitivity: "base" }),
        )
        .slice(0, BRAND_MACHINE_LIMIT),
      groups,
      products: brandProducts,
    });
  }

  return summaries.sort(
    (a, b) => b.total - a.total || a.name.localeCompare(b.name, "en", { sensitivity: "base" }),
  );
});

function busiestCategory(products: Product[]): string | undefined {
  const counts = new Map<string, number>();
  for (const product of products) {
    counts.set(product.categorySlug, (counts.get(product.categorySlug) ?? 0) + 1);
  }
  let best: string | undefined;
  let bestCount = 0;
  for (const [slug, count] of counts) {
    if (count > bestCount) {
      best = slug;
      bestCount = count;
    }
  }
  return best;
}

/** A category's display name; an unknown slug keeps its own spelling. */
function categoryName(slug: string, locale: string) {
  const category = getCategory(slug);
  if (!category) return slug;
  return tr(locale, category.name.en, category.name.zh);
}

export function brandCategoryName(slug: string, locale: string) {
  return categoryName(slug, locale);
}

/** One brand by canonical key or by any stored spelling, or null when unlisted. */
export const getBrandSummary = cache(async (brand: string): Promise<BrandSummary | null> => {
  const key = brandKey(brand);
  if (!key || HIDDEN_BRAND_KEYS.has(key)) return null;
  const summaries = await getBrandSummaries();
  return summaries.find((summary) => summary.key === key) ?? null;
});
