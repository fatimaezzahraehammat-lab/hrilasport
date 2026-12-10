/**
 * Core domain types shared by both sites.
 *
 * Everything here is provider-agnostic. Providers (football-data.org,
 * API-Football, seed fallback) normalise into these shapes so that pages
 * never touch a provider payload directly.
 */

export type MatchStatus =
  | "SCHEDULED"
  | "TIMED"
  | "LIVE"
  | "PAUSED"
  | "FINISHED"
  | "POSTPONED"
  | "SUSPENDED"
  | "CANCELLED";

export interface Team {
  /** Provider id, prefixed with provider name to stay globally unique. */
  id: string;
  name: string;
  nameAr: string;
  crest: string | null;
}

export interface Competition {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  emblem: string | null;
  /** Country / region in Arabic, e.g. "إنجلترا". */
  areaAr: string;
}

export interface Score {
  home: number | null;
  away: number | null;
}

export interface Match {
  id: string;
  competition: Competition;
  utcDate: string;
  status: MatchStatus;
  /** Live clock minute when the provider supplies it. */
  minute: number | null;
  matchday: number | null;
  venue: string | null;
  home: Team;
  away: Team;
  score: Score;
  halfTime: Score | null;
  /** Channel id resolved from the broadcast map, or null when unknown. */
  channelId: string | null;
  /**
   * Broadcaster name exactly as the source published it. Used as a display
   * fallback when the name does not resolve to a known channel, so the page
   * still shows the real broadcaster instead of hiding the line.
   */
  channelLabel?: string | null;
}

/**
 * A single embeddable feed for a channel.
 *
 * `authorized` is the gate: only sources explicitly marked authorized are
 * ever rendered. A source is authorized when we hold the rights, or the
 * rights-holder publishes it for embedding. This is enforced in code, not
 * by convention — see `selectRenderableSources()` in channels.ts.
 */
export interface ChannelSource {
  id: string;
  labelAr: string;
  label: string;
  /** iframe src */
  embedUrl: string;
  /** Full sandbox attribute value, tokens only. */
  sandbox: string;
  authorized: boolean;
  /** Optional note shown in the source list, e.g. quality. */
  quality?: string;
}

export interface Channel {
  id: string;
  /** Display name, e.g. "beIN Sports HD 1". */
  name: string;
  nameAr: string;
  /** URL segment: /channels/bein-sports-hd-1 */
  slug: string;
  number: number;
  /** Editorial grouping used by the channel index page. */
  group: "premium" | "extra" | "arabic" | "streaming";
  sources: ChannelSource[];
}

/** Where a page's data came from. Surfaced in the UI so we never
 *  present demo data as if it were live. */
export type DataOrigin = "live" | "cache" | "stale" | "seed" | "error" | "unavailable";
