import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { BadgeCheck } from "lucide-react";

import type { PlayerCardProfile } from "@/lib/api/types";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { PeerMetrics } from "./peer-metrics";
import { PlayerAttributes, PlayerSportCardView } from "./player-card";
import { PlayerTags } from "./player-tags";
import { SportTabs, type SportTab } from "./sport-tabs";

/**
 * The whole profile page body: header, shared attributes, one tab per sport.
 *
 * Serves both `/profile` (mine) and `/players/{id}` (someone else's) — the only
 * difference is which serializer filled `player`, so the component takes the common
 * {@link PlayerCardProfile} shape and an optional `action` slot for owner-only buttons.
 */
export async function PlayerProfileView({
  player,
  action,
  footer,
}: {
  player: PlayerCardProfile;
  action?: React.ReactNode;
  /** Rendered at the end of the page body — the track record goes here. */
  footer?: React.ReactNode;
}) {
  const t = await getTranslations("profile");
  const cards = player.sport_cards;

  const tabs: SportTab[] = await Promise.all(
    cards.map(async (card) => ({
      value: card.sport.slug,
      label: card.sport.name,
      icon: card.sport.icon,
      content: <PlayerSportCardView player={player} card={card} />,
    })),
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-start gap-4">
        {player.photo_url ? (
          <Image
            src={player.photo_url}
            alt=""
            width={64}
            height={64}
            className="bg-muted size-16 shrink-0 rounded-full object-cover"
            unoptimized
          />
        ) : (
          <div
            aria-hidden
            className="bg-muted text-muted-foreground flex size-16 shrink-0 items-center justify-center rounded-full text-xl font-semibold"
          >
            {player.name.slice(0, 1).toUpperCase()}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <h1 className="font-display truncate text-2xl font-bold tracking-tight">{player.name}</h1>
          {/* The handle under the name, where every app that has one puts it: it is what
              somebody copies to invite this player (DOMAIN §1b). */}
          {player.handle && (
            <p className="text-muted-foreground truncate font-mono text-sm">{player.handle}</p>
          )}
          {player.area && <p className="text-muted-foreground text-sm">{player.area}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge variant="secondary">
              {t("reliability", { score: player.reliability_score })}
            </Badge>
            {cards.length > 0 && (
              <Badge variant="outline">{t("sportCount", { count: cards.length })}</Badge>
            )}
            {/* The account, not the sport: a document was checked against this person
                (DOMAIN §1a). Strangers agree to meet each other through this app. */}
            {player.is_identity_verified && (
              <Badge variant="brand">
                <BadgeCheck aria-hidden />
                {t("identityVerified")}
              </Badge>
            )}
          </div>
          {player.bio && <p className="mt-3 text-sm leading-relaxed">{player.bio}</p>}
        </div>

        {action}
      </header>

      {cards.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-8 text-center text-sm">
            {t("noSports")}
          </CardContent>
        </Card>
      ) : (
        <SportTabs tabs={tabs} />
      )}

      {/* Between the sport cards and the attributes: what other players said. The
          sport card says how good somebody is at football; this says whether they turn
          up when they said they would, and it is the one part of a profile its owner
          cannot touch (DECISIONS D111). */}
      <PeerMetrics playerId={player.id} />

      {/* And the stickers: the numbers say how good, these say what they are like. */}
      <PlayerTags playerId={player.id} />

      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle className="label-sm">{t("attributesHeading")}</CardTitle>
          <p className="text-muted-foreground text-xs">{t("attributesHint")}</p>
        </CardHeader>
        <CardContent>
          <PlayerAttributes player={player} />
        </CardContent>
      </Card>

      {footer}
    </div>
  );
}
