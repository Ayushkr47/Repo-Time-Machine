import type { FileChange } from "../shared/types.ts";
import type { CommitDetail, RawCommit } from "./github.ts";

/**
 * Two-pass selection. Pass one scores commit messages only, which is free —
 * the commit list comes back in bulk. Pass two fetches full diffs for the
 * survivors, because that costs one API request each.
 */

interface Rule {
  test: RegExp;
  points: number;
  signal?: string;
}

const MESSAGE_RULES: Rule[] = [
  { test: /^(initial commit|first commit|init\b|initial import|hello world)/i, points: 70, signal: "the first commit" },
  { test: /\b(refactor|rewrite|restructure|rework|extract|decouple|split out)\b/i, points: 22, signal: "structural refactor" },
  { test: /\b(migrat|port(ed|ing)?\s+to|convert(ed)?\s+to|switch(ed)?\s+to|move[d]?\s+to)\b/i, points: 20, signal: "migration" },
  { test: /\b(auth|login|oauth|jwt|session|permission|acl|password|security)\b/i, points: 22, signal: "authentication" },
  { test: /\b(rout(e|es|er|ing)|endpoint|controller|handler|dispatch)\b/i, points: 20, signal: "routing layer" },
  { test: /\b(database|schema|migration|orm|model layer|persist|storage|query)\b/i, points: 19, signal: "data layer" },
  { test: /\b(plugin|hook|middleware|adapter|abstraction|interface|protocol|extension point)\b/i, points: 19, signal: "extension point" },
  { test: /\b(add|introduc|implement|creat|support for|new)\b/i, points: 13, signal: "new capability" },
  { test: /\b(perf|performance|optimi[sz]|cache|caching|concurren|parallel|async|lazy)\b/i, points: 14, signal: "performance work" },
  { test: /\b(api|public interface|breaking change|deprecat)\b/i, points: 13, signal: "public API change" },
  { test: /\b(test suite|testing|coverage|ci\b|continuous integration|build system|bundler)\b/i, points: 11, signal: "tooling" },
  { test: /\b(release|v\d+\.\d+|version \d)\b/i, points: 9, signal: "release" },
  { test: /\b(type|typing|typescript|generics|annotations)\b/i, points: 10, signal: "type system" },

  // Noise: the commits that dominate any log but teach nothing.
  { test: /^merge (pull request|branch|remote|commit)/i, points: -120 },
  { test: /^(bump|chore\(deps\)|update dependenc|upgrade dep|dependabot)/i, points: -80 },
  { test: /^(fix )?typo|whitespace|lint|formatting|prettier|eslint|rubocop|gofmt|black\b/i, points: -60 },
  { test: /^(docs?|readme|changelog|comment|license|contributing)\b/i, points: -40 },
  { test: /\brevert\b/i, points: -45 },
  { test: /^(wip|tmp|temp|oops|fixup|squash|amend)\b/i, points: -50 },
  { test: /^(update|updated|misc|cleanup|minor|small)\.?$/i, points: -35 },
];

const CODE_EXT =
  /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|rb|java|kt|scala|c|cc|cpp|h|hpp|cs|php|swift|ex|exs|erl|clj|hs|lua|m|dart|vue|svelte)$/i;

const IGNORED =
  /(^|\/)(node_modules|vendor|dist|build|third_party|\.yarn|fixtures?|__snapshots__)\//i;

const LOCKFILE =
  /(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Gemfile\.lock|poetry\.lock|Cargo\.lock|composer\.lock|go\.sum|\.min\.(js|css)$)/i;

const KEY_CONFIG =
  /^(package\.json|setup\.py|pyproject\.toml|Cargo\.toml|go\.mod|Gemfile|pom\.xml|build\.gradle|tsconfig\.json|Dockerfile|Makefile|webpack\.config|vite\.config|rollup\.config|\.github\/workflows\/)/i;

export interface Scored extends RawCommit {
  score: number;
  signals: string[];
  subject: string;
}

function subjectOf(message: string) {
  return message.split("\n")[0].trim();
}

/** Cheap pass: message text only. */
export function scoreMessage(commit: RawCommit): Scored {
  const subject = subjectOf(commit.message);
  const body = commit.message.slice(subject.length).trim();
  let score = 0;
  const signals: string[] = [];

  for (const rule of MESSAGE_RULES) {
    if (rule.test.test(subject)) {
      score += rule.points;
      if (rule.signal && rule.points > 0) signals.push(rule.signal);
    }
  }

  // A commit whose author bothered to explain themselves usually matters.
  if (body.length > 200) {
    score += 14;
    signals.push("explained at length");
  } else if (body.length > 60) {
    score += 6;
  }

  if (subject.length < 12) score -= 12;
  if (commit.parents > 1) score -= 60; // merge commit

  return { ...commit, score, signals, subject };
}

/** Expensive pass: what the diff actually touched. */
export function scoreDiff(
  scored: Scored,
  detail: CommitDetail,
): { score: number; signals: string[]; files: FileChange[] } {
  const signals = [...scored.signals];
  let score = scored.score;

  const files = detail.files.filter(
    (f) => !IGNORED.test(f.filename) && !LOCKFILE.test(f.filename),
  );

  const code = files.filter((f) => CODE_EXT.test(f.filename));
  const added = code.filter((f) => f.status === "added");
  const churn = files.reduce((n, f) => n + f.additions + f.deletions, 0);

  if (code.length === 0) {
    // Docs-only or config-only commit: not a lesson.
    score -= 55;
  }

  if (added.length) {
    score += Math.min(40, added.length * 7);
    signals.push(`${added.length} new source file${added.length === 1 ? "" : "s"}`);
  }

  const dirs = new Set(
    files.map((f) => (f.filename.includes("/") ? f.filename.split("/")[0] : "·")),
  );
  const newDirs = new Set(
    added
      .filter((f) => f.filename.includes("/"))
      .map((f) => f.filename.split("/")[0]),
  );
  if (newDirs.size) {
    score += Math.min(30, newDirs.size * 15);
    signals.push(`created ${[...newDirs].map((d) => `${d}/`).join(", ")}`);
  }
  if (dirs.size > 1) score += Math.min(18, dirs.size * 4);

  if (files.some((f) => KEY_CONFIG.test(f.filename))) {
    score += 12;
    signals.push("touched project configuration");
  }

  // Sweet spot: big enough to be a decision, small enough to read.
  if (churn < 12) {
    score -= 35;
  } else if (churn <= 60) {
    score += 8;
  } else if (churn <= 1200) {
    score += 26;
    signals.push(`${churn.toLocaleString()} lines changed`);
  } else if (churn <= 5000) {
    score += 10;
    signals.push(`${churn.toLocaleString()} lines changed`);
  } else {
    score -= 25; // vendored drop, generated code, or a squashed import
  }

  return {
    score,
    signals: [...new Set(signals)].slice(0, 4),
    files: files
      // Source first, then by size. Otherwise a long README outranks the file
      // the commit is actually about.
      .sort((a, b) => {
        const codeA = CODE_EXT.test(a.filename) ? 1 : 0;
        const codeB = CODE_EXT.test(b.filename) ? 1 : 0;
        if (codeA !== codeB) return codeB - codeA;
        return b.additions + b.deletions - (a.additions + a.deletions);
      })
      .slice(0, 6)
      .map((f) => {
        const patch = f.patch ?? null;
        const truncated = !!patch && patch.length > 1800;
        return {
          filename: f.filename,
          status: f.status,
          additions: f.additions,
          deletions: f.deletions,
          patch: truncated ? patch!.slice(0, 1800) : patch,
          truncated,
        };
      }),
  };
}

/**
 * Spread picks across the repo's lifetime. Ranking purely by score buries
 * everything after year one, which defeats the point of a chronological tour.
 */
export function bucketed<T>(items: T[], buckets: number, rank: (a: T, b: T) => number): T[][] {
  if (items.length === 0) return [];
  const size = items.length / buckets;
  const out: T[][] = [];
  for (let i = 0; i < buckets; i++) {
    const slice = items.slice(Math.floor(i * size), Math.floor((i + 1) * size));
    if (slice.length) out.push([...slice].sort(rank));
  }
  return out;
}
