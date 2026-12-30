# Mini Myths Community — Performance & Bundle Budget Report

Measured from the production Vite bundle (`apps/community/dist`) and headless Google Chrome mobile emulation (`390x844`, `vite preview` + Fastify API + PostgreSQL 17).

## Engineering Budgets vs. Measured Results

| Metric | Target Budget | Measured Result | Verification Source |
| --- | --- | --- | --- |
| Initial compressed JS | `<= 150 KB` (`153,600 B`) | `143,223 B` (`139.87 KiB`) | Gzip of initial entry & vendor chunks (`task-443`) |
| Critical initial network transfer | `<= 500 KB` (`512,000 B`) | `242,302 B` (`236.62 KiB`) | HTML + initial JS + CSS + WOFF2 + above-fold WebP (`task-443`) |
| Cold launch in local WebView proxy | `<= 2,000 ms` (4G target) | `491 ms` (local Chrome mobile) | Playwright E2E `coldLoadMs` (`tests/e2e/community.spec.ts`) |
| Cached tab switch (in-memory) | `<= 100 ms` | `117 ms` end-to-end Playwright click+assert (`146 ms` cold lazy chunk load) | Playwright E2E `cachedTabSwitchMs` / `firstTabSwitchMs` |
| Duplicate reward grants | `0` | `0` under 5 concurrent claims | Vitest integration suite (`tests/integration/api.integration.test.ts`) |
| Horizontal overflow (`320px` & `390px`) | `0 px` | `0` overflow across viewports | Playwright `scrollWidth <= innerWidth` assertions |

> **Note on physical mobile WebView profiling:** Representative 4G throttling, cached <500 ms native UniWebView cold/warm open, 60 FPS GPU scroll frames, and device memory/battery telemetry require running on physical iOS and Android builds once `kiru-studio/Mini-Verse` and staging cloud deployment are accessible.

## Production Chunk Breakdown (`apps/community/dist`)

### Critical Initial Payload (Loaded at Boot — `en` Default News Tab)
- `dist/index.html`: `0.86 kB` raw (`0.43 kB` gzip, `425 B` node gzip)
- `dist/assets/index-*.css`: `22.63 kB` raw (`5.86 kB` gzip, `5,858 B` node gzip)
- `dist/assets/index-*.js` (app shell + `NewsTab`): `163.61 kB` raw (`47.75 kB` gzip)
- `dist/assets/react-vendor-*.js`: `223.16 kB` raw (`69.22 kB` gzip)
- `dist/assets/query-vendor-*.js`: `35.88 kB` raw (`10.57 kB` gzip)
- `dist/assets/i18n-vendor-*.js`: `47.96 kB` raw (`15.69 kB` gzip)
- Initial JS total (`react-vendor` + `index` + `i18n-vendor` + `query-vendor`): `143,223 B` (`139.87 KiB` / `143.22 kB`)
- Self-hosted WOFF2 font subset (`lilita-one`, `nunito-700/800/900`): `62,812 B` (`61.34 KiB`)
- Representative above-the-fold WebP media (`banner_age_of_myths.webp`, `char_hercules.webp`, `reward_gold.webp`, `icon_news.webp`): `29,984 B` (`29.28 KiB`)

### Lazy-Loaded On-Demand Chunks (Excluded from Initial Critical Boot)
- `CreatorsTab-*.js`: `5.71 KB` raw / `1.86 KB` gzip
- `EventsTab-*.js`: `10.27 KB` raw / `3.05 KB` gzip
- `rive-lazy-*.js` (`@rive-app/canvas` runtime): `398.42 KB` raw / `102.60 KB` gzip (loaded lazily only when reward celebration triggers or preloaded idle; automatically paused when off-screen or backgrounded via `appPaused`)
- Non-default locale JSON chunks (`es`: `2.19 KB` gzip, `ar`: `2.26 KB` gzip, `ta`: `2.38 KB` gzip, `hi`: `2.43 KB` gzip)

## Asset & Caching Strategy
1. Every Blender 3D render is transcoded via `assets/optimize.mjs` into compressed **WebP** + **AVIF** + **PNG** fallback using `<picture>` (`GamePicture`), with explicit intrinsic dimensions to avoid layout shift (CLS).
2. Static `/assets/*` bundles carry `Cache-Control: public, max-age=31536000, immutable` (`amplify.jsonc`).
3. Player-private endpoints (`/v1/session/exchange`, `/v1/bootstrap`, `/v1/balance-votes/today`, `/v1/events/contribution`, `/v1/notifications`) emit `Cache-Control: private, no-store` so CDN caches never store per-player state or unpublished current-month voting data.
