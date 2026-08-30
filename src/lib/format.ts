/** Small formatting helpers shared across the tour UI. */

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatYear(iso: string): string {
  return new Date(iso).getFullYear().toString();
}

/** "3 years, 2 months" between two commits — used on the timeline gaps. */
export function gapBetween(a: string, b: string): string | null {
  const ms = new Date(b).getTime() - new Date(a).getTime();
  if (ms <= 0) return null;
  const days = Math.round(ms / 86_400_000);
  if (days < 21) return `${days} day${days === 1 ? "" : "s"} later`;
  const months = Math.round(days / 30.44);
  if (months < 18) return `${months} month${months === 1 ? "" : "s"} later`;
  const years = Math.floor(months / 12);
  const rem = months % 12;
  return rem
    ? `${years}y ${rem}m later`
    : `${years} year${years === 1 ? "" : "s"} later`;
}

export function compactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}m`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}k`;
  return n.toString();
}

export type DiffLineKind = "add" | "del" | "hunk" | "context";

export interface DiffLine {
  kind: DiffLineKind;
  text: string;
}

/** Split a unified patch into typed lines for rendering. */
export function parsePatch(patch: string): DiffLine[] {
  return patch.split("\n").map((text) => {
    if (text.startsWith("@@")) return { kind: "hunk" as const, text };
    if (text.startsWith("+")) return { kind: "add" as const, text };
    if (text.startsWith("-")) return { kind: "del" as const, text };
    return { kind: "context" as const, text };
  });
}

/** File extension, used for the little language chip on a file row. */
export function extensionOf(path: string): string {
  const base = path.split("/").pop() ?? path;
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1) : base;
}
