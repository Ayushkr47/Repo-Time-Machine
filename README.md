# Repo Time Machine

Paste a GitHub URL, get a guided tour of how that codebase was actually built.

A new contributor opens a repository and sees four hundred files with no entry
point. But the repository already contains its own curriculum: the commit
history. This walks that history, picks the ~10 commits where real architecture
appeared — the first route, the first auth, the big refactor — and turns each
one into a lesson: what changed, why it mattered, what to read next. You learn
the codebase in the order it was written instead of alphabetically.

## Running it

```bash
npm install
```

Copy `.env.example` to `.env` and fill in what you have:

```bash
cp .env.example .env
```

| Variable | Needed? | What happens without it |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | For written lessons | Falls back to a rule-based writer that describes each diff mechanically. The tour still builds and renders. |
| `GITHUB_TOKEN` | Strongly recommended | Unauthenticated GitHub allows 60 requests/hour and one tour costs about 34. A classic token with **no scopes** (public data only) raises it to 5,000/hour. |
| `API_PORT` | No | Defaults to 8787. |

Then:

```bash
npm run dev
```

That starts both processes — the Express service on 8787 and Vite on 5173 —
and opens at <http://localhost:5173>. Vite proxies `/api` to the service, so
neither key is ever exposed to the browser.

## How it works

```
GitHub REST  →  read the repo as it stands (tree + README)
             →  sample history  →  score by message  →  read diffs
             →  score by files  →  Claude writes the tour  →  cache to JSON
```

**Orientation first.** A timeline of decisions means nothing to someone who
does not yet know what the project is, so before the history the tour answers
three things: what this is, how it is organised today, and which two or three
files to open first. That comes from the current file tree and the README,
which is also why `startHere` points at real paths rather than guesses.

**Sampling.** Listing commits newest-first only ever reaches the last few
hundred, and most turning points happen in year one. So the picker reads the
`Link` header to find how many pages of history exist, then samples pages
evenly across the whole lifetime plus the very last page, which holds the
first commit.

**Two-pass scoring.** Message scoring is free — commits arrive in bulk — so
every sampled commit gets ranked on intent first: refactors, migrations, auth,
routing, data layers and extension points score up; merges, dependency bumps,
typo fixes and docs-only commits score themselves out. Only the survivors get
a diff fetched, because that costs one API request each. The second pass adds
what the diff shows: new source files, newly created directories, breadth
across directories, and whether the churn sits in the readable range between a
one-line tweak and a vendored dump.

**Spread.** Winners are chosen one per era rather than by raw score, so the
tour spans the repository's whole life instead of clustering in its first busy
month. The first commit always keeps its slot.

**Writing.** The file tree, the README and all ten diffs go to Claude
(`claude-opus-5`) in a single structured-output request, which returns the
orientation, one lesson per commit, and a paragraph on the arc of the whole
history. The prompt holds it to what the diff actually
shows, since a confident invented explanation is worse than none.

**Cache.** Finished tours are written to `.cache/<owner>__<repo>.json` and
served from there on the next visit. `rebuild ↻` in the tour header forces a
fresh run.

## The interface

Light, paper-toned, and built on a 3D stage throughout — a receding grid floor,
commit cards that swing out of depth as you scroll, a coverflow strip of the
whole tour, index-tab navigation that pushes toward you as it becomes current,
and tab panels that rotate through 3D space when switched. All CSS transforms,
no 3D library.

Navigation:

- `j` / `↓` — next milestone
- `k` / `↑` — previous milestone
- `Home` / `End` — first and last
- Click any card in the coverflow strip or the timeline rail

Everything collapses to a single column below `lg`, and the whole 3D layer
respects `prefers-reduced-motion`.

## Layout

```
server/
  index.ts        Express + the SSE progress stream
  github.ts       REST client, sampling, rate-limit handling
  milestones.ts   the scoring rules — the interesting part
  lessons.ts      Claude request + the offline fallback writer
  cache.ts        JSON tour cache
src/
  components/     Landing, Building, TourView, Coverflow, Rail, Milestone, Diff
  hooks/use3d.ts  tilt, reveal, scroll and active-section tracking
shared/types.ts   the contract between the two halves
```

## Scope

Public repositories only, no login. That was deliberate: an auth system would
have eaten a day and added nothing a reader can see.

Without an `ANTHROPIC_API_KEY` the tour still builds, but understand what you
are looking at: the offline writer only counts lines and repeats the picker's
own scoring reasons. It quotes the README and reports the tree, so the
orientation stays truthful, but it cannot explain why any commit mattered. The
tour banners itself as offline when this happens. Cached tours are gitignored.
