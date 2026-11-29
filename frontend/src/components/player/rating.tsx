import { cn } from "cn";

import { Stars } from "./stars";

/**
 * Colour band for a 1–99 rating.
 *
 * Deliberately coarse — four bands read at a glance on a crowded match board, where a
 * continuous gradient would not. Tailwind classes are spelled out in full because the
 * JIT compiler cannot see interpolated class names.
 *
 * Phase 12 moved these off ad-hoc Tailwind palette literals (`emerald-600`/`lime-600`)
 * onto `--rating-*` tokens, which are defined per theme in globals.css — so the bands
 * are tuned in one place and are legible on the midnight base as well as on paper. They
 * have to stay *single* token utilities rather than arbitrary values: the test in
 * `__tests__/rating.test.ts` asserts no `[` appears in what this returns.
 */
export function ratingTone(value: number): string {
  if (value >= 80) return "text-rating-elite";
  if (value >= 65) return "text-rating-strong";
  if (value >= 50) return "text-rating-fair";
  return "text-rating-low";
}

/**
 * One labelled rating as five stars — a skill, or a shared attribute.
 *
 * This was a 1–99 bar until tasks.md asked for stars everywhere a rating is shown. The
 * stored value is still 1–99 and the colour band above still reads it; `stars` is the
 * backend's conversion (`apps/ratings/stars.py`, DECISIONS D106) so the two frontends
 * cannot disagree about whether 64 is three stars or three and a half.
 *
 * Half-star resolution is coarser than the bar it replaces: 62 and 66 were visibly
 * different widths and are both "three stars". That is the trade the stars were asked
 * for — a row of icons says "good at this" and stops, where a bar invited a reading of
 * four points nobody can feel (DECISIONS D111).
 */
export function RatingStars({
  label,
  stars,
  className,
}: {
  label: string;
  /** 0–5, in half steps. */
  stars: number;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <span className="text-muted-foreground w-24 shrink-0 truncate text-xs" title={label}>
        {label}
      </span>
      <Stars value={stars} size="sm" label={label} />
    </div>
  );
}
