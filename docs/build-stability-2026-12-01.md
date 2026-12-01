# Build stability baseline — 2026-12-01

Production is **READY** at commit `0610c847` (PR #189). The Nov 30 deploy failures were **Vercel cron validation** (four 4-field expressions), not application OOM.

## Retained settings

- `next.config.ts`: `experimental.webpackMemoryOptimizations: true`, `experimental.cpus: 1`
- Diagnostic builds only: `SHANAH_BUILD_MEMORY_DIAGNOSTICS=1` disables `webpackBuildWorker` for profiling (`scripts/build-memory-diagnostics.cjs`)
- Production build pipeline unchanged: migrations + full `next build` typecheck/lint

## Pre-deploy checks (run before merge to `main`)

```bash
npm run test:vercel:cron
npm run test:fasting:guide
npx tsc --noEmit
```

Optional local / CI memory profile (not production):

```bash
npm run diagnose:build-memory   # Next --experimental-debug-memory-usage
node scripts/build-memory-baseline.cjs   # process-tree RSS sampler (Linux/macOS ps)
```

Use GitHub Actions **Build preflight** or **Vercel cron config** workflows on PRs.

## Peak memory (prior evidence)

See [build-memory-investigation-2026-11-19.md](./build-memory-investigation-2026-11-19.md). Isolated builds peaked **~3.0–3.1 GiB** aggregate RSS. Vercel **Enhanced (16 GB)** correlated with success when **Standard (8 GB)** OOM’d; do not upgrade machine tier without fresh profiling and owner approval.

## Compilation scope

| Area | In production compile? |
|------|-------------------------|
| `src/app`, `src/components`, `src/lib` | Yes |
| `e2e/` | No (`tsconfig` exclude) |
| `docs/**` screenshots, `scripts/**` tests | No (not imported by app routes) |
| Playwright artifacts under `docs/` | No |

No `.vercelignore` required for screenshot PNGs; they are not Next.js routes.

## Largest bundles (spot-check after build)

Run `npm run build` once, then inspect `.next/analyze` if bundle analyzer enabled, or Vercel build output First Load JS lines for routes >150 kB. Prior builds list **middleware ~32 kB** and per-route JS; worship/community routes are among the heavier client surfaces. Re-profile after large feature merges.

## Server-only imports

- `firebase-admin` in `serverExternalPackages` (`next.config.ts`)
- Prisma client generated at `postinstall`; migrate on Vercel production/staging guards only

## Static generation

Fasting booklet and marketing routes use SSG where `generateStaticParams` exists; member app routes are largely dynamic (`ƒ`).

## Do not

- Disable TypeScript or ESLint on build to force deploy
- Trigger multiple concurrent Vercel production builds while investigating
- Purchase Enhanced Build Machine without profiling + approval