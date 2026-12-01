import { cn } from "@/lib/utils";

type ModelOnlyPhotoProps = {
  /** The part number a buyer searches for; this is what the photo slot shows. */
  partNumber: string;
  /** Sizing and rounding for the slot, so each caller keeps its original box. */
  className?: string;
  /** Typography for the part number itself (the slot decides how big it can be). */
  textClassName?: string;
  /**
   * Caps the characters shown. Only the smallest slots need this (a 40px
   * thumbnail cannot hold a 60-character model); the full value stays in the
   * tooltip and, in every case, next to the thumbnail already.
   */
  maxChars?: number;
};

/**
 * The photo slot of a product that has no photograph.
 *
 * More than half of the imported catalogue carries a part number and specs but
 * no picture. A grey placeholder read as "not ready yet", so the slot shows the
 * part number instead: the same box, the same size, but something a buyer can
 * quote against. Callers keep their own dimensions - this only fills them.
 */
export function ModelOnlyPhoto({ partNumber, className, textClassName, maxChars }: ModelOnlyPhotoProps) {
  const model = partNumber.trim();
  const text =
    maxChars !== undefined && model.length > maxChars
      ? `${model.slice(0, Math.max(1, maxChars - 1))}\u2026`
      : model;
  return (
    <span
      data-product-model-only
      title={model}
      className={cn(
        "flex h-full w-full items-center justify-center overflow-hidden bg-surface-container-low text-center font-technical font-semibold text-on-surface",
        className,
      )}
    >
      <span className={cn("break-all", textClassName)}>{text}</span>
    </span>
  );
}
