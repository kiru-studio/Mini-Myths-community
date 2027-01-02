# Mini Myths Community — Performance & Bundle Budget Report

Measured from the production Vite bundle (`apps/community/dist`), Docker PostgreSQL 17 integration verification, and headless Google Chrome mobile emulation (`320px–500px`, `vite preview` standalone mock and full-stack contract verification).

## Engineering Budgets vs. Measured Results

| Metric | Target Budget | Measured Result | Verification Source |
| --- | --- | --- | --- |
| Initial compressed JS | `<= 150 KB` (`153,600 B`) | `148,724 B` (`145.24 KiB`) | Gzip level 9 of `dist` entry + vendor chunks |
| Critical initial network transfer | `<= 500 KB` (`512,000 B`) | `297,736 B` (`290.76 KiB`) | HTML + initial JS + CSS + WOFF2 + representative WebP (`dist`) |
| Cold launch in local Chrome | `<= 2,000 ms` (4G target) | `568 ms` (single-worker) / `994 ms` (2-worker E2E) | Playwright verification against local preview & full stack (`390x844`) |
| Cached tab switch (in-memory) | `<= 100 ms` | `80–107 ms` end-to-end Playwright click+render | Playwright continuous-navigation + full-stack verification |
| Duplicate reward grants | `0` | `0` under 5 concurrent claims | `tests/integration/api.integration.test.ts` (PostgreSQL 17, 8/8 passed) |
| Horizontal overflow (`320px`–`500px`, RTL) | `0 px` | `0 px` overflow across `320`, `360`, `390`, `430`, `500`, `390 ar RTL` | Playwright `scrollWidth <= clientWidth` assertions (17/17 E2E passed) |

> **Note on physical mobile WebView profiling:** Representative 4G throttling, cached `< 500 ms` native UniWebView cold/warm open, 60 FPS GPU scroll frames on mobile GPUs, and device memory/battery telemetry require running on physical iOS and Android builds inside `kiru-studio/Mini-Verse` with staging cloud deployment.

## Production Chunk Breakdown (`apps/community/dist`)

### Critical Initial Payload (Loaded at Boot — `en` Default News Section)
- `dist/index.html`: `894 B` raw (`437 B` gzip)
- `dist/assets/index-*.css`: `61,164 B` raw (`13,669 B` gzip)
- `dist/assets/index-*.js` (app shell + continuous scroll + environment backdrop + `NewsTab`): `182,240 B` raw (`53,447 B` gzip)
- `dist/assets/react-vendor-*.js`: `223,163 B` raw (`69,063 B` gzip)
- `dist/assets/i18n-vendor-*.js`: `47,956 B` raw (`15,668 B` gzip)
- `dist/assets/query-vendor-*.js`: `35,881 B` raw (`10,546 B` gzip)
- Initial JS total (`index` + `react-vendor` + `i18n-vendor` + `query-vendor`): `148,724 B` (`145.24 KiB`)
- Self-hosted WOFF2 font subset (`lilita-one`, `nunito-700/800/900`): `62,812 B` (`61.34 KiB`)
- Representative initial WebP media (`env_bg_archives.webp`: `2,626 B`, `crest_archives.webp`: `6,346 B`, `banner_age_of_myths.webp`: `37,580 B`, `char_hercules.webp`: `8,804 B`, `reward_gold.webp`: `16,738 B`): `72,094 B` (`70.40 KiB`)

### Lazy-Loaded On-Demand Chunks (Excluded from Initial Critical Boot)
- `CreatorsTab-*.js`: `6,949 B` raw (`2,240 B` gzip)
- `EventsTab-*.js`: `12,433 B` raw (`3,626 B` gzip)
- `SecondaryScreenHost-*.js` (Full-screen News Archive, Article Reader & Editorial Balance Cards, Balance Reports, Poll Archive, Weekly Event Briefing, Collection Picker, 6-Tier Card-Free Reward Stage): `32,003 B` raw (`8,823 B` gzip)
- `rive-lazy-*.js` (`@rive-app/canvas` runtime): `398,418 B` raw (`102,237 B` gzip; loaded lazily on reward celebration and paused when offscreen/`appPaused`)
- Non-default locale JSON chunks (`es`: `2,898 B` gzip, `ar`: `2,983 B` gzip, `hi`: `3,220 B` gzip, `ta`: `3,132 B` gzip)

## Asset & Caching Strategy
1. Every Blender 3D render is transcoded via `assets/optimize.mjs` into compressed **AVIF** + **WebP** + **PNG** fallback using `<picture>` (`GamePicture`), with explicit intrinsic dimensions to avoid layout shift (CLS).
2. Environmental backdrops (`env_bg_*`) use GPU `opacity` + `translate3d` compositor updates driven by scroll progress with `contain: layout paint` and offscreen reveal suspension (`IntersectionObserver` once-revealed pattern).
3. Static `/assets/*` bundles carry `Cache-Control: public, max-age=31536000, immutable` (`amplify.jsonc`).
4. Player-private endpoints (`/v1/session/exchange`, `/v1/bootstrap`, `/v1/balance-votes/today`, `/v1/events/contribution`, `/v1/notifications`) emit `Cache-Control: private, no-store` so CDN caches never store per-player state or unpublished current-month voting data.

