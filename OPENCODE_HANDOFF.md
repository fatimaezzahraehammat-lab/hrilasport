# OpenCode Handoff Specification

## Website Architecture & Requirements
- **Tech Stack**: Next.js (SSR / Static Generation) for lightning-fast Core Web Vitals.
- **URL Structure**: 
  - `/` (Homepage with live matches today)
  - `/match/[id]` (Individual match streaming & score page)
  - `/leagues/[slug]` (League fixtures & standings)
- **Metadata**: Dynamic Arabic meta titles, descriptions, and OpenGraph image generation.
- **Structured Data**: JSON-LD `SportsEvent` and `VideoObject`.
- **Performance**: 0 ads, minimalist CSS, sub-1s LCP on mobile devices across MENA.
