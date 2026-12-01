import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Where the peer-given metrics and the stickers are shown (tasks.md).
 *
 * Two requirements that are easy to satisfy by accident and just as easy to lose by
 * accident, because both live in which *page* mounts which component rather than in any
 * component's own code:
 *
 * * they are on **every** profile, not only somebody else's — a player has to be able to
 *   read the one part of their profile they cannot write;
 * * they are on **somebody else's** too, because "will this stranger turn up on time" is
 *   asked by a person who has never played with them.
 *
 * The backend half — any signed-in player may read either endpoint, and neither payload
 * names a reviewer — is pinned in `apps/ratings/tests/test_peer_metrics_are_open.py`.
 */

const SRC = join(import.meta.dirname, "..");

function read(path: string): string {
  return readFileSync(join(SRC, path), "utf8");
}

describe("the profile's peer-given sections", () => {
  it("are mounted by the shared profile view", () => {
    const view = read("components/player/player-profile-view.tsx");

    expect(view).toContain("<PeerMetrics");
    expect(view).toContain("<PlayerTags");
  });

  it("reach my own profile and another player's through that same view", () => {
    // One component for both pages is what makes the two impossible to disagree about.
    // A page that grew its own header would be the way this requirement quietly breaks.
    for (const page of [
      "app/(player)/profile/page.tsx",
      "app/(player)/players/[playerId]/page.tsx",
    ])
      expect(read(page)).toContain("<PlayerProfileView");
  });

  it("asks for them by player id, so neither page can be reader-relative", () => {
    const view = read("components/player/player-profile-view.tsx");

    expect(view).toContain("playerId={player.id}");
  });
});
