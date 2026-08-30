import type { Tour, TourEvent } from "../../shared/types";

/**
 * The app runs in one of two modes.
 *
 * "live"   — the Express service is reachable, so any public repository can be
 *            toured on demand.
 * "static" — no backend (a GitHub Pages / Vercel deploy of dist/). Tours are
 *            read from public/tours/, baked ahead of time by `npm run demo:add`.
 *            No API keys exist in this mode and none are needed.
 */
export type Mode = "live" | "static";

export interface DemoEntry {
  slug: string;
  file: string;
  owner: string;
  name: string;
  description: string | null;
  stars: number;
  language: string | null;
  milestones: number;
  offlineLessons: boolean;
}

/** Relative so the build works under a project path like /Repo-Time-Machine/. */
const toursUrl = (file: string) => `${import.meta.env.BASE_URL}tours/${file}`;

let demoIndex: DemoEntry[] | null = null;

async function loadDemoIndex(): Promise<DemoEntry[]> {
  if (demoIndex) return demoIndex;
  try {
    const res = await fetch(toursUrl("index.json"));
    if (!res.ok) return (demoIndex = []);
    const data = (await res.json()) as DemoEntry[];
    return (demoIndex = Array.isArray(data) ? data : []);
  } catch {
    return (demoIndex = []);
  }
}

/**
 * A static host answers /api/health with its 404 page, not JSON, so parsing is
 * the check — a 200 alone would wrongly look like a live service.
 */
export async function detectMode(): Promise<Mode> {
  try {
    const res = await fetch("/api/health");
    if (!res.ok) return "static";
    const body = (await res.json()) as { ok?: boolean };
    return body?.ok ? "live" : "static";
  } catch {
    return "static";
  }
}

export interface BuildHandlers {
  onStage: (stage: { key: string; label: string; detail?: string }) => void;
  onDone: (tour: Tour) => void;
  onError: (message: string, hint?: string) => void;
}

/** Opens the SSE stream and replays server progress. */
function buildLive(
  repo: string,
  handlers: BuildHandlers,
  refresh: boolean,
): () => void {
  const url = `/api/tour/stream?repo=${encodeURIComponent(repo)}${refresh ? "&refresh=1" : ""}`;
  const source = new EventSource(url);
  let settled = false;

  source.onmessage = (event) => {
    let payload: TourEvent;
    try {
      payload = JSON.parse(event.data) as TourEvent;
    } catch {
      return;
    }

    if (payload.type === "stage") {
      handlers.onStage(payload);
    } else if (payload.type === "done") {
      settled = true;
      source.close();
      handlers.onDone(payload.tour);
    } else if (payload.type === "error") {
      settled = true;
      source.close();
      handlers.onError(payload.message, payload.hint);
    }
  };

  source.onerror = () => {
    if (settled) return;
    settled = true;
    source.close();
    handlers.onError(
      "Lost the connection to the local service.",
      "Is it running? Start both processes with npm run dev.",
    );
  };

  return () => {
    settled = true;
    source.close();
  };
}

/** Reads a baked tour. There is nothing to stream, so stages are just labels. */
function buildStatic(repo: string, handlers: BuildHandlers): () => void {
  let cancelled = false;
  const slug = repo.replace(/^.*github\.com[/:]/i, "").replace(/\.git$|\/+$/g, "");

  void (async () => {
    const index = await loadDemoIndex();
    if (cancelled) return;

    const entry = index.find(
      (e) => e.slug.toLowerCase() === slug.toLowerCase(),
    );

    if (!entry) {
      handlers.onError(
        `This is a static demo, and ${slug} is not one of its pre-built tours.`,
        index.length
          ? `Available here: ${index.map((e) => e.slug).join(", ")}. To tour any repository, clone the repo and run it locally with your own API keys.`
          : "Clone the repo and run it locally with your own API keys to tour any repository.",
      );
      return;
    }

    handlers.onStage({
      key: "cache",
      label: "Loading a pre-built tour",
      detail: entry.slug,
    });

    try {
      const res = await fetch(toursUrl(entry.file));
      if (!res.ok) throw new Error(String(res.status));
      const tour = (await res.json()) as Tour;
      if (!cancelled) handlers.onDone(tour);
    } catch {
      if (!cancelled) {
        handlers.onError(
          `Could not load the pre-built tour for ${entry.slug}.`,
          "The deployment may be missing its public/tours files.",
        );
      }
    }
  })();

  return () => {
    cancelled = true;
  };
}

/** Returns an abort function so navigating away cancels the request. */
export function buildTour(
  repo: string,
  handlers: BuildHandlers,
  refresh = false,
  mode: Mode = "live",
): () => void {
  return mode === "static"
    ? buildStatic(repo, handlers)
    : buildLive(repo, handlers, refresh);
}

export interface CachedRepo {
  owner: string;
  name: string;
  stars: number;
}

/** What the landing page offers: cached tours live, baked tours static. */
export async function fetchCached(mode: Mode): Promise<CachedRepo[]> {
  if (mode === "static") {
    const index = await loadDemoIndex();
    return index.map((e) => ({
      owner: e.owner,
      name: e.name,
      stars: e.stars,
    }));
  }

  try {
    const res = await fetch("/api/cached");
    if (!res.ok) return [];
    return (await res.json()) as CachedRepo[];
  } catch {
    return [];
  }
}
