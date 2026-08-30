import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type {
  Lesson,
  Milestone,
  Orientation,
  RepoMeta,
  RepoStructure,
} from "../shared/types.ts";

const MODEL = "claude-opus-5";

const LessonSchema = z.object({
  sha: z.string(),
  title: z.string(),
  whatChanged: z.string(),
  whyItMattered: z.string(),
  readNext: z.array(z.object({ path: z.string(), reason: z.string() })),
  concepts: z.array(z.string()),
});

const TourSchema = z.object({
  orientation: z.object({
    whatItIs: z.string(),
    howItsOrganised: z.string(),
    startHere: z.array(z.object({ path: z.string(), reason: z.string() })),
  }),
  arc: z.string(),
  lessons: z.array(LessonSchema),
});

const SYSTEM = `You write short lessons that teach a newcomer a codebase through its own commit history.

Your reader is a competent programmer who has never opened this repository. They are reading commits in chronological order. Each lesson must leave them able to open the codebase and know where they are.

Before the history, you orient the reader. A timeline of decisions is useless to someone who doesn't yet know what the thing is.

Orientation rules:
- "whatItIs": 2-3 sentences answering "what is this project and what does it do". Concrete and specific — what problem it solves, who runs it, what it produces. Use the README and the file tree. Never write a generic sentence that would fit any repository.
- "howItsOrganised": 2-3 sentences on the actual shape of the codebase today. Name the real top-level directories from the tree and say what each is responsible for and how they relate.
- "startHere": 2-4 real paths from the file tree, each with a one-clause reason. Prefer the entry point, the core abstraction, and the place most work happens.

Lesson rules:
- Write about what the diff actually shows. Never invent a file, function, or motive that isn't in the evidence you were given.
- "whatChanged": 2-3 sentences, concrete and mechanical. Name the real files and the real constructs. A reader should be able to predict the diff from your description.
- "whyItMattered": 2-3 sentences on what this unlocked or constrained. Connect it to what a reader will still see in the codebase today. This is the sentence that earns the lesson its place.
- "title": 4-8 words, a plain statement of the architectural move (e.g. "Requests get their own thread pool"). Not a restatement of the commit message. No colons, no gerund-heavy filler, no marketing.
- "readNext": 1-3 real paths taken from THIS commit's file list, each with a one-clause reason.
- "concepts": 2-4 lowercase noun phrases naming transferable ideas ("connection pooling", "dependency inversion").
- "arc": one paragraph, 3-4 sentences, on the shape of the whole history — what kind of system this became and the two or three decisions that steered it.

Tone: a senior engineer walking a new hire through the code at a whiteboard. Direct, specific, unhurried. No hype, no "revolutionary", no "elegant", no exclamation marks, no emoji. If a commit is more mundane than its neighbours, say what it is plainly rather than inflating it.

Return one lesson per commit, in the order given, with the sha copied exactly.`;

function structureBlock(structure: RepoStructure | undefined): string {
  if (!structure) return "(file tree unavailable)";

  const tree = structure.top
    .map((e) =>
      e.kind === "dir"
        ? `  ${e.path.padEnd(28)} ${e.files} files`
        : `  ${e.path}`,
    )
    .join("\n");

  return `The repository as it stands today — ${structure.totalFiles.toLocaleString()} files${
    structure.truncated ? " (tree truncated by GitHub)" : ""
  }:
${tree}

README:
${structure.readmeExcerpt ?? "(no README found)"}`;
}

function evidence(
  repo: RepoMeta,
  milestones: Milestone[],
  structure: RepoStructure | undefined,
) {
  const parts = milestones.map((m, i) => {
    const files = m.files
      .map(
        (f) =>
          `  ${f.status.padEnd(8)} ${f.filename} (+${f.additions} -${f.deletions})`,
      )
      .join("\n");

    const patches = m.files
      .filter((f) => f.patch)
      .map(
        (f) =>
          `--- ${f.filename} ---\n${f.patch}${f.truncated ? "\n[diff truncated]" : ""}`,
      )
      .join("\n\n");

    return `### Commit ${i + 1} of ${milestones.length}
sha: ${m.sha}
date: ${m.date.slice(0, 10)}
author: ${m.author}
message:
${m.message.trim().slice(0, 900)}

files (${m.filesChanged} changed, +${m.additions} -${m.deletions}):
${files}

diff:
${patches || "(no textual diff available)"}`;
  });

  return `Repository: ${repo.owner}/${repo.name}
${repo.description ?? "(no description)"}
Primary language: ${repo.language ?? "unknown"}
First commit: ${milestones[0]?.date.slice(0, 10)}
Latest commit shown: ${milestones[milestones.length - 1]?.date.slice(0, 10)}

${structureBlock(structure)}

Below are ${milestones.length} commits selected as the turning points in this repository's history, oldest first. Write one lesson for each, and write the orientation from the tree and README above.

${parts.join("\n\n")}`;
}

export interface WrittenTour {
  orientation: Orientation;
  arc: string;
  lessons: Map<string, Lesson>;
  offline: boolean;
}

export async function writeLessons(
  repo: RepoMeta,
  milestones: Milestone[],
  structure: RepoStructure | undefined,
): Promise<WrittenTour> {
  if (!process.env.ANTHROPIC_API_KEY) {
    return { ...heuristicTour(repo, milestones, structure), offline: true };
  }

  const client = new Anthropic();

  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    system: SYSTEM,
    messages: [
      { role: "user", content: evidence(repo, milestones, structure) },
    ],
    output_format: betaZodOutputFormat(TourSchema),
  });

  const parsed = response.parsed_output;
  if (!parsed) {
    throw new Error("Claude returned a response that did not match the schema.");
  }

  const lessons = new Map<string, Lesson>();
  parsed.lessons.forEach((l, i) => {
    // Trust position over sha: the model occasionally normalises hashes.
    const sha = milestones[i]?.sha ?? l.sha;
    lessons.set(sha, {
      title: l.title,
      whatChanged: l.whatChanged,
      whyItMattered: l.whyItMattered,
      readNext: l.readNext.slice(0, 3),
      concepts: l.concepts.slice(0, 4),
    });
  });

  // Any commit the model skipped still needs a card.
  const fallback = heuristicTour(repo, milestones, structure);
  for (const m of milestones) {
    if (!lessons.has(m.sha)) lessons.set(m.sha, fallback.lessons.get(m.sha)!);
  }

  return {
    orientation: {
      whatItIs: parsed.orientation.whatItIs,
      howItsOrganised: parsed.orientation.howItsOrganised,
      startHere: parsed.orientation.startHere.slice(0, 4),
    },
    arc: parsed.arc,
    lessons,
    offline: false,
  };
}

/**
 * Rule-based writer used when no ANTHROPIC_API_KEY is set, so the tour still
 * renders offline. Deliberately plain — it describes the diff, it doesn't
 * pretend to explain it.
 */
export function heuristicTour(
  repo: RepoMeta,
  milestones: Milestone[],
  structure?: RepoStructure,
): { orientation: Orientation; arc: string; lessons: Map<string, Lesson> } {
  const lessons = new Map<string, Lesson>();

  milestones.forEach((m, i) => {
    const added = m.files.filter((f) => f.status === "added");
    const biggest = m.files[0];
    const dirs = [
      ...new Set(
        m.files
          .map((f) => f.filename.split("/")[0])
          .filter((d) => d.includes(".") === false),
      ),
    ];

    const whatChanged =
      i === 0
        ? `The repository begins here with ${m.filesChanged} file${m.filesChanged === 1 ? "" : "s"} and ${m.additions} lines. ${biggest ? `${biggest.filename} carries most of it.` : ""}`
        : `${m.filesChanged} file${m.filesChanged === 1 ? "" : "s"} changed: ${m.additions} lines added, ${m.deletions} removed.${added.length ? ` ${added.length} of them are new (${added.slice(0, 2).map((f) => f.filename).join(", ")}).` : ""}${dirs.length ? ` The work lands under ${dirs.slice(0, 3).map((d) => `${d}/`).join(", ")}.` : ""}`;

    lessons.set(m.sha, {
      title: m.subject.slice(0, 70),
      whatChanged,
      whyItMattered: m.signals.length
        ? `Selected because this commit shows ${m.signals.join(", ")}. Set an ANTHROPIC_API_KEY to have Claude explain the decision behind it.`
        : "Set an ANTHROPIC_API_KEY to have Claude explain the decision behind this commit.",
      readNext: m.files.slice(0, 2).map((f) => ({
        path: f.filename,
        reason: `${f.additions + f.deletions} lines changed here`,
      })),
      concepts: m.signals.slice(0, 3),
    });
  });

  const span =
    milestones.length > 1
      ? `${milestones[0].date.slice(0, 4)}–${milestones[milestones.length - 1].date.slice(0, 4)}`
      : milestones[0]?.date.slice(0, 4);

  return {
    orientation: offlineOrientation(repo, structure),
    arc: `${repo.owner}/${repo.name} is traced here across ${milestones.length} commits spanning ${span}, from its first commit to the most recent turning point the picker could find. Each stop below is a commit that changed the shape of the codebase rather than its contents.`,
    lessons,
  };
}

/**
 * Orientation without Claude. It quotes the README and reports the tree rather
 * than pretending to understand either — but the reader still learns what the
 * project claims to be and where its code lives.
 */
function offlineOrientation(
  repo: RepoMeta,
  structure?: RepoStructure,
): Orientation {
  const dirs = (structure?.top ?? []).filter((e) => e.kind === "dir");

  // First real prose paragraph of the README: not the title, not a bullet
  // list, not a code fence, and not a restatement of the description.
  const readme = structure?.readmeExcerpt
    ?.split("\n\n")
    .map((p) => p.replace(/^#+\s*/, "").trim())
    .find(
      (p) =>
        p.length > 60 &&
        !p.startsWith("```") &&
        !/^\s*([-*+]|\d+\.)\s/.test(p) &&
        !p.includes("\n-") &&
        /[.!?]/.test(p) &&
        (!repo.description ||
          !p.toLowerCase().startsWith(repo.description.slice(0, 24).toLowerCase())),
    );

  const whatItIs = [
    repo.description ? `${repo.description}.` : null,
    readme ? readme.slice(0, 420) : null,
    !repo.description && !readme
      ? `${repo.owner}/${repo.name} ships no description and no README prose, so there is nothing to quote about its purpose.`
      : null,
  ]
    .filter(Boolean)
    .join(" ");

  const howItsOrganised = dirs.length
    ? `${structure!.totalFiles.toLocaleString()} files today, mostly under ${dirs
        .slice(0, 4)
        .map((d) => `${d.path} (${d.files})`)
        .join(", ")}. ${repo.language ? `Primarily ${repo.language}.` : ""}`
    : "The file tree was unavailable for this repository.";

  return {
    whatItIs,
    howItsOrganised,
    // Only places worth opening: no CI config, no assets, no build output.
    startHere: (structure?.top ?? [])
      .filter(
        (e) =>
          e.kind === "dir" &&
          !/^(\.|media\/|assets\/|images\/|docs?\/|examples?\/|dist\/|build\/|vendor\/)/i.test(
            e.path,
          ),
      )
      .slice(0, 3)
      .map((e) => ({
        path: e.path,
        reason: `${e.files} file${e.files === 1 ? "" : "s"}`,
      })),
  };
}
