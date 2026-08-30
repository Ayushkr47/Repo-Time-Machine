import type { RepoMeta, RepoStructure, TreeEntry } from "../shared/types.ts";

const API = "https://api.github.com";

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly hint?: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

function headers() {
  const h: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "repo-timemachine",
  };
  if (process.env.GITHUB_TOKEN) {
    h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return h;
}

/** Requests used so far this run — surfaced so the UI can explain rate limits. */
export let requestCount = 0;

async function gh<T>(path: string): Promise<{ data: T; link: string | null }> {
  requestCount++;
  const res = await fetch(`${API}${path}`, { headers: headers() });

  if (res.status === 404) {
    throw new GitHubError(
      "That repository doesn't exist, or it's private.",
      "Repo Time Machine only reads public repositories.",
      404,
    );
  }

  if (res.status === 403 || res.status === 429) {
    const remaining = res.headers.get("x-ratelimit-remaining");
    if (remaining === "0") {
      const reset = Number(res.headers.get("x-ratelimit-reset") ?? 0) * 1000;
      const mins = Math.max(1, Math.ceil((reset - Date.now()) / 60000));
      throw new GitHubError(
        `GitHub's rate limit is exhausted. It resets in about ${mins} minute${mins === 1 ? "" : "s"}.`,
        process.env.GITHUB_TOKEN
          ? "Try a repository you've already toured — those are served from cache."
          : "Add a GITHUB_TOKEN to .env to go from 60 requests/hour to 5,000.",
        403,
      );
    }
    throw new GitHubError("GitHub refused the request.", await res.text(), 403);
  }

  if (!res.ok) {
    throw new GitHubError(`GitHub returned ${res.status}.`, await res.text(), res.status);
  }

  return { data: (await res.json()) as T, link: res.headers.get("link") };
}

export function parseRepoInput(input: string): { owner: string; name: string } {
  const trimmed = input.trim().replace(/\.git$/, "").replace(/\/+$/, "");
  const url = trimmed.match(/github\.com[/:]([^/]+)\/([^/#?]+)/i);
  if (url) return { owner: url[1], name: url[2] };

  const short = trimmed.match(/^([\w.-]+)\/([\w.-]+)$/);
  if (short) return { owner: short[1], name: short[2] };

  throw new GitHubError(
    `"${input}" isn't a repository I can read.`,
    "Try a URL like https://github.com/pallets/flask, or just pallets/flask.",
  );
}

export async function fetchRepo(owner: string, name: string): Promise<RepoMeta> {
  const { data } = await gh<any>(`/repos/${owner}/${name}`);
  return {
    owner: data.owner.login,
    name: data.name,
    description: data.description,
    stars: data.stargazers_count,
    language: data.language,
    defaultBranch: data.default_branch,
    createdAt: data.created_at,
    htmlUrl: data.html_url,
  };
}

export interface RawCommit {
  sha: string;
  message: string;
  author: string;
  authorAvatar: string | null;
  date: string;
  htmlUrl: string;
  parents: number;
}

function normalise(c: any): RawCommit {
  return {
    sha: c.sha,
    message: c.commit.message ?? "",
    author: c.author?.login ?? c.commit.author?.name ?? "unknown",
    authorAvatar: c.author?.avatar_url ?? null,
    date: c.commit.author?.date ?? c.commit.committer?.date ?? "",
    htmlUrl: c.html_url,
    parents: (c.parents ?? []).length,
  };
}

/** Total number of pages of commits, read from the Link header. */
async function commitPageCount(owner: string, name: string): Promise<number> {
  const { data, link } = await gh<any[]>(`/repos/${owner}/${name}/commits?per_page=100`);
  if (!link) return data.length ? 1 : 0;
  const last = link.match(/[?&]page=(\d+)>;\s*rel="last"/);
  return last ? Number(last[1]) : 1;
}

/**
 * Sample commits evenly across the repo's whole life rather than reading the
 * most recent N. A repo's turning points are mostly in its first year, which a
 * newest-first listing never reaches.
 */
export async function sampleHistory(
  owner: string,
  name: string,
  samples = 8,
  onProgress?: (done: number, total: number) => void,
): Promise<RawCommit[]> {
  const pages = await commitPageCount(owner, name);
  if (pages === 0) {
    throw new GitHubError("This repository has no commits yet.", undefined, 404);
  }

  const wanted = new Set<number>([1, pages]);
  const n = Math.min(samples, pages);
  for (let i = 0; i < n; i++) {
    wanted.add(Math.max(1, Math.round(1 + (i * (pages - 1)) / Math.max(1, n - 1))));
  }

  const list = [...wanted].sort((a, b) => a - b);
  const seen = new Map<string, RawCommit>();
  let done = 0;

  for (const page of list) {
    const { data } = await gh<any[]>(
      `/repos/${owner}/${name}/commits?per_page=100&page=${page}`,
    );
    for (const c of data) {
      const commit = normalise(c);
      if (!seen.has(commit.sha)) seen.set(commit.sha, commit);
    }
    onProgress?.(++done, list.length);
  }

  return [...seen.values()].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
  );
}

/**
 * The repository as it stands today: what lives at the top level and what the
 * README says. Two requests, and they buy the orientation section — without
 * them a tour can only describe changes, never the thing being changed.
 */
export async function fetchStructure(
  owner: string,
  name: string,
  branch: string,
): Promise<RepoStructure> {
  let tree: { path: string; type: string }[] = [];
  let truncated = false;

  try {
    const { data } = await gh<any>(
      `/repos/${owner}/${name}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    );
    tree = data.tree ?? [];
    truncated = !!data.truncated;
  } catch {
    // A huge repo can refuse the recursive tree. The tour still works.
  }

  const files = tree.filter((e) => e.type === "blob");
  const counts = new Map<string, number>();
  const rootFiles: string[] = [];

  for (const file of files) {
    const slash = file.path.indexOf("/");
    if (slash === -1) rootFiles.push(file.path);
    else {
      const dir = file.path.slice(0, slash);
      counts.set(dir, (counts.get(dir) ?? 0) + 1);
    }
  }

  const top: TreeEntry[] = [
    ...[...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([path, n]) => ({ path: `${path}/`, kind: "dir" as const, files: n })),
    ...rootFiles
      .filter((f) => !/^\./.test(f))
      .map((path) => ({ path, kind: "file" as const, files: 1 })),
  ].slice(0, 18);

  return {
    top,
    totalFiles: files.length,
    truncated,
    readmeExcerpt: await fetchReadme(owner, name),
  };
}

/** README prose with the badge and image noise stripped out. */
async function fetchReadme(owner: string, name: string): Promise<string | null> {
  try {
    const { data } = await gh<any>(`/repos/${owner}/${name}/readme`);
    if (!data.content) return null;

    const raw = Buffer.from(data.content, "base64").toString("utf8");
    const cleaned = raw
      .replace(/<!--[\s\S]*?-->/g, "")
      // Badge links first — stripping the image inside them would otherwise
      // leave an empty [](url) shell behind, which is what the reader sees.
      .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, "")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[\s*\]\([^)]*\)/g, "")
      .replace(/<[^>]+>/g, "")
      .replace(/^\s*[-*]\s*$/gm, "")
      .replace(/^[ \t]+$/gm, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    return cleaned.slice(0, 2400) || null;
  } catch {
    return null;
  }
}

export interface CommitDetail {
  additions: number;
  deletions: number;
  files: {
    filename: string;
    status: string;
    additions: number;
    deletions: number;
    patch?: string;
  }[];
}

export async function fetchCommit(
  owner: string,
  name: string,
  sha: string,
): Promise<CommitDetail> {
  const { data } = await gh<any>(`/repos/${owner}/${name}/commits/${sha}`);
  return {
    additions: data.stats?.additions ?? 0,
    deletions: data.stats?.deletions ?? 0,
    files: data.files ?? [],
  };
}

/** Run `worker` over `items` with bounded concurrency, preserving order. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function run() {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await worker(items[i], i);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}
