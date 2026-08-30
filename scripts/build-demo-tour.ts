import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import type { Tour, TourEvent } from "../shared/types.ts";
import { buildTour } from "../server/tour.ts";
import { parseRepoInput } from "../server/github.ts";

/**
 * Bakes a tour into public/tours/ so the deployed build can serve it with no
 * server and no API keys. Run this locally, with your keys set, for each
 * repository you want in the demo:
 *
 *   npm run demo:add pallets/flask
 *
 * The generated files are committed, which is the point — the static demo has
 * no way to call GitHub or Claude at runtime.
 */

const OUT = path.resolve(process.cwd(), "public", "tours");

function slugFor(owner: string, name: string) {
  return `${owner}__${name}`.toLowerCase().replace(/[^a-z0-9_.-]/g, "_");
}

async function rebuildIndex() {
  const files = (await fs.readdir(OUT)).filter(
    (f) => f.endsWith(".json") && f !== "index.json",
  );

  const entries = [];
  for (const file of files) {
    const tour = JSON.parse(
      await fs.readFile(path.join(OUT, file), "utf8"),
    ) as Tour;

    entries.push({
      slug: `${tour.repo.owner}/${tour.repo.name}`,
      file,
      owner: tour.repo.owner,
      name: tour.repo.name,
      description: tour.repo.description,
      stars: tour.repo.stars,
      language: tour.repo.language,
      milestones: tour.milestones.length,
      offlineLessons: tour.offlineLessons,
    });
  }

  entries.sort((a, b) => b.stars - a.stars);
  await fs.writeFile(
    path.join(OUT, "index.json"),
    JSON.stringify(entries, null, 2),
    "utf8",
  );

  return entries;
}

const input = process.argv[2];

if (!input) {
  console.error(
    "\n  usage: npm run demo:add <owner/repo>\n" +
      "  example: npm run demo:add pallets/flask\n",
  );
  process.exit(1);
}

if (!process.env.ANTHROPIC_API_KEY) {
  console.error(
    "\n  Refusing to bake a demo tour without ANTHROPIC_API_KEY.\n" +
      "  The offline writer only counts lines — it would ship a tour that\n" +
      "  cannot explain anything, which is worse than shipping none.\n",
  );
  process.exit(1);
}

const { owner, name } = parseRepoInput(input);
await fs.mkdir(OUT, { recursive: true });

console.log(`\n  building ${owner}/${name} …\n`);

const tour = await buildTour(input, (event: TourEvent) => {
  if (event.type === "stage") {
    console.log(`  · ${event.label}${event.detail ? ` — ${event.detail}` : ""}`);
  } else if (event.type === "error") {
    console.error(`\n  failed: ${event.message}`);
    if (event.hint) console.error(`  ${event.hint}`);
    process.exit(1);
  }
});

const file = `${slugFor(tour.repo.owner, tour.repo.name)}.json`;
await fs.writeFile(
  path.join(OUT, file),
  JSON.stringify(tour, null, 2),
  "utf8",
);

const entries = await rebuildIndex();

console.log(`\n  wrote public/tours/${file}`);
console.log(`  demo now has ${entries.length} tour${entries.length === 1 ? "" : "s"}:`);
for (const e of entries) console.log(`    ${e.slug} (${e.milestones} milestones)`);
console.log("\n  commit public/tours/ and deploy.\n");
