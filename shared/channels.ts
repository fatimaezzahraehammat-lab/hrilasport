import type { Channel, ChannelSource } from "./types";
import embedsRaw from "./data/embeds.json";
import matchEmbedsRaw from "./data/match-embeds.json";

/** A pending embed source, as synced from iframes.txt by scripts/sync-iframes.mjs. */
interface PendingSource {
  channelId: string;
  embedUrl?: string;
  quality?: string;
  labelAr?: string;
  label?: string;
  authorized?: boolean;
}

const embeds: { version?: number; sources?: PendingSource[] } =
  embedsRaw ?? { version: 1, sources: [] };

/** A per-match embed source, keyed by the match id (not a channel). */
interface MatchEmbedSource {
  matchId?: string;
  embedUrl?: string;
  quality?: string;
  labelAr?: string;
  label?: string;
  authorized?: boolean;
}

const matchEmbeds: { version?: number; sources?: MatchEmbedSource[] } =
  matchEmbedsRaw ?? { version: 1, sources: [] };

/**
 * Sources bound to one fixture rather than to a broadcaster.
 *
 * Some feeds (e.g. Shahid match streams) are published per game and have no
 * channel-level player, so they are registered in `match-embeds.json` keyed by
 * the stable match id. Same authorization gate and sandbox policy as channel
 * sources: only `authorized: true`, https URLs, and the exact policy sandbox.
 */
export function selectMatchSources(matchId: string | null | undefined): ChannelSource[] {
  if (!matchId) return [];
  const out: ChannelSource[] = [];
  for (const s of matchEmbeds.sources ?? []) {
    if (s.matchId !== matchId) continue;
    if (!s.authorized) continue;
    if (!s.embedUrl || !s.embedUrl.startsWith("https://")) continue;
    out.push({
      id: `match:${s.matchId}:${s.embedUrl}`,
      labelAr: s.labelAr ?? "بث مباشر",
      label: s.label ?? s.embedUrl,
      embedUrl: s.embedUrl,
      sandbox: DEFAULT_SANDBOX,
      authorized: true,
      quality: s.quality || undefined,
    });
  }
  return out;
}

/**
 * Centralised channel registry.
 *
 * This is the single source of truth for the viewing platform. Editing a
 * channel's `sources` array is the ONLY thing needed to change where a
 * channel points — no rebuild of the SEO site, no per-match configuration.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * SOURCE POLICY  (enforced by selectRenderableSources below)
 * ─────────────────────────────────────────────────────────────────────────
 * A source is only ever rendered when `authorized: true`. Set that flag
 * solely when one of these is true:
 *
 *   1. We hold a licence / written permission for the feed.
 *   2. The rights-holder publishes an embeddable player themselves.
 *   3. The feed is free-to-air and its terms permit embedding.
 *
 * Third-party rebroadcasts of pay-TV channels are NOT authorized, regardless
 * of whether the embed technically works. Shipping them would put both
 * domains at risk of deindexing and takedown, which defeats the purpose of
 * building the SEO asset.
 *
 * The registry therefore ships empty. A channel with no authorized source
 * renders an honest "unavailable" state rather than a broken or pirated
 * player.
 */

const SANDBOX_BASE = "allow-scripts allow-same-origin allow-presentation";

/** Tokens we require on every embed. `allow-popups` and `allow-top-navigation`
 *  are deliberately absent: they are what stop the ad-tab behaviour observed
 *  during testing. Fullscreen is preserved via allow-presentation + the
 *  browser's native fullscreen on the element itself. */
export const REQUIRED_SANDBOX_TOKENS = [
  "allow-scripts",
  "allow-same-origin",
  "allow-presentation",
] as const;

export const FORBIDDEN_SANDBOX_TOKENS = [
  "allow-popups",
  "allow-popups-to-escape-sandbox",
  "allow-top-navigation",
  "allow-top-navigation-by-user-activation",
] as const;

export const DEFAULT_SANDBOX = SANDBOX_BASE;

function makeSources(list: ChannelSource[]): ChannelSource[] {
  return list.map((s) => ({
    ...s,
    // Never trust an individually-supplied sandbox string to be weaker than
    // policy. Normalise it.
    sandbox: sanitizeSandbox(s.sandbox),
  }));
}

/**
 * Reduce any sandbox string to exactly the policy tokens.
 *
 * Third-party embeds ship their own ad layers; anything beyond these three
 * tokens (pop-ups, top navigation, modals, forms, downloads) only gives that
 * ad code somewhere to go, so it is dropped rather than merely filtered.
 */
export function sanitizeSandbox(_raw: string): string {
  return [...REQUIRED_SANDBOX_TOKENS].join(" ");
}

/**
 * The authorization gate. Returns only sources that are safe AND permitted.
 * Both sites call this; nothing renders an iframe without going through it.
 */
export function selectRenderableSources(channel: Channel): ChannelSource[] {
  const merged: ChannelSource[] = [...channel.sources];
  for (const s of embeds.sources ?? []) {
    if (s.channelId !== channel.id) continue;
    if (!s.authorized) continue;
    if (!s.embedUrl) continue;
    if (!s.embedUrl.startsWith("https://")) continue;
    merged.push(
      makeSources([
        {
          id: `embed:${s.channelId}:${s.embedUrl}`,
          labelAr: s.labelAr ?? channel.nameAr,
          label: s.label ?? channel.name,
          embedUrl: s.embedUrl,
          sandbox: DEFAULT_SANDBOX,
          authorized: true,
          quality: s.quality || undefined,
        },
      ])[0],
    );
  }
  return merged.filter((s) => s.authorized);
}

/**
 * Effective sources for a channel: the curated registry plus any sources
 * explicitly authorized through scripts/sync-iframes.mjs (from iframes.txt).
 */
function sourcesFor(channel: Channel): ChannelSource[] {
  const curated = channel.sources.filter((s) => s.authorized);
  const merged: ChannelSource[] = [...curated];
  for (const s of embeds.sources ?? []) {
    if (s.channelId !== channel.id) continue;
    if (!s.authorized) continue;
    if (!s.embedUrl) continue;
    if (!s.embedUrl.startsWith("https://")) continue;
    merged.push(
      makeSources([
        {
          id: `embed:${s.channelId}:${s.embedUrl}`,
          labelAr: s.labelAr ?? channel.nameAr,
          label: s.label ?? channel.name,
          embedUrl: s.embedUrl,
          sandbox: DEFAULT_SANDBOX,
          authorized: true,
          quality: s.quality || undefined,
        },
      ])[0],
    );
  }
  return merged;
}

function bein(
  number: number,
  group: Channel["group"] = "premium",
): Channel {
  const name = `beIN Sports HD ${number}`;
  return {
    id: `bein-hd-${number}`,
    name,
    nameAr: `بي إن سبورت ${number} HD`,
    slug: `bein-sports-hd-${number}`,
    number,
    group,
    sources: makeSources([]),
  };
}

function beinExtra(number: number): Channel {
  return {
    id: `bein-xtra-${number}`,
    name: `beIN Sports Xtra ${number}`,
    nameAr: `بي إن سبورت إكسترا ${number}`,
    slug: `bein-sports-xtra-${number}`,
    number,
    group: "extra",
    sources: makeSources([]),
  };
}

/** Non-beIN broadcasters the schedule source actually lists. */
function plainChannel(
  id: string,
  name: string,
  nameAr: string,
  group: Channel["group"],
  number = 0,
): Channel {
  return {
    id,
    name,
    nameAr,
    slug: id,
    number,
    group,
    sources: makeSources([]),
  };
}

export const CHANNELS: Channel[] = [
  bein(1),
  bein(2),
  bein(3),
  bein(4),
  bein(5),
  bein(6),
  bein(7),
  bein(8),
  bein(9),
  beinExtra(1),
  beinExtra(2),
  plainChannel("on-sport", "ON Sport", "أون سبورت", "arabic", 1),
  plainChannel("on-sport-plus", "ON Sport Plus", "أون سبورت بلس", "arabic", 2),
  plainChannel("on-sport-max", "ON Sport Max", "أون سبورت ماكس", "arabic", 3),
  plainChannel("arryadia", "Arryadia", "الرياضية المغربية", "arabic", 4),
  plainChannel("starzplay", "Starzplay", "ستارزبلاي", "streaming", 1),
];

const BY_SLUG = new Map(CHANNELS.map((c) => [c.slug, c]));
const BY_ID = new Map(CHANNELS.map((c) => [c.id, c]));

export function getChannelBySlug(slug: string): Channel | undefined {
  return BY_SLUG.get(slug);
}

export function getChannelById(id: string | null | undefined): Channel | undefined {
  if (!id) return undefined;
  const ch = BY_ID.get(id);
  if (!ch) return undefined;
  // Attach the effective (curated + authorized-via-iframes) sources.
  return { ...ch, sources: sourcesFor(ch) };
}

/**
 * Map a broadcaster name as published by a source ("beIN SPORTS HD 4",
 * "أون سبورت بلس", "Starzplay") to a channel id.
 *
 * Returns null rather than a guess. A source sometimes publishes
 * "غير معروف" ("unknown") or a channel family we do not list (beIN MAX), and
 * silently attaching a different channel would be exactly the kind of wrong
 * information this project is meant to eliminate.
 */
export function channelIdFromName(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw
    .toLowerCase()
    .replace(/[\u200e\u200f\u0640]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!s || s.includes("غير معروف") || s.includes("unknown")) return null;

  if (s.includes("starzplay")) return "starzplay";

  if (s.includes("أون") || s.includes("on sport") || s.includes("on sports")) {
    if (s.includes("ماكس") || s.includes("max")) return "on-sport-max";
    if (s.includes("بلس") || s.includes("plus")) return "on-sport-plus";
    return "on-sport";
  }

  // "الرياضية المغربية (3)" — Arryadia. Require the country word so we do not
  // absorb every channel whose name contains "الرياضية".
  if (s.includes("المغربية") || s.includes("arryadia")) return "arryadia";

  if (s.includes("bein")) {
    const n = Number(/(\d{1,2})/.exec(s)?.[1] ?? NaN);
    if (!Number.isFinite(n)) return null;
    if (s.includes("xtra")) return n >= 1 && n <= 2 ? `bein-xtra-${n}` : null;
    // beIN MAX is a distinct family we do not carry; do not label it HD n.
    if (s.includes("max")) return null;
    return n >= 1 && n <= 9 ? `bein-hd-${n}` : null;
  }

  return null;
}

/** Channels that currently have at least one authorized, renderable source. */
export function channelsWithPlayableSource(): Channel[] {
  return CHANNELS.filter((c) => sourcesFor(c).length > 0);
}

/** Shape safe to serialise into the client for the player island. */
export function channelClientPayload(channel: Channel) {
  return {
    id: channel.id,
    name: channel.name,
    nameAr: channel.nameAr,
    slug: channel.slug,
    sources: sourcesFor(channel).map((s) => ({
      id: s.id,
      labelAr: s.labelAr,
      label: s.label,
      embedUrl: s.embedUrl,
      sandbox: s.sandbox,
      quality: s.quality ?? null,
    })),
  };
}
