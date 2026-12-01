"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import type { Ground, Slot, SquadSummary } from "@/lib/api/types";
import { useApiClient } from "@/lib/api/use-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Money } from "@/components/ui/money";
import { Switch } from "@/components/ui/switch";
import { SlotGrid } from "@/components/turf/slot-grid";
import { formatWhen } from "@/i18n/formats";
import { approxDuration, matchUnitLabel } from "@/lib/match-terms";

/** Dhaka-local YYYY-MM-DD, which is what the availability endpoint expects. */
function dhakaDate(offsetDays = 0): string {
  const now = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(now);
}

/**
 * Ground picker, format picker, date picker, slot grid, and the booking review step.
 *
 * Selecting a slot opens a review panel rather than booking straight away: the player
 * needs to see the price, the cancellation policy and that payment is cash at the turf
 * before they commit. A **409** from the API is the expected outcome of two players
 * pressing Book at the same moment, so it is handled as "pick another slot" rather than
 * as an error.
 *
 * The **format is chosen before the slots**, not in the review step where it used to
 * live: a per-match format is sliced and priced per match (DECISIONS D102), so "what are
 * we playing" is the question that decides what the grid can even offer. Cricket on a
 * ground with hourly football gives a different grid from the same ground's football.
 */
export function BookingPanel({
  grounds,
  horizonDays,
  cancellationFreeHours,
  squads,
  canBookWomenOnly,
}: {
  grounds: Ground[];
  horizonDays: number;
  cancellationFreeHours: number;
  squads: SquadSummary[];
  /** Whether this player's profile says female — the only one who may set it (D113). */
  canBookWomenOnly: boolean;
}) {
  const t = useTranslations("turfs");
  const c = useTranslations("common");
  const locale = useLocale();
  const api = useApiClient();
  const router = useRouter();

  const [groundId, setGroundId] = useState(grounds[0]?.id ?? "");
  const [date, setDate] = useState(dhakaDate());
  const [selected, setSelected] = useState<string>();
  // Slots are stored with the query they answer. `loading` is then derived rather than
  // set — which keeps setState out of the effect body and, more usefully, means the
  // previous ground's slots are never shown under the new ground's heading.
  const [loaded, setLoaded] = useState<{ key: string; slots: Slot[] }>();
  const [formatId, setFormatId] = useState<string>();
  const [mode, setMode] = useState<"individual" | "group">("individual");
  const [squadId, setSquadId] = useState(squads[0]?.id ?? "");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [womenOnly, setWomenOnly] = useState(false);
  const [notes, setNotes] = useState("");
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ground = grounds.find((item) => item.id === groundId);
  // A ground can host several formats (5v5 and 7v7 on the same pitch, or cricket and
  // badminton in one hall); the player picks when there is a choice, and the first is
  // assumed when there is not.
  const formats = ground?.sport_formats ?? [];
  const format = formats.find((item) => item.id === formatId) ?? formats[0];
  const activeFormatId = format?.id;

  const key = `${groundId}|${date}|${activeFormatId ?? ""}`;
  const loading = loaded?.key !== key;
  const slots = loaded?.key === key ? loaded.slots : [];

  useEffect(() => {
    if (!groundId) return;
    let cancelled = false;

    (async () => {
      const { data } = await api.GET("/api/v1/grounds/{ground_id}/availability", {
        params: {
          path: { ground_id: groundId },
          // The format decides the slot length and the price, so it is part of the
          // question, not of the answer (DECISIONS D102).
          query: { date, ...(activeFormatId ? { sport_format: activeFormatId } : {}) },
        },
      });
      if (!cancelled) {
        setLoaded({ key: `${groundId}|${date}|${activeFormatId ?? ""}`, slots: data?.slots ?? [] });
        setSelected(undefined);
        setError(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [api, groundId, date, activeFormatId]);

  if (grounds.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("noGrounds")}</p>;
  }

  const chosen = slots.find((slot) => slot.start === selected);
  const unit = matchUnitLabel(format);
  const approx = unit ? approxDuration(format?.minutes) : null;

  async function confirmBooking() {
    if (!chosen || !format) return;
    setBooking(true);
    setError(null);

    const {
      data,
      response,
      error: apiError,
    } = await api.POST("/api/v1/bookings", {
      body: {
        ground_id: groundId,
        sport_format_id: format.id,
        start: chosen.start,
        mode,
        // A group booking's visibility comes from the squad's open/closed flag
        // (DOMAIN §6), so sending one here would be ignored.
        ...(mode === "group" ? { squad_id: squadId } : { visibility }),
        women_only: canBookWomenOnly && womenOnly,
        notes,
      } as never,
    });

    setBooking(false);

    if (apiError || !data) {
      // 409 means somebody was simply faster — the slot grid is reloaded so the player
      // can see what is still open rather than being told to try again blindly.
      setError(response?.status === 409 ? t("slotJustTaken") : t("bookingFailed"));
      setLoaded(undefined);
      return;
    }

    router.push(`/bookings/${data.id}`);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ground">{t("ground")}</Label>
          <select
            id="ground"
            value={groundId}
            onChange={(event) => {
              setGroundId(event.target.value);
              // The new ground may not host the format that was chosen on the old one.
              setFormatId(undefined);
            }}
            className="field-select border-input bg-background h-9 rounded-lg border px-2.5 text-sm"
          >
            {grounds.map((ground) => (
              <option key={ground.id} value={ground.id}>
                {ground.name} — {ground.sports.map((sport) => sport.name).join(", ")}
              </option>
            ))}
          </select>
        </div>
        {formats.length > 1 && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="format">{t("format")}</Label>
            <select
              id="format"
              value={activeFormatId ?? ""}
              onChange={(event) => setFormatId(event.target.value)}
              className="field-select border-input bg-background h-9 rounded-lg border px-2.5 text-sm"
            >
              {formats.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="date">{t("date")}</Label>
          <Input
            id="date"
            type="date"
            value={date}
            min={dhakaDate()}
            max={dhakaDate(horizonDays)}
            onChange={(event) => setDate(event.target.value)}
            className="w-40"
          />
        </div>
      </div>

      {loading ? (
        <p className="text-muted-foreground text-sm">{t("loadingSlots")}</p>
      ) : (
        <SlotGrid
          slots={slots}
          terms={format}
          selected={selected}
          onSelect={(slot) => setSelected(slot.start)}
        />
      )}

      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}

      {chosen && format && (
        <div className="bg-muted/40 flex flex-col gap-3 rounded-lg border p-4 text-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-medium">
              {unit ? (
                <>
                  {c("perMatch")}
                  {" · "}
                  {c(unit.key, unit.values)}
                </>
              ) : (
                <span className="num">{formatWhen(chosen.start, locale, "time")}</span>
              )}
              {" · "}
              <Money amount={chosen.price} />
            </span>
            <span className="text-muted-foreground text-xs">
              {ground?.name} · {format.name}
            </span>
          </div>

          {unit && (
            /* The window the turf reserves, said as the estimate it is: ten overs can
               run long, and the booking is for the match, not for the two hours. */
            <p className="text-muted-foreground text-xs">
              <span className="num">{formatWhen(chosen.start, locale, "time")}</span>
              {"–"}
              <span className="num">{formatWhen(chosen.end, locale, "time")}</span>
              {approx && (
                <>
                  {" · "}
                  {c(approx.key, approx.values)}
                </>
              )}
            </p>
          )}

          {squads.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">{t("mode")}</Label>
              <div className="flex flex-wrap gap-2">
                {(["individual", "group"] as const).map((option) => (
                  <Button
                    key={option}
                    type="button"
                    size="xs"
                    variant={mode === option ? "default" : "outline"}
                    aria-pressed={mode === option}
                    onClick={() => setMode(option)}
                  >
                    {t(`mode_${option}`)}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {mode === "group" && squads.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="squad" className="text-xs">
                {t("squad")}
              </Label>
              <select
                id="squad"
                value={squadId}
                onChange={(event) => setSquadId(event.target.value)}
                className="border-input bg-background h-8 w-fit rounded-lg border px-2 text-sm"
              >
                {squads.map((squad) => (
                  <option key={squad.id} value={squad.id}>
                    {squad.name}
                  </option>
                ))}
              </select>
              <p className="text-muted-foreground text-xs">
                {t(
                  squads.find((s) => s.id === squadId)?.accepts_public_requests
                    ? "squadOpenHint"
                    : "squadClosedHint",
                )}
              </p>
            </div>
          )}

          {mode === "individual" && (
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">{t("visibility")}</Label>
              <div className="flex flex-wrap gap-2">
                {(["public", "private"] as const).map((option) => (
                  <Button
                    key={option}
                    type="button"
                    size="xs"
                    variant={visibility === option ? "default" : "outline"}
                    aria-pressed={visibility === option}
                    onClick={() => setVisibility(option)}
                  >
                    {t(`visibility_${option}`)}
                  </Button>
                ))}
              </div>
              <p className="text-muted-foreground text-xs">{t(`visibilityHint_${visibility}`)}</p>
            </div>
          )}

          {/* Female players only (DECISIONS D113). Offered to a female profile and to
              nobody else, because for everybody else it is a setting they can read
              about and never use. A squad booking can carry it too: the members who
              are not eligible are simply left off the roster. */}
          {canBookWomenOnly && (
            <div className="flex items-start justify-between gap-4">
              <div>
                <Label htmlFor="women-only">{t("womenOnly")}</Label>
                <p className="text-muted-foreground mt-1 text-xs">{t("womenOnlyHint")}</p>
              </div>
              <Switch
                id="women-only"
                data-testid="women-only"
                checked={womenOnly}
                onCheckedChange={setWomenOnly}
              />
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="booking-notes" className="text-xs">
              {t("notes")}
            </Label>
            <Input
              id="booking-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              maxLength={500}
              placeholder={t("notesPlaceholder")}
            />
          </div>

          <p className="text-muted-foreground text-xs">
            {t("payCash")} {t("cancellationPolicy", { hours: cancellationFreeHours })}
          </p>

          {/* The label carries the price and is translated, so the tests reach for this
              rather than its words (Phase 11 step 9). */}
          <Button
            size="sm"
            data-testid="confirm-booking"
            className="self-start"
            disabled={booking}
            onClick={confirmBooking}
          >
            {booking ? t("booking") : t("confirmBooking", { price: chosen.price ?? "—" })}
          </Button>
        </div>
      )}
    </div>
  );
}
