import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import { fetchClientConfig } from "@/lib/api/config-queries";
import { getServerApiClient } from "@/lib/api/server";
import { ReviewSheet } from "@/components/scoring/review-sheet";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatWhen } from "@/i18n/formats";

/**
 * Where the review notification lands (DECISIONS D111).
 *
 * The same sheet the pop-up shows, on a page of its own, for the player who closed the
 * pop-up and came back to it — or who opened the notification two hours later on a
 * different phone. "Not now" and "never" are different answers, and only one of them
 * was given by closing a dialog.
 *
 * It needs no scorecard: whether somebody turned up on time is a fact about the
 * evening, not about whether anybody got round to entering a score.
 */
export default async function MatchReviewPage({
  params,
}: {
  params: Promise<{ matchId: string }>;
}) {
  const { matchId } = await params;
  const api = await getServerApiClient();

  const [review, tagCatalogue, config] = await Promise.all([
    api.GET("/api/v1/matches/{match_id}/review", {
      params: { path: { match_id: matchId } },
    }),
    api.GET("/api/v1/player-tags"),
    fetchClientConfig(),
  ]);

  if (!review.data) notFound();

  const t = await getTranslations("matchReview");
  const locale = await getLocale();
  const sheet = review.data;

  return (
    <div className="flex flex-col gap-6" data-testid="review-page">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight">{t("pageHeading")}</h1>
          <p className="text-muted-foreground text-sm">
            {sheet.sport} · {sheet.turf_name} · {formatWhen(sheet.played_at, locale, "full")}
          </p>
        </div>
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/matches/${matchId}`}>{t("backToMatch")}</Link>
        </Button>
      </header>

      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle className="label-sm">{t("heading")}</CardTitle>
          <p className="text-muted-foreground text-xs">
            {sheet.is_open
              ? t("closesAt", { when: formatWhen(sheet.closes_at, locale, "dayMonthTime") })
              : // Before the match as well as after the window: the survey opens a
                // couple of hours after the whistle, so both states live here, and the
                // server says which (`has_opened`).
                t(sheet.has_opened ? "closed" : "opensAt", {
                  when: formatWhen(sheet.opens_at, locale, "dayMonthTime"),
                })}
          </p>
        </CardHeader>
        <CardContent>
          {sheet.players.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("nobodyToReview")}</p>
          ) : (
            <ReviewSheet
              review={sheet}
              catalogue={tagCatalogue.data ?? []}
              maxTags={config.peer_tags_max_per_player}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
