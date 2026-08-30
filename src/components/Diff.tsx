import { useState } from "react";
import type { FileChange } from "../../shared/types";
import { extensionOf, parsePatch } from "../lib/format";

const LINE_COLORS: Record<string, string> = {
  add: "bg-[rgba(46,74,59,0.07)] text-[#22402f]",
  del: "bg-[rgba(180,69,31,0.06)] text-[#7c3417]",
  hunk: "text-[var(--muted)]",
  context: "text-[var(--graphite)]",
};

function StatusTag({ status }: { status: string }) {
  const tone =
    status === "added"
      ? "text-[var(--pine)] border-[rgba(46,74,59,0.3)]"
      : status === "removed"
        ? "text-[var(--ember)] border-[rgba(180,69,31,0.3)]"
        : "text-[var(--muted)] border-[var(--rule)]";

  return (
    <span
      className={`shrink-0 rounded-[2px] border px-[6px] py-[1px] font-mono text-[9.5px] uppercase tracking-wider ${tone}`}
    >
      {status}
    </span>
  );
}

/** One file's unified diff, in a recessed panel. */
function FilePatch({ file, index }: { file: FileChange; index: number }) {
  const [open, setOpen] = useState(index === 0);
  const lines = file.patch ? parsePatch(file.patch) : [];

  return (
    <div className="card rounded-[3px] p-0">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
      >
        <span
          className="font-mono text-[11px] text-[var(--muted)] transition-transform duration-300"
          style={{ transform: open ? "rotate(90deg)" : "none" }}
        >
          ▸
        </span>
        <span className="flex-1 truncate font-mono text-[12.5px] text-ink">
          {file.filename}
        </span>
        <StatusTag status={file.status} />
        <span className="shrink-0 font-mono text-[11px] text-[var(--pine)]">
          +{file.additions}
        </span>
        <span className="shrink-0 font-mono text-[11px] text-[var(--ember)]">
          −{file.deletions}
        </span>
      </button>

      {open && (
        <div className="well overflow-x-auto rounded-b-[3px] border-x-0 border-b-0">
          {lines.length ? (
            <pre className="min-w-full py-2 font-mono text-[12px] leading-[1.62]">
              {lines.map((line, i) => (
                <div
                  key={i}
                  className={`diffline whitespace-pre px-4 ${LINE_COLORS[line.kind]}`}
                  style={{ animationDelay: `${Math.min(i, 40) * 9}ms` }}
                >
                  {line.text || " "}
                </div>
              ))}
              {file.truncated && (
                <div className="px-4 pt-2 font-mono text-[11px] italic text-[var(--muted)]">
                  … diff truncated
                </div>
              )}
            </pre>
          ) : (
            <p className="px-4 py-6 font-mono text-[12px] text-[var(--muted)]">
              GitHub returned no textual diff for this file — usually a binary,
              a rename, or a file too large to render.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function DiffPanel({ files }: { files: FileChange[] }) {
  if (!files.length) {
    return (
      <p className="font-mono text-[13px] text-[var(--muted)]">
        No file-level diff was available for this commit.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {files.map((file, i) => (
        <FilePatch key={file.filename} file={file} index={i} />
      ))}
    </div>
  );
}

/** The map view: every file as a bar, sized by how much it changed. */
export function FilesPanel({ files }: { files: FileChange[] }) {
  const max = Math.max(1, ...files.map((f) => f.additions + f.deletions));

  return (
    <div className="space-y-3">
      {files.map((file, i) => {
        const total = file.additions + file.deletions;
        return (
          <div
            key={file.filename}
            className="fade-up"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <div className="flex items-baseline gap-3">
              <span className="flex-1 truncate font-mono text-[12.5px] text-ink">
                {file.filename}
              </span>
              <span className="rounded-[2px] bg-[var(--halo)] px-[5px] py-[1px] font-mono text-[9.5px] uppercase tracking-wider text-[var(--muted)]">
                {extensionOf(file.filename)}
              </span>
              <span className="w-16 text-right font-mono text-[11px] text-[var(--muted)]">
                {total} lines
              </span>
            </div>

            <div className="mt-[6px] flex h-[7px] gap-[2px] overflow-hidden rounded-full bg-[var(--halo)]">
              <span
                className="h-full transition-all duration-700"
                style={{
                  width: `${(file.additions / max) * 100}%`,
                  background: "rgba(46,74,59,0.62)",
                }}
              />
              <span
                className="h-full transition-all duration-700"
                style={{
                  width: `${(file.deletions / max) * 100}%`,
                  background: "rgba(180,69,31,0.55)",
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
