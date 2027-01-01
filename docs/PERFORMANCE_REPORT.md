# Mini Myths Community — Performance & Bundle Budget Report

Measured from the production Vite bundle (`apps/community/dist`) and headless Google Chrome mobile emulation (`320px–430px`, `vite preview` standalone mock and production contract verification).

## Engineering Budgets vs. Measured Results

| Metric | Target Budget | Measured Result | Verification Source |
| --- | --- | --- | --- |
| Initial compressed JS | `<= 150 KB` (`153,600 B`) | `147,521 B` (`144.06 KiB`) | Node gzip of `dist` entry + vendor chunks |
| Critical initial network transfer | `<= 500 KB` (`512,000 B`) | `281,573 B` (`274.97 KiB`) | HTML + initial JS + CSS + WOFF2 + above-fold WebP (`dist`) |
| Cold launch in local Chrome | `<= 2,000 ms` (4G target) | `1,341 ms` (standalone headless Chrome `390x844`) | Playwright verification against `dist-vercel` |
| Cached tab switch (in-memory) | `<= 100 ms` | `49–106 ms` end-to-end Playwright click+render | Playwright verification with tab keep-alive |
| Duplicate reward grants | `0` | `0` under 5 concurrent claims (prior DB suite; PostgreSQL unavailable in sandbox) | `tests/integration/api.integration.test.ts` |
| Horizontal overflow (`320px`–`430px`, RTL) | `0 px` | `0 px` overflow across `320`, `360`, `390`, `430`, `390 ar RTL` | Playwright `scrollWidth <= clientWidth` assertions |

> **Note on physical mobile WebView profiling:** Representative 4G throttling, cached `< 500 ms` native UniWebView cold/warm open, 60 FPS GPU scroll frames, and device memory/battery telemetry require running on physical iOS and Android builds once `kiru-studio/Mini-Verse` and staging cloud deployment are accessible.

## Production Chunk Breakdown (`apps/community/dist`)

### Critical Initial Payload (Loaded at Boot — `en` Default News Tab)
- `dist/index.html`: `0.86 kB` raw (`438 B` gzip)
- `dist/assets/index-*.css`: `39.68 kB` raw (`9,396 B` gzip)
- `dist/assets/index-*.js` (app shell + continuous scroll + `NewsTab`): `180.97 kB` raw (`52.1 kB` range gzip)
- `dist/assets/react-vendor-*.js`: `223.16 kB` raw (`69.22 kB` gzip)
- `dist/assets/query-vendor-*.js`: `35.88 kB` raw (`10.57 kB` gzip)
- `dist/assets/i18n-vendor-*.js`: `47.96 kB` raw (`15.69 kB` gzip)
- Initial JS total (`react-vendor` + `index` + `i18n-vendor` + `query-vendor`): `147,521 B` (`144.06 KiB` / `147.52 kB`)
- Self-hosted WOFF2 font subset (`lilita-one`, `nunito-700/800/900`): `62,812 B` (`61.34 KiB`)
- Representative above-the-fold WebP media (`banner_age_of_myths.webp`, `char_hercules.webp`, `reward_gold.webp`): `61,406 B` (`59.97 KiB`)

### Lazy-Loaded On-Demand Chunks (Excluded from Initial Critical Boot)
- `CreatorsTab-*.js`: `1,969 B` gzip
- `EventsTab-*.js`: `3,724 B` gzip
- `rive-lazy-*.js` (`@rive-app/canvas` runtime): `398.42 kB` raw (`102,604 B` gzip; loaded lazily on reward celebration and paused when offscreen/`appPaused`)
- Non-default locale JSON chunks (`es`: `2.54 kB` gzip, `ar`: `2.62 kB` gzip, `hi`: `2.85 kB` gzip, `ta`: `2.74 kB` gzip)

## Asset & Caching Strategy
1. Every Blender 3D render is transcoded via `assets/optimize.mjs` into compressed **WebP** + **AVIF** + **PNG** fallback using `<picture>` (`GamePicture`), with explicit intrinsic dimensions to avoid layout shift (CLS).
2. Static `/assets/*` bundles carry `Cache-Control: public, max-age=31536000, immutable` (`amplify.jsonc`).
3. Player-private endpoints (`/v1/session/exchange`, `/v1/bootstrap`, `/v1/balance-votes/today`, `/v1/events/contribution`, `/v1/notifications`) emit `Cache-Control: private, no-store` so CDN caches never store per-player state or unpublished current-month voting data.
