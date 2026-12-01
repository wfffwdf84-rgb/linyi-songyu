/**
 * Radiator core dimensions.
 *
 * Buyers often know the size of the core they need - width, height, sometimes
 * thickness - but not the part number, so the category listing can filter on
 * the numbers instead of on the model. The catalogue stores that size as free
 * text in the `dimensions` spec row and the imports were never normalised, so
 * everything here is pure string handling: no dependency on the catalogue, no
 * guessing. A value this module cannot read confidently parses to null, and a
 * product whose size is unknown is simply absent from every size bucket.
 */

export type Dimensions = {
  /** Core width in millimetres. */
  width: number | null;
  /** Core height in millimetres. */
  height: number | null;
  /** Core thickness in millimetres; most rows do not state one. */
  depth: number | null;
};

/**
 * One selectable size bucket. `max` is exclusive, so the buckets tile the range
 * without a value landing in two of them; null means "and above".
 */
export type DimensionRange = {
  /** The value carried in the URL, e.g. `600-800` or `1200-plus`. */
  id: string;
  min: number;
  max: number | null;
};

/**
 * Buckets chosen from the live catalogue rather than from a round-number guess.
 * Across the cooling category the 871 products that carry a size run from
 * 200 mm to 1450 mm wide (median 940) and from 165 mm to 1385 mm high (median
 * 730), with 200 mm bands giving a useful spread at both ends: the width bands
 * hold 134 / 169 / 215 / 270 / 83 products and the height bands 117 / 180 /
 * 216 / 227 / 131. Finer bands would split the tallest groups into
 * single-digit buckets; coarser ones would put most of the category in one
 * chip.
 */
export const WIDTH_RANGES: readonly DimensionRange[] = [
  { id: "0-600", min: 0, max: 600 },
  { id: "600-800", min: 600, max: 800 },
  { id: "800-1000", min: 800, max: 1000 },
  { id: "1000-1200", min: 1000, max: 1200 },
  { id: "1200-plus", min: 1200, max: null },
];

/** The same bands on the height axis, shifted down by one step. */
export const HEIGHT_RANGES: readonly DimensionRange[] = [
  { id: "0-400", min: 0, max: 400 },
  { id: "400-600", min: 400, max: 600 },
  { id: "600-800", min: 600, max: 800 },
  { id: "800-1000", min: 800, max: 1000 },
  { id: "1000-plus", min: 1000, max: null },
];

/** A spec row as the catalogue stores it; structural, so `Product` fits in. */
export type DimensionSpecRow = {
  labelKey: string;
  value: { en: string; zh: string };
};

/** The spec label the size lives under. */
export const DIMENSIONS_SPEC_KEY = "dimensions";

/** A number with an optional decimal part, an optional `W`/`H`/`D` label and an optional unit. */
const SEGMENT_PATTERN = /^(?:([whd])\s*:?\s*)?(\d+(?:[.,]\d+)?)\s*(mm|cm)?$/i;

/**
 * Reads `370×1210×140`, `490 x 1200 x 120 mm`, `W 625 × H 720` and
 * `620x800x90cm` into millimetres. Anything else - `abc`, a single number, four
 * numbers, a model name - is null rather than a guess, because a wrong size on
 * a product card is worse than no size at all.
 */
export function parseDimensions(value: string | null | undefined): Dimensions | null {
  if (typeof value !== "string") return null;

  // Only the three axis separators split a value. `x` must sit between digits so
  // a stray letter in a product name cannot turn into a separator, and the
  // whitespace variants (`×`, `*`) are normalised first.
  const normalised = value
    .replace(/[×✕✖]/g, "*")
    .replace(/\s+/g, " ")
    .trim();
  if (!normalised) return null;

  // A unit written once at the end of the row applies to every number in it.
  const trailingUnit = normalised.match(/(mm|cm)\s*$/i)?.[1].toLowerCase() ?? "";
  const body = trailingUnit
    ? normalised.slice(0, normalised.length - trailingUnit.length).trim()
    : normalised;

  // `×`, `x`, `X` and `*` all separate the axes. The split is deliberately
  // naive: every segment is then validated on its own, so a letter inside a
  // product name cannot slip through as a separator and turn into a size.
  const segments = body
    .split(/\s*[*xX]\s*/)
    .map((segment) => segment.trim())
    .filter(Boolean);
  // Two axes (width x height) or three (plus thickness) is a size; one number is
  // a length and four are not a core dimension.
  if (segments.length < 2 || segments.length > 3) return null;

  const numbers: number[] = [];
  for (const segment of segments) {
    const match = segment.trim().match(SEGMENT_PATTERN);
    if (!match) return null;
    const amount = Number.parseFloat(match[2].replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0) return null;
    // A unit on the row wins over one on a single segment; a segment unit is
    // honoured when the row has none.
    const unit = (match[3] ?? trailingUnit).toLowerCase();
    numbers.push(unit === "cm" ? amount * 10 : amount);
  }

  return {
    width: numbers[0],
    height: numbers[1],
    depth: numbers.length > 2 ? numbers[2] : null,
  };
}

/** The size of one product, from its spec rows, when it states one. */
export function dimensionsFromSpecs(
  specs: readonly DimensionSpecRow[] | null | undefined,
): Dimensions | null {
  if (!Array.isArray(specs)) return null;
  for (const spec of specs) {
    if (spec?.labelKey !== DIMENSIONS_SPEC_KEY) continue;
    // The English row is the one the imports filled in; the Chinese copy is the
    // fallback for a product that only has one of the two.
    const parsed =
      parseDimensions(spec.value?.en) ?? parseDimensions(spec.value?.zh);
    if (parsed) return parsed;
  }
  return null;
}

/** `600×800×120` - the shape buyers write, without a unit suffix. */
export function formatDimensions(dimensions: Dimensions | null): string | null {
  if (!dimensions) return null;
  const parts = [dimensions.width, dimensions.height, dimensions.depth].filter(
    (part): part is number => typeof part === "number" && part > 0,
  );
  if (parts.length < 2) return null;
  return parts.map((part) => String(Math.round(part))).join("×");
}

/** The bucket a URL value names, or null for anything not in the list. */
export function findDimensionRange(
  ranges: readonly DimensionRange[],
  raw: string | null | undefined,
): DimensionRange | null {
  if (!raw) return null;
  const id = raw.trim().toLowerCase();
  if (!id) return null;
  return ranges.find((range) => range.id === id) ?? null;
}

/** Whether one axis value belongs to a bucket; an unknown size never does. */
export function matchesDimensionRange(
  value: number | null | undefined,
  range: DimensionRange | null | undefined,
): boolean {
  if (!range) return true;
  if (typeof value !== "number" || !Number.isFinite(value)) return false;
  if (value < range.min) return false;
  return range.max === null || value < range.max;
}

/**
 * How many products each bucket would show. The caller passes the products the
 * listing is already narrowed to (brand and category facets), so a chip count
 * always matches the list behind its link, and products with no size are left
 * out of every bucket - they are shown separately as "no size data".
 */
export function countDimensionRanges(
  values: readonly (number | null)[],
  ranges: readonly DimensionRange[],
): { range: DimensionRange; count: number }[] {
  return ranges.map((range) => ({
    range,
    count: values.reduce<number>(
      (total, value) => (matchesDimensionRange(value, range) ? total + 1 : total),
      0,
    ),
  }));
}
