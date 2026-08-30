import fs from "node:fs/promises";
import path from "node:path";
import type { Tour } from "../shared/types.ts";

const DIR = path.resolve(process.cwd(), ".cache");

function keyFor(owner: string, name: string) {
  return path.join(DIR, `${owner}__${name}`.toLowerCase().replace(/[^a-z0-9_.-]/g, "_") + ".json");
}

export async function readTour(owner: string, name: string): Promise<Tour | null> {
  try {
    const raw = await fs.readFile(keyFor(owner, name), "utf8");
    return JSON.parse(raw) as Tour;
  } catch {
    return null;
  }
}

export async function writeTour(tour: Tour): Promise<void> {
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(
    keyFor(tour.repo.owner, tour.repo.name),
    JSON.stringify(tour, null, 2),
    "utf8",
  );
}

export async function listCached(): Promise<{ owner: string; name: string; stars: number }[]> {
  try {
    const files = await fs.readdir(DIR);
    const tours = await Promise.all(
      files
        .filter((f) => f.endsWith(".json"))
        .map(async (f) => {
          try {
            const t = JSON.parse(await fs.readFile(path.join(DIR, f), "utf8")) as Tour;
            return { owner: t.repo.owner, name: t.repo.name, stars: t.repo.stars };
          } catch {
            return null;
          }
        }),
    );
    return tours.filter((t): t is { owner: string; name: string; stars: number } => !!t);
  } catch {
    return [];
  }
}
