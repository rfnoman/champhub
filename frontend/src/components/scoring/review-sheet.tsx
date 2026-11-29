"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Heart } from "lucide-react";
import { cn } from "cn";

import type { MatchReview, PlayerTag } from "@/lib/api/types";
import { useApiClient } from "@/lib/api/use-api";
import { Button } from "@/components/ui/button";
import { TagSticker } from "@/components/player/tag-sticker";

import { StarInput } from "./star-input";

/**
 * The post-match review sheet (DECISIONS D111).
 *
 * One form, three places: the pop-up that arrives a couple of hours after the whistle,
 * the match's own review page that the notification links to, and the scorecard. It is
 * a client component given a server-fetched {@link MatchReview} so all three render the
 * same questions against the same roster.
 *
 * What it asks per player: stars for how they played, stars for turning up when they
 * said they would, stars for what they were like to be around, a heart for "would play
 * again", and up to `maxTags` stickers. The last three are the things nobody can award
 * themselves, which is the point of collecting them here.
 *
 * Two rules the form has to respect, both of them the server's:
 *
 * * **Saving replaces.** Each player's entry is the complete set, so the form is seeded
 *   from what this reader already gave — a blank sheet would silently offer to clear it.
 * * **Stickers need stars first.** A tag with no rating behind it is a compliment from
 *   somebody who could not be bothered to say how the player did (D107).
 *
 * Everything here is anonymous to the people being reviewed, and the copy says so,
 * because a player who thinks the subject will see it rates everybody a 4.
 */
type Entry = {
  overall: number;
  timeliness: number;
  attitude: number;
  liked: boolean;
  tags: string[];
};

const BLANK: Entry = { overall: 0, timeliness: 0, attitude: 0, liked: false, tags: [] };

export function ReviewSheet({
  review,
  catalogue,
  maxTags,
  onSaved,
  className,
}: {
  review: MatchReview;
  /** The stickers on offer, from the server, so the picker cannot offer a retired one. */
  catalogue: PlayerTag[];
  /** How many one person may give one player — the server refuses more. */
  maxTags: number;
  /** Called after a successful save: the pop-up closes itself on it. */
  onSaved?: () => void;
  className?: string;
}) {
  const t = useTranslations("matchReview");
  const router = useRouter();
  const api = useApiClient();

  const [entries, setEntries] = useState<Record<string, Entry>>(() =>
    Object.fromEntries(
      review.players.map((player) => [
        player.profile_id,
        player.review
          ? {
              overall: player.review.overall,
              timeliness: player.review.timeliness ?? 0,
              attitude: player.review.attitude ?? 0,
              liked: player.review.liked,
              tags: player.review.tags,
            }
          : { ...BLANK },
      ]),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const entryOf = (id: string) => entries[id] ?? BLANK;
  const update = (id: string, patch: Partial<Entry>) =>
    setEntries((current) => ({ ...current, [id]: { ...entryOf(id), ...patch } }));

  // Only players who were given at least one star are sent: a heart or a sticker with no
  // rating behind it is not something the server will accept.
  const answered = review.players.filter((player) => entryOf(player.profile_id).overall > 0);

  async function save() {
    setBusy(true);
    setError(null);
    const { error: apiError } = await api.POST("/api/v1/matches/{match_id}/peer-ratings", {
      params: { path: { match_id: review.match_id } },
      body: {
        ratings: answered.map((player) => {
          const entry = entryOf(player.profile_id);
          return {
            player_id: player.profile_id,
            overall: entry.overall,
            // 0 means unanswered, and a blank is not a three.
            timeliness: entry.timeliness || null,
            attitude: entry.attitude || null,
            liked: entry.liked,
            tags: entry.tags,
          };
        }),
      } as never,
    });
    setBusy(false);
    if (apiError) {
      setError(t("failed"));
      return;
    }
    setSaved(true);
    router.refresh();
    onSaved?.();
  }

  if (review.players.length === 0) return null;

  if (!review.is_open) {
    // Two different reasons, and one message for both would be wrong half the time: a
    // match that has not been played yet is not a survey somebody missed. Which one it
    // is comes from the server — a component may not read a clock while it renders.
    return (
      <p className={cn("text-muted-foreground text-sm", className)}>
        {t(saved ? "savedClosed" : review.has_opened ? "closed" : "notOpenYet")}
      </p>
    );
  }

  return (
    <div className={cn("flex flex-col gap-4", className)} data-testid="review-sheet">
      <p className="text-muted-foreground text-xs">{t("anonymous")}</p>

      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-4">
        {review.players.map((player) => {
          const entry = entryOf(player.profile_id);
          const rated = entry.overall > 0;
          return (
            <div
              key={player.profile_id}
              className="border-border/60 flex flex-col gap-2 border-b pb-4 last:border-0 last:pb-0"
              data-testid="review-row"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium">{player.name}</span>
                <button
                  type="button"
                  aria-pressed={entry.liked}
                  aria-label={t("likeLabel", { name: player.name })}
                  disabled={busy}
                  onClick={() => update(player.profile_id, { liked: !entry.liked })}
                  className={cn(
                    "press flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                    entry.liked
                      ? "border-brand/40 bg-brand/10 text-brand"
                      : "text-muted-foreground border-border",
                  )}
                >
                  <Heart aria-hidden className={cn("size-3.5", entry.liked && "fill-current")} />
                  {t("like")}
                </button>
              </div>

              <StarInput
                label={t("overall")}
                hint={t("overallHint")}
                value={entry.overall}
                disabled={busy}
                onChange={(value) => update(player.profile_id, { overall: value })}
              />
              <StarInput
                label={t("timeliness")}
                hint={t("timelinessHint")}
                value={entry.timeliness}
                disabled={busy}
                onChange={(value) => update(player.profile_id, { timeliness: value })}
              />
              <StarInput
                label={t("attitude")}
                hint={t("attitudeHint")}
                value={entry.attitude}
                disabled={busy}
                onChange={(value) => update(player.profile_id, { attitude: value })}
              />

              {/* The stickers. Only once a star is given (D107). */}
              {catalogue.length > 0 && rated && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {catalogue.map((tag) => {
                    const chosen = entry.tags.includes(tag.key);
                    const full = entry.tags.length >= maxTags;
                    if (full && !chosen) return null;
                    return (
                      <TagSticker
                        key={tag.key}
                        tag={tag}
                        size="sm"
                        pressed={chosen}
                        onClick={() =>
                          update(player.profile_id, {
                            tags: chosen
                              ? entry.tags.filter((key) => key !== tag.key)
                              : [...entry.tags, tag.key],
                          })
                        }
                      />
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t pt-3">
        <Button size="sm" disabled={busy || answered.length === 0} onClick={save}>
          {busy ? t("saving") : t("save")}
        </Button>
        {answered.length === 0 && (
          <span className="text-muted-foreground text-xs">{t("needOneStar")}</span>
        )}
        {saved && (
          <span role="status" className="text-muted-foreground text-sm">
            {t("savedCount", { count: answered.length })}
          </span>
        )}
      </div>
    </div>
  );
}
