/** Types shared by the Express service and the React client. */

export interface RepoMeta {
  owner: string;
  name: string;
  description: string | null;
  stars: number;
  language: string | null;
  defaultBranch: string;
  createdAt: string;
  htmlUrl: string;
}

export interface FileChange {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  /** Unified diff hunks, already truncated server-side. */
  patch: string | null;
  truncated: boolean;
}

/** A lesson written about one commit. */
export interface Lesson {
  title: string;
  /** Two or three sentences: the mechanical change. */
  whatChanged: string;
  /** Two or three sentences: why this is a turning point. */
  whyItMattered: string;
  /** Files a newcomer should open next, with a reason each. */
  readNext: { path: string; reason: string }[];
  /** Short tags, e.g. "routing", "dependency injection". */
  concepts: string[];
}

export interface Milestone {
  sha: string;
  shortSha: string;
  message: string;
  subject: string;
  author: string;
  authorAvatar: string | null;
  date: string;
  htmlUrl: string;
  additions: number;
  deletions: number;
  filesChanged: number;
  files: FileChange[];
  /** Why the picker chose this commit — shown in the UI as evidence. */
  signals: string[];
  score: number;
  lesson: Lesson;
}

/** A top-level entry in the repository as it stands today. */
export interface TreeEntry {
  path: string;
  kind: "dir" | "file";
  /** Files beneath this entry, for directories. */
  files: number;
}

/** What the repository looks like now, independent of its history. */
export interface RepoStructure {
  top: TreeEntry[];
  totalFiles: number;
  truncated: boolean;
  readmeExcerpt: string | null;
}

/**
 * The answer to "what am I even looking at". Shown before the timeline,
 * because a history of decisions is meaningless until you know what the
 * thing is.
 */
export interface Orientation {
  whatItIs: string;
  howItsOrganised: string;
  startHere: { path: string; reason: string }[];
}

export interface Tour {
  repo: RepoMeta;
  /** Optional so tours cached before this existed still render. */
  orientation?: Orientation;
  structure?: RepoStructure;
  /** One paragraph on the shape of the whole history. */
  arc: string;
  milestones: Milestone[];
  generatedAt: string;
  /** True when lessons came from the heuristic writer, not Claude. */
  offlineLessons: boolean;
  commitsScanned: number;
}

/** Server-sent progress events while a tour is being built. */
export type TourEvent =
  | { type: "stage"; key: string; label: string; detail?: string }
  | { type: "done"; tour: Tour }
  | { type: "error"; message: string; hint?: string };
