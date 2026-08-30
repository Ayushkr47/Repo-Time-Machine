# Repo Time Machine

**Learn a codebase in the order it was written.** Paste a GitHub URL and get a
guided tour of the ~10 commits where the architecture actually appeared — each
one turned into a lesson: what changed, why it mattered, what to read next.

<!-- SCREENSHOTS — uncomment once the files exist, or GitHub shows broken
     images on the front page. See docs/README.md for what to capture.

![The tour running on a real repository](docs/tour.png)

<p align="center">
  <img src="docs/landing.png" width="49%" alt="Landing page" />
  <img src="docs/milestone.png" width="49%" alt="A single milestone lesson" />
</p>

     LIVE DEMO — add the URL once deployed:
> **Live demo:** https://ayushkr47.github.io/Repo-Time-Machine/
-->

> ⚠️ **Screenshots and a live demo link belong here.** See `docs/README.md`
> for what to capture, and "Deploying the static demo" below for the URL.

---

A new contributor opens a repository and sees four hundred files with no entry
point. But the repository already contains its own curriculum: the commit
history. Repo Time Machine walks that history, finds the commits that changed
the *shape* of the codebase rather than its contents, and teaches them in
order.

- **Orients you first** — what the project is, how it is organised today, and
  which two or three files to open, before any history.
- **Finds the turning points** — first route, first auth, the big refactor —
  by scoring commit intent and diff shape, not recency.
- **Explains each one** — Claude reads the real diff and writes the lesson.
- **Shows the evidence** — every lesson sits beside the actual diff and a file
  map, so you can check the claim.

---

## Quick start

```bash
npm install
cp .env.example .env
npm run dev
```

Opens at <http://localhost:5173>. Two processes start: the Express service on
8787 and Vite on 5173, with `/api` proxied to the service so neither key is
ever exposed to the browser.

| Variable | Needed? | Without it |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | For real lessons | Falls back to a writer that only counts lines and repeats the picker's scoring reasons. The tour builds, and banners itself as offline. |
| `GITHUB_TOKEN` | Strongly recommended | Unauthenticated GitHub allows 60 requests/hour; one tour costs about 34. A classic token with **no scopes** raises it to 5,000/hour. |
| `API_PORT` | No | Defaults to 8787. |

## How it works

```
GitHub REST  →  read the repo as it stands (tree + README)
             →  sample history  →  score by message  →  read diffs
             →  score by files  →  Claude writes the tour  →  cache to JSON
```

**Orientation first.** A timeline of decisions means nothing to someone who
does not yet know what the project is. The current file tree and README go to
Claude alongside the diffs, which is why "start here" points at real paths.

**Sampling, not paging.** Listing commits newest-first only ever reaches the
last few hundred, and most turning points happen in year one. The picker reads
the `Link` header to count pages of history, then samples evenly across the
whole lifetime plus the last page, which holds the first commit.

**Two-pass scoring.** Message scoring is free, since commits arrive in bulk —
so intent is ranked first: refactors, migrations, auth, routing, data layers
and extension points score up; merges, dependency bumps and typo fixes score
themselves out. Only survivors get a diff fetched, because that costs one
request each. The second pass adds what the diff shows: new source files, newly
created directories, breadth, and whether churn sits in the readable range
between a one-line tweak and a vendored dump.

**Spread.** Winners are chosen one per era rather than by raw score, so a tour
spans the repository's whole life instead of clustering in its first busy
month. The first commit always keeps its slot.

**Writing.** Tree, README and ten diffs go to Claude (`claude-opus-5`) in a
single structured-output request returning the orientation, one lesson per
commit, and the arc of the whole history. The prompt holds it to what the diff
actually shows — a confident invented explanation is worse than none.

## The interface

Light, paper-toned, and built on a CSS 3D stage throughout: a receding grid
floor, a coverflow strip of the whole tour, index-tab navigation that pushes
toward you as it becomes current, sections that swing out of depth on scroll,
and tab panels that rotate through 3D space when switched. No 3D library.

| Key | Action |
| --- | --- |
| `j` / `↓` | Next milestone |
| `k` / `↑` | Previous milestone |
| `Home` / `End` | First / last |

Collapses to one column below `lg`, and the whole 3D layer respects
`prefers-reduced-motion`.

## Deploying the static demo

The app runs in two modes. **Live** talks to the Express service and can tour
any public repository. **Static** has no backend at all — it reads tours baked
ahead of time into `public/tours/`, so it needs no API keys and cannot be rate
limited. The app detects which mode it is in at startup.

Bake a tour for each repository you want in the demo, with your keys set:

```bash
npm run demo:add pallets/flask
```

That writes `public/tours/<owner>__<repo>.json` and regenerates the index.
Commit those files — they *are* the demo. Then check it honestly:

```bash
npm run build && npm run preview
```

`preview` runs with the `/api` proxy disabled on purpose, so it behaves like a
real static host rather than quietly reaching a service on your machine.

Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`
(enable Pages → Source: GitHub Actions). For Vercel or Netlify, build with
`npm run build` and publish `dist`. The build uses a relative base, so the same
output works at a domain root or under a project path.

## Layout

```
server/
  index.ts        Express + the SSE progress stream
  tour.ts         the pipeline, shared by the server and the CLI
  github.ts       REST client, sampling, rate-limit handling
  milestones.ts   the scoring rules — the interesting part
  lessons.ts      Claude request + the offline fallback writer
  cache.ts        JSON tour cache
scripts/
  build-demo-tour.ts   bakes a tour into public/tours/ for static deploys
src/
  components/     Landing, Building, TourView, Coverflow, Rail, Milestone, Diff
  hooks/use3d.ts  tilt, reveal, scroll and active-section tracking
  lib/api.ts      live vs. static mode
shared/types.ts   the contract between the two halves
```

## Scope

Public repositories only, no login. Deliberate: an auth system would have eaten
a day and added nothing a reader can see.
