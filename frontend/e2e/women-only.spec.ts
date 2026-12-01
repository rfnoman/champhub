import type { Page } from "@playwright/test";

import { DEMO_TURFS, OPEN_SLOT, findOpenSlot } from "./support/booking";
import { pickUsername } from "./support/onboarding";
import { expect, requiresClerk, test } from "./support/fixtures";

/**
 * Female-only bookings, end to end (DECISIONS D113, tasks.md).
 *
 * The happy path is the whole feature: a player says female, books a slot with the
 * switch on, and the match carries the badge. The other half — that nobody else can get
 * near it — is enforced server-side and tested there, because proving it in the browser
 * would mean a second signed-in Clerk account per assertion.
 *
 * What is worth driving in a browser is the **gate on the switch itself**: it is offered
 * to a female profile and to nobody else, which is a decision made in two places (the
 * turf page's fetch and the panel's prop) and is invisible to every other test.
 */
async function onboard(page: Page) {
  await page.goto("/onboarding");
  await pickUsername(page);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: /Football/ }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page).toHaveURL(/\/profile/);
}

async function setGender(page: Page, label: string) {
  await page.goto("/settings");
  await page.locator("#gender").selectOption({ label });
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toContainText("Saved");
}

/** Book the first free slot on a turf page that is already loaded, female-only. */
async function bookWomenOnly(page: Page): Promise<void> {
  for (const turf of DEMO_TURFS) {
    await page.goto(`/turfs/${turf}`);
    const date = await findOpenSlot(page, { sport: "Football" });
    if (!date) continue;

    const open = page.locator(OPEN_SLOT);
    await open.first().click();
    // The switch only exists once a slot is selected: it lives in the review panel.
    await page.getByTestId("women-only").click();
    await page.getByTestId("confirm-booking").click();

    const booked = await page
      .waitForURL(/\/bookings\/[0-9a-f-]+$/, { timeout: 10_000 })
      .then(() => true)
      .catch(() => false);
    if (booked) return;
  }

  throw new Error("No free football slot in the demo data — re-run `manage.py seed_demo`.");
}

test.describe("female-only bookings", () => {
  requiresClerk();

  test("a female player books one and the match says so", async ({ signedInPage: page }) => {
    await onboard(page);
    await setGender(page, "Female");

    await bookWomenOnly(page);

    // From the booking through to the match it created: the badge is what another
    // player sees on the board, and it is read off the booking (D113).
    await page.goto("/play");
    const mine = page.getByRole("heading", { name: "My matches" });
    await expect(mine).toBeVisible();
    await page
      .getByRole("link")
      .filter({ hasText: /Need|Full/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/matches\/[0-9a-f-]+$/);
    await expect(page.getByText("Female only")).toBeVisible();
  });

  test("the switch is not offered to a player who has not said female", async ({
    signedInPage: page,
  }) => {
    await onboard(page);
    await setGender(page, "Male");

    await page.goto(`/turfs/${DEMO_TURFS[0]}`);
    const date = await findOpenSlot(page, { sport: "Football" });
    test.skip(!date, "No free slot to open the review panel with.");
    await page.locator(OPEN_SLOT).first().click();

    // The confirm button proves the panel is open, so the switch's absence is a
    // decision and not a slow render.
    await expect(page.getByTestId("confirm-booking")).toBeVisible();
    await expect(page.getByTestId("women-only")).toHaveCount(0);
  });

  test("and the board filter follows the same rule", async ({ signedInPage: page }) => {
    await onboard(page);
    await setGender(page, "Male");
    await page.goto("/play");
    await expect(page.getByTestId("match-board").or(page.getByText("No matches"))).toBeVisible();
    await expect(page.getByRole("button", { name: "Female only" })).toHaveCount(0);

    await setGender(page, "Female");
    await page.goto("/play");
    await expect(page.getByRole("button", { name: "Female only" })).toBeVisible();
  });
});
