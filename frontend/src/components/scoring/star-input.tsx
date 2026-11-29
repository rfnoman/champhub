"use client";

import { Star } from "lucide-react";
import { cn } from "cn";

/**
 * Five tappable stars, for giving a rating rather than reading one.
 *
 * The read-only counterpart is `components/player/stars.tsx`, which draws half steps
 * and is a `meter`. This one gives whole stars only: a reviewer tapping a phone can hit
 * a star, not a half of one, and the three questions it asks do not need that precision
 * (DECISIONS D111).
 *
 * A radio group rather than five buttons, because that is what it is — one answer out of
 * five, and a screen reader should say so. `value={0}` means unanswered, which is a real
 * state here: timeliness and attitude are optional and a blank is not a three.
 */
export function StarInput({
  label,
  hint,
  value,
  onChange,
  disabled,
  className,
}: {
  label: string;
  hint?: string;
  /** 1–5, or 0 for unanswered. */
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      <span className="min-w-0">
        <span className="text-xs font-medium">{label}</span>
        {hint && <span className="text-muted-foreground block text-[11px]">{hint}</span>}
      </span>

      <span role="radiogroup" aria-label={label} className="flex shrink-0 gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => {
          const chosen = value >= star;
          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={value === star}
              aria-label={`${star}`}
              disabled={disabled}
              onClick={() => onChange(value === star ? 0 : star)}
              // Comfortable on a phone: the icon is 20px, the target is 36.
              className="press rounded-sm p-1.5 disabled:opacity-50"
            >
              <Star
                aria-hidden
                className={cn(
                  "size-5",
                  chosen
                    ? "fill-rating-fair-vivid text-rating-fair-vivid"
                    : "text-muted-foreground/40",
                )}
              />
            </button>
          );
        })}
      </span>
    </div>
  );
}
