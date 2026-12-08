import type { Match } from "./types";
import { getChannelById, type CHANNELS } from "./channels";

import broadcastData from "./data/broadcasts.json";

interface BroadcastConfig {
  competitionDefaults: Record<string, string>;
  matchOverrides: Record<string, string>;
}

const config = broadcastData as unknown as BroadcastConfig;

/**
 * Resolve which channel a fixture is shown on.
 *
 * Resolution order (first hit wins):
 *   1. matchOverrides[<match id>]      — exact fixture, always authoritative
 *   2. competitionDefaults[<slug>]     — editorial fallback
 *   3. null                            — unknown, page shows "غير معلن"
 *
 * The returned id is validated against the channel registry, so a typo in the
 * JSON yields null rather than a dangling link.
 */
export function resolveChannelId(match: Pick<Match, "id" | "competition">): string | null {
  const override = config.matchOverrides[match.id];
  if (override && getChannelById(override)) return override;

  const fallback = config.competitionDefaults[match.competition.slug];
  if (fallback && getChannelById(fallback)) return fallback;

  return null;
}

/** Attach resolved channels to a list of matches. */
export function withChannels<T extends Pick<Match, "id" | "competition">>(
  matches: T[],
): (T & { channelId: string | null })[] {
  return matches.map((m) => ({ ...m, channelId: resolveChannelId(m) }));
}

export function broadcastConfigSummary() {
  return {
    competitionDefaults: Object.keys(config.competitionDefaults).length,
    matchOverrides: Object.keys(config.matchOverrides).length,
  };
}
