import type { Tour, TourEvent } from "../../shared/types";

export interface BuildHandlers {
  onStage: (stage: { key: string; label: string; detail?: string }) => void;
  onDone: (tour: Tour) => void;
  onError: (message: string, hint?: string) => void;
}

/**
 * Opens the SSE stream and replays server progress. Returns an abort function
 * so a navigation away cancels the request.
 */
export function buildTour(
  repo: string,
  handlers: BuildHandlers,
  refresh = false,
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

export interface CachedRepo {
  owner: string;
  name: string;
  stars: number;
}

export async function fetchCached(): Promise<CachedRepo[]> {
  try {
    const res = await fetch("/api/cached");
    if (!res.ok) return [];
    return (await res.json()) as CachedRepo[];
  } catch {
    return [];
  }
}
