"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useTranslations } from "next-intl";

import type { MatchReview, PlayerTag } from "@/lib/api/types";
import { useApiClient } from "@/lib/api/use-api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { ReviewSheet } from "./review-sheet";

/** How often the app re-checks for a survey that opened while it was already loaded. */
const POLL_MS = 5 * 60 * 1000;

/**
 * The post-match survey, as the player meets it (DECISIONS D111).
 *
 * Mounted once for the whole signed-in area, so it finds the player wherever they
 * happen to be a couple of hours after the match. It asks before it shows anything:
 * **"How was the match? Want to review the players?"** — *No thanks* closes it for that
 * match for good, and *Review the players* opens the sheet in place.
 *
 * Three deliberate restraints:
 *
 * * **It asks for one match at a time.** Two matches in one evening is a queue, not a
 *   bigger dialog; answering or dismissing one brings the next.
 * * **Nothing is fetched until it has to be.** The pending list is one request on mount
 *   (and it is usually empty); the sticker catalogue and the limits are fetched only
 *   once somebody says yes.
 * * **Dismissal is the server's business, not the browser's.** A `localStorage` flag
 *   would come back on the player's other phone. `POST .../review/dismiss` is what
 *   makes "gone" mean gone.
 */
export function ReviewPrompt() {
  const t = useTranslations("matchReview");
  const { isSignedIn } = useAuth();
  const api = useApiClient();

  const [queue, setQueue] = useState<MatchReview[]>([]);
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [catalogue, setCatalogue] = useState<PlayerTag[]>([]);
  const [maxTags, setMaxTags] = useState(3);
  const [busy, setBusy] = useState(false);

  const current = queue[0];
  // Read inside the polling closure, which must not re-run every time the dialog opens.
  const openRef = useRef(false);
  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!isSignedIn) return;
    let cancelled = false;

    async function check() {
      // Never interrupt somebody who is already answering one.
      if (cancelled || openRef.current) return;
      const { data } = await api.GET("/api/v1/me/match-reviews");
      if (cancelled || !data?.length) return;
      setQueue(data);
      setOpen(true);
    }

    void check();
    // And again while the app is open, because a survey that opens two hours after the
    // whistle will usually open on a tab that is already loaded. The interval is long:
    // the notification bell carries the same news, and this is the polite version of it.
    const timer = setInterval(check, POLL_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [api, isSignedIn]);

  /** Drop the match that was just answered or dismissed, and offer the next one. */
  function advance() {
    setExpanded(false);
    setQueue((rest) => {
      const remaining = rest.slice(1);
      setOpen(remaining.length > 0);
      return remaining;
    });
  }

  async function dismiss() {
    if (!current) return;
    setBusy(true);
    // Fire and forget as far as the UI is concerned: the dialog has to close on the tap
    // whether or not the request lands, and a failed dismissal only means being asked
    // again later.
    await api.POST("/api/v1/matches/{match_id}/review/dismiss", {
      params: { path: { match_id: current.match_id } },
    });
    setBusy(false);
    advance();
  }

  async function accept() {
    setBusy(true);
    const [tags, config] = await Promise.all([
      api.GET("/api/v1/player-tags"),
      api.GET("/api/v1/config"),
    ]);
    setCatalogue(tags.data ?? []);
    if (config.data?.peer_tags_max_per_player) setMaxTags(config.data.peer_tags_max_per_player);
    setBusy(false);
    setExpanded(true);
  }

  if (!current) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Escape, the backdrop and the corner X all mean the same thing as "No thanks"
        // — being asked again tomorrow about a match somebody closed is the behaviour
        // this feature is most likely to be hated for.
        if (!next) void dismiss();
      }}
    >
      <DialogContent closeLabel={t("dismiss")} data-testid="review-prompt">
        <DialogHeader>
          <DialogTitle>{t("promptTitle", { sport: current.sport })}</DialogTitle>
          <DialogDescription>
            {t("promptBody", { turf: current.turf_name, count: current.players.length })}
          </DialogDescription>
        </DialogHeader>

        {expanded ? (
          <ReviewSheet review={current} catalogue={catalogue} maxTags={maxTags} onSaved={advance} />
        ) : (
          <DialogFooter>
            <Button size="sm" disabled={busy} onClick={accept}>
              {t("promptYes")}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={dismiss}>
              {t("promptNo")}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
