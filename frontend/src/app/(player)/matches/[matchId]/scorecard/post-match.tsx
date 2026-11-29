"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";

import type { MatchDetail, MatchReview, PlayerTag, Scorecard } from "@/lib/api/types";
import { useApiClient } from "@/lib/api/use-api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ReviewSheet } from "@/components/scoring/review-sheet";

/**
 * The post-match sheet on the scorecard: one MOTM vote, then the review sheet.
 *
 * The MOTM vote belongs to the scorecard — it is about the match's result and its window
 * is measured from the card being submitted. The ratings and stickers are not: they
 * moved out into {@link ReviewSheet}, which the pop-up and `/matches/{id}/review` render
 * too, so the three cannot drift apart (DECISIONS D111). This component is what is left:
 * the vote, and the sheet in place beneath it.
 *
 * `myProfileId` comes from the page rather than being guessed here: the API refuses a
 * self vote, and the fix for that is not to offer it.
 */
export function PostMatchSheet({
  match,
  scorecard,
  review,
  myProfileId,
  catalogue,
  maxTags,
}: {
  match: MatchDetail;
  scorecard: Scorecard;
  /** The review sheet for this match, or null when it is not open to this reader. */
  review: MatchReview | null;
  myProfileId: string | null;
  /** The stickers on offer, from the server, so the picker cannot offer a retired one. */
  catalogue: PlayerTag[];
  /** How many one person may give one player — the server refuses more. */
  maxTags: number;
}) {
  const t = useTranslations("postMatch");
  const router = useRouter();
  const api = useApiClient();

  const [vote, setVote] = useState<string | null>(
    scorecard.my_motm_vote ? String(scorecard.my_motm_vote) : null,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const others = match.roster.filter(
    (entry) => entry.profile_id && String(entry.profile_id) !== myProfileId,
  );

  async function castVote(profileId: string) {
    setBusy(profileId);
    setError(null);
    const { error: apiError } = await api.POST("/api/v1/matches/{match_id}/motm", {
      params: { path: { match_id: match.id } },
      body: { player_id: profileId } as never,
    });
    setBusy(null);
    if (apiError) {
      setError(t("voteFailed"));
      return;
    }
    setVote(profileId);
    router.refresh();
  }

  // Nobody else played, or the reader is a spectator: there is nothing to vote on or rate.
  if (others.length === 0 || !myProfileId) return null;

  return (
    <div className="flex flex-col gap-4" data-testid="post-match">
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}

      {scorecard.motm_voting_open && (
        <Card>
          <CardHeader>
            <CardTitle className="label-sm">{t("motmHeading")}</CardTitle>
            <p className="text-muted-foreground text-xs">{t("motmHint")}</p>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {others.map((entry) => (
              <Button
                key={entry.id}
                size="sm"
                variant={vote === String(entry.profile_id) ? "default" : "outline"}
                aria-pressed={vote === String(entry.profile_id)}
                disabled={busy !== null}
                onClick={() => castVote(String(entry.profile_id))}
              >
                {entry.name}
              </Button>
            ))}
          </CardContent>
        </Card>
      )}

      {review && review.players.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="label-sm">{t("ratingsHeading")}</CardTitle>
            <p className="text-muted-foreground text-xs">{t("ratingsHint")}</p>
          </CardHeader>
          <CardContent>
            <ReviewSheet review={review} catalogue={catalogue} maxTags={maxTags} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
