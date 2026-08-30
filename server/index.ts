import "dotenv/config";
import express from "express";
import cors from "cors";
import type { Milestone, Tour, TourEvent } from "../shared/types.ts";
import {
  GitHubError,
  fetchCommit,
  fetchRepo,
  fetchStructure,
  mapLimit,
  parseRepoInput,
  sampleHistory,
} from "./github.ts";
import { bucketed, scoreDiff, scoreMessage, type Scored } from "./milestones.ts";
import { writeLessons } from "./lessons.ts";
import { listCached, readTour, writeTour } from "./cache.ts";

const app = express();
app.use(cors());
app.use(express.json());

const TARGET_MILESTONES = 10;
const MAX_DETAIL_FETCHES = 22;

/** Builds a tour, reporting progress through `emit`. */
async function buildTour(
  input: string,
  emit: (event: TourEvent) => void,
): Promise<Tour> {
  const { owner, name } = parseRepoInput(input);

  emit({ type: "stage", key: "repo", label: "Locating repository", detail: `${owner}/${name}` });
  const repo = await fetchRepo(owner, name);

  emit({
    type: "stage",
    key: "structure",
    label: "Reading the repository as it stands",
    detail: "file tree and README, for the orientation",
  });
  const structure = await fetchStructure(repo.owner, repo.name, repo.defaultBranch);

  emit({
    type: "stage",
    key: "history",
    label: "Sampling commit history",
    detail: "reading across the repo's whole lifetime, not just recent work",
  });
  const raw = await sampleHistory(repo.owner, repo.name, 8, (done, total) => {
    emit({
      type: "stage",
      key: "history",
      label: "Sampling commit history",
      detail: `page ${done} of ${total}`,
    });
  });

  emit({
    type: "stage",
    key: "rank",
    label: "Ranking commits by message",
    detail: `${raw.length.toLocaleString()} commits scanned`,
  });

  const scored = raw.map(scoreMessage);
  const first = scored[0];

  // Take the strongest few from each era so the tour spans the whole history.
  const eras = bucketed(scored.slice(1), TARGET_MILESTONES - 1, (a, b) => b.score - a.score);
  const candidates: Scored[] = [first];
  const perEra = Math.max(1, Math.floor(MAX_DETAIL_FETCHES / Math.max(1, eras.length)));
  for (const era of eras) {
    candidates.push(...era.filter((c) => c.score > -20).slice(0, perEra));
  }

  const shortlist = candidates.slice(0, MAX_DETAIL_FETCHES);
  emit({
    type: "stage",
    key: "diffs",
    label: "Reading diffs",
    detail: `${shortlist.length} candidates`,
  });

  let fetched = 0;
  const detailed = await mapLimit(shortlist, 5, async (commit) => {
    try {
      const detail = await fetchCommit(repo.owner, repo.name, commit.sha);
      const result = scoreDiff(commit, detail);
      emit({
        type: "stage",
        key: "diffs",
        label: "Reading diffs",
        detail: `${++fetched} of ${shortlist.length}`,
      });
      return {
        commit,
        ...result,
        additions: detail.additions,
        deletions: detail.deletions,
        filesChanged: detail.files.length,
      };
    } catch {
      return null;
    }
  });

  const usable = detailed.filter((d): d is NonNullable<typeof d> => d !== null);
  if (usable.length === 0) {
    throw new GitHubError(
      "Couldn't read any diffs for this repository.",
      "It may be empty, or GitHub may be throttling this run.",
    );
  }

  // One winner per era, chronological. The first commit always earns its slot.
  usable.sort(
    (a, b) => new Date(a.commit.date).getTime() - new Date(b.commit.date).getTime(),
  );
  const chosen: typeof usable = [];
  const rest = usable.filter((u) => u.commit.sha !== first.sha);
  const firstEntry = usable.find((u) => u.commit.sha === first.sha);
  if (firstEntry) chosen.push(firstEntry);

  const slots = TARGET_MILESTONES - chosen.length;
  for (const era of bucketed(rest, slots, (a, b) => b.score - a.score)) {
    if (era[0]) chosen.push(era[0]);
  }
  chosen.sort(
    (a, b) => new Date(a.commit.date).getTime() - new Date(b.commit.date).getTime(),
  );

  const skeleton: Milestone[] = chosen.map((c) => ({
    sha: c.commit.sha,
    shortSha: c.commit.sha.slice(0, 7),
    message: c.commit.message,
    subject: c.commit.subject,
    author: c.commit.author,
    authorAvatar: c.commit.authorAvatar,
    date: c.commit.date,
    htmlUrl: c.commit.htmlUrl,
    additions: c.additions,
    deletions: c.deletions,
    filesChanged: c.filesChanged,
    files: c.files,
    signals: c.signals,
    score: Math.round(c.score),
    lesson: {
      title: "",
      whatChanged: "",
      whyItMattered: "",
      readNext: [],
      concepts: [],
    },
  }));

  emit({
    type: "stage",
    key: "write",
    label: "Writing the lessons",
    detail: process.env.ANTHROPIC_API_KEY
      ? `Claude is reading ${skeleton.length} diffs`
      : "no ANTHROPIC_API_KEY — using the offline writer",
  });

  const written = await writeLessons(repo, skeleton, structure);
  for (const m of skeleton) {
    m.lesson = written.lessons.get(m.sha) ?? m.lesson;
  }

  const tour: Tour = {
    repo,
    orientation: written.orientation,
    structure,
    arc: written.arc,
    milestones: skeleton,
    generatedAt: new Date().toISOString(),
    offlineLessons: written.offline,
    commitsScanned: raw.length,
  };

  await writeTour(tour);
  return tour;
}

/** Streaming build, so the loading screen shows real work rather than a spinner. */
app.get("/api/tour/stream", async (req, res) => {
  const input = String(req.query.repo ?? "");
  const refresh = req.query.refresh === "1";

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });

  const emit = (event: TourEvent) => {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  try {
    if (!refresh) {
      const { owner, name } = parseRepoInput(input);
      const cached = await readTour(owner, name);
      if (cached) {
        emit({ type: "stage", key: "cache", label: "Found a cached tour", detail: `${owner}/${name}` });
        emit({ type: "done", tour: cached });
        return res.end();
      }
    }

    const tour = await buildTour(input, emit);
    emit({ type: "done", tour });
  } catch (err) {
    const e = err as GitHubError;
    console.error("[tour]", e);
    emit({
      type: "error",
      message: e.message || "Something went wrong building this tour.",
      hint: e instanceof GitHubError ? e.hint : undefined,
    });
  } finally {
    res.end();
  }
});

app.get("/api/cached", async (_req, res) => {
  res.json(await listCached());
});

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    anthropic: !!process.env.ANTHROPIC_API_KEY,
    github: !!process.env.GITHUB_TOKEN,
  });
});

// Deliberately not PORT: dev harnesses set PORT for the web process, and the
// API must not fight Vite for it.
const port = Number(process.env.API_PORT ?? 8787);
app.listen(port, () => {
  console.log(`\n  repo timemachine service  →  http://localhost:${port}`);
  console.log(`  anthropic key: ${process.env.ANTHROPIC_API_KEY ? "set" : "missing (offline lessons)"}`);
  console.log(`  github token:  ${process.env.GITHUB_TOKEN ? "set" : "missing (60 req/hour)"}\n`);
});
