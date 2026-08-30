import type { Milestone } from "../../shared/types";
import { formatYear } from "../lib/format";

interface Props {
  milestones: Milestone[];
  active: number;
  progress: number;
  onSelect: (index: number) => void;
}

/**
 * Sticky scroll navigation. The notches sit on a 3D plane and push toward the
 * reader as they become current, so the rail reads as a physical index tab.
 */
export default function Rail({ milestones, active, progress, onSelect }: Props) {
  return (
    <nav
      className="scene-near sticky top-24 hidden max-h-[calc(100vh-8rem)] lg:block"
      aria-label="Milestones"
    >
      <p className="micro mb-5">Timeline</p>

      <div className="relative p3d pl-5">
        {/* The spine, filling as the reader descends. */}
        <span className="absolute left-0 top-1 h-full w-px bg-[var(--rule)]" />
        <span
          className="absolute left-0 top-1 w-px bg-[var(--ember)] transition-[height] duration-300 ease-out"
          style={{ height: `${progress * 100}%` }}
        />
        <span
          className="absolute left-[-3px] h-[7px] w-[7px] rounded-full bg-[var(--ember)] transition-[top] duration-300 ease-out"
          style={{ top: `calc(${progress * 100}% - 3px)` }}
        />

        <ol className="space-y-[10px]">
          {milestones.map((m, i) => {
            const on = i === active;
            return (
              <li key={m.sha}>
                <button
                  onClick={() => onSelect(i)}
                  className={`notch group block w-full text-left ${on ? "notch--on" : ""}`}
                  aria-current={on ? "step" : undefined}
                >
                  <span className="flex items-baseline gap-2">
                    <span
                      className="font-mono text-[10.5px] tabular-nums transition-colors"
                      style={{ color: on ? "var(--ember)" : "var(--muted)" }}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="font-mono text-[9.5px] text-[var(--muted)]">
                      {formatYear(m.date)}
                    </span>
                  </span>
                  <span
                    className="mt-[2px] line-clamp-2 block max-w-[190px] text-[12.5px] leading-[1.32] transition-colors"
                    style={{
                      color: on ? "var(--ink)" : "var(--muted)",
                      fontWeight: on ? 500 : 400,
                    }}
                  >
                    {m.lesson.title || m.subject}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <p className="micro mt-6 rule-t pt-4">j / k or ↑ ↓ to move</p>
    </nav>
  );
}
