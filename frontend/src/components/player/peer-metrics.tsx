import { getTranslations } from "next-intl/server";
import { Heart } from "lucide-react";

import { getServerApiClient } from "@/lib/api/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { Stars } from "./stars";

/**
 * What other players said about this one (DECISIONS D111).
 *
 * The part of a profile its owner cannot touch. Every number here was given by somebody
 * who was on the same roster: stars for how they played, stars for turning up when they
 * said they would, stars for what they were like to be around, and a count of the people
 * who would play with them again.
 *
 * **The counts are shown beside the stars, not hidden behind them.** Four and a half
 * stars from one evening is one person's opinion; the same figure over forty matches is
 * a fact, and a profile that could not tell them apart would be worth gaming.
 *
 * Fetched here rather than threaded through the profile serializer, for the same reason
 * `PlayerTags` is: it is an aggregate over every review a player has ever been given, no
 * other screen needs it, and a section that can fail independently should.
 *
 * Nothing says who gave what — the reviews are anonymous to their recipients (DOMAIN §7).
 */
export async function PeerMetrics({ playerId }: { playerId: string }) {
  const t = await getTranslations("peerMetrics");
  const api = await getServerApiClient();
  const { data } = await api.GET("/api/v1/players/{player_id}/peer-metrics", {
    params: { path: { player_id: playerId } },
  });

  if (!data) return null;

  return (
    <Card className="w-full max-w-xl" data-testid="peer-metrics">
      <CardHeader>
        <CardTitle className="label-sm">{t("heading")}</CardTitle>
        <p className="text-muted-foreground text-xs">
          {data.reviews === 0
            ? t("none")
            : t("hint", { reviews: data.reviews, matches: data.matches_reviewed })}
        </p>
      </CardHeader>

      {data.reviews > 0 && (
        <CardContent className="flex flex-col gap-2.5">
          {data.metrics.map((metric) => (
            <div key={metric.key} className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block truncate text-xs font-medium">{t(metric.key)}</span>
                <span className="text-muted-foreground block text-[11px]">
                  {metric.count === 0
                    ? t("notAnswered")
                    : t("fromReviews", { count: metric.count })}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <Stars value={metric.stars} size="sm" label={t(metric.key)} />
                <span className="num text-muted-foreground w-6 text-right text-xs font-medium">
                  {metric.count === 0 ? "—" : metric.stars.toFixed(1)}
                </span>
              </span>
            </div>
          ))}

          <div className="border-border/60 flex items-center justify-between gap-3 border-t pt-2.5">
            <span className="flex items-center gap-1.5 text-xs font-medium">
              <Heart aria-hidden className="text-brand size-3.5 fill-current" />
              {t("likes")}
            </span>
            <span className="num text-sm font-bold">{data.likes}</span>
          </div>
        </CardContent>
      )}
    </Card>
  );
}
