# Portfolio

A high-performance, accessible portfolio site built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS v4**, and **GSAP** — statically exported for **GitHub Pages**.

**v3** adds an interactive 3D tour at the site root: walk BYTE, a small service robot, down a sci-fi corridor whose
displays are the portfolio (About → Experience → Tech Stack → Projects → Contact portal). It is built with
**React Three Fiber** and reads the same published content as the classic page, which now lives at `/classic/`.

## The 3D tour

| Input | Keyboard | Touch | Gamepad |
|-------|----------|-------|---------|
| Move | `WASD` / arrows | Left stick | Left stick |
| Jump (hold to hover) | `Space` | Jump button | A |
| Boost | `Shift` | Hold Boost | RB / RT |
| Inspect / close | `E` or `Enter` / `Esc` | Tap the prompt | X / B |
| Fast travel | Click a section in the progress bar | Tap it | — |
| Start | `Enter` | Start button | A / Start |

- **Content-driven.** Stations, racks, booths, metrics and trivia are generated from `PortfolioContent`
  (`src/components/game/level/`), so studio edits appear in the corridor too. Only the game's own voice
  (headline, identity tags, specialisations) lives in `src/components/game/config/gameCopy.ts`.
- **One small model file.** The robot and props are scripted in `assets/models/` and built into a single
  same-origin `kit.glb` (see [docs/3d-assets.md](docs/3d-assets.md)). The corridor, textures and sounds are
  procedural (canvas, shaders, Web Audio), so the CSP needs no new origins.
- **Readable and accessible.** In-world displays are signage; inspecting opens a real DOM dialog (focus-trapped,
  `Esc` to close). Section changes and prompts are announced to screen readers. "Skip to classic portfolio view"
  is the first focusable element; the choice is remembered, and no-WebGL browsers are offered the classic page.
- **Reduced motion** cuts camera easing, shake and bobbing; **quality** steps down automatically when the frame rate is
  low: first the resolution, then a battery-saver preset (no bloom, fewer lights). A choice made in the settings
  dialog is remembered.

```
src/components/game/
├── level/     # Pure layout, trivia and derived stats (unit-tested)
├── state/     # zustand store (HUD state), per-frame runtime, keyboard input
├── world/     # R3F scene: corridor, robot, player, camera rig, stations, pickups
├── hud/       # Boot screen, HUD, inspect dialog and panels, touch controls
└── audio/     # Synthesised sound effects and ambience
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router, static export) |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS v4 (CSS-first config) |
| Animation | GSAP + `@gsap/react` (useGSAP) |
| Content/Auth/API | Supabase Postgres, Auth, Edge Functions |
| Resume | `@react-pdf/renderer` |
| Deploy | GitHub Actions → GitHub Pages |

## Getting Started

```bash
npm install
npm run dev            # http://localhost:3000
npm run build          # Produces out/, then applies the CSP to every page
npm run lint           # ESLint
npm run typecheck      # tsc --noEmit
npm test               # Vitest
npm run models         # Rebuilds kit.glb from assets/models (needs Sculta)
npm run verify:content # Fails if the published snapshot no longer fits the schema
npm run resume:pdf -- resume.pdf
```

Database policy tests run against a local Supabase (requires Docker):

```bash
supabase db start && supabase test db
```

## Project Structure

```
src/
├── app/              # App Router (layout, page, globals, /admin)
├── components/
│   ├── admin/        # Content studio (auth, MFA gate, editor)
│   ├── resume/       # React-PDF document and generation
│   ├── sections/     # Hero, About, Experience, Projects, Contact
│   └── ui/           # Button, Navbar, Footer, SectionHeading, Chatbot
├── content/          # portfolio.ts — the versioned content schema and fallback
└── lib/
    ├── animation/    # GSAP tokens, reduced-motion hook, magnetic cursor
    ├── seo/          # Metadata and the content security policy
    ├── supabase/     # Browser client, MFA helpers, generated types
    ├── content.ts    # Published-snapshot reads and the schema-drift error
    └── site.ts       # Deployment identity (base path, origin, repository)

supabase/
├── functions/        # recruiter-chat, trigger-rebuild, import-github-projects
├── migrations/       # Schema, RLS policies, and the SECURITY DEFINER writes
└── tests/            # pgTAP policy tests (the authorization boundary)
```

`src/lib/site.ts` and `supabase/functions/_shared/config.ts` hold the same
deployment identity for the two runtimes. The Supabase bundler only ships what
lives under `supabase/functions/`, so the functions read it from their own
environment instead of importing it.

## Content management

The public portfolio, generated PDF, and recruiter assistant share the versioned `PortfolioContent` contract in `src/content/portfolio.ts`. The bundled content is a build-time and outage fallback. Routine changes are made at `/Portfolio/admin/`, where the owner can edit, preview, save a draft, publish, restore revisions, and import GitHub projects.

Copy `.env.example` to `.env.local` for local development. Full provisioning, recovery, exports, secret rotation, and rollback instructions are in [`docs/content-operations.md`](docs/content-operations.md).

## Deployment

Push to `v3` to trigger `.github/workflows/deploy-v3.yml`, which publishes the `v2` site at the root and this
branch's tour under `/v3/` (`NEXT_PUBLIC_BASE_PATH=/Portfolio/v3`). A later `v2` deploy replaces the whole Pages
site, including `/v3/`.

Push to `v2` to trigger `.github/workflows/deploy.yml`. It runs the database
policy tests in parallel with lint, typecheck, unit tests, published-content
verification, and the build; both must pass before deploy. Publishing content
updates visitors immediately and requests a background rebuild so static
metadata and the outage fallback stay current.

Renaming the repository means changing `GITHUB_REPO` in `src/lib/site.ts` and
setting `GITHUB_REPO` as a function secret — nothing else hardcodes it.

## Guardrails Checklist

**Quality**
- [x] `npm ci` in CI
- [x] `lint`, `typecheck`, `build` on every push
- [x] No animation without scoped cleanup (`useGSAP` / context)

**Security**
- [x] Dependabot enabled
- [x] No secrets in repo
- [x] No third-party scripts; all assets are same-origin (fonts are self-hosted)
- [x] Content security policy applied to every page at build time
- [x] Gemini and GitHub credentials remain server-side
- [x] Owner writes require MFA and database authorization
- [x] RLS and MFA policies are tested in CI, not only by hand
- [x] Only `recruiter-chat` holds a service-role key; owner functions act as the caller
- [x] Content is schema-validated on read, on write, and in the database
- [x] External links use `rel="noopener noreferrer"`
- [ ] `frame-ancestors` — unavailable: GitHub Pages cannot set response headers,
      and a `<meta>` CSP ignores that directive. Clickjacking is unmitigated.
- [ ] `script-src` uses `'unsafe-inline'` — a static export has no nonce to use
      instead, so injected inline script is not blocked by the policy.

**UX**
- [x] Reduced motion supported
- [x] Keyboard navigation works
- [x] Skip-to-content link
- [x] Mobile responsive

## License

MIT
