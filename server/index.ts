import "dotenv/config";
import express from "express";
import cors from "cors";
import type { TourEvent } from "../shared/types.ts";
import { GitHubError, parseRepoInput } from "./github.ts";
import { buildTour } from "./tour.ts";
import { listCached, readTour } from "./cache.ts";

const app = express();
app.use(cors());
app.use(express.json());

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
