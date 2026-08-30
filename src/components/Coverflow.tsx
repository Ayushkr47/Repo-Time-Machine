import type { Milestone } from "../../shared/types";
import { formatYear } from "../lib/format";

interface Props {
  milestones: Milestone[];
  active: number;
  onSelect: (index: number) => void;
}

/**
 * The whole tour as one 3D strip. Cards behind the current one rotate away
 * into depth, so the reader can see where they are in the history at a glance.
 */
export default function Coverflow({ milestones, active, onSelect }: Props) {
  return (
    <div className="flow relative h-[196px] w-full overflow-hidden">
      <div className="absolute inset-0 flex items-center justify-center">
        {milestones.map((m, i) => {
          const offset = i - active;
          const distance = Math.abs(offset);
          const isActive = offset === 0;

          return (
            <button
              key={m.sha}
              onClick={() => onSelect(i)}
              aria-label={`Milestone ${i + 1}: ${m.lesson.title || m.subject}`}
              className="flow__item card absolute h-[132px] w-[178px] rounded-[3px] p-4 text-left"
              style={{
                transform: `translateX(${offset * 104}px) rotateY(${
                  offset === 0 ? 0 : offset < 0 ? 42 : -42
                }deg) translateZ(${isActive ? 70 : -distance * 58}px) scale(${
                  isActive ? 1 : 0.94
                })`,
                zIndex: 100 - distance,
                opacity: distance > 4 ? 0 : 1 - distance * 0.16,
                pointerEvents: distance > 4 ? "none" : "auto",
                boxShadow: isActive ? "var(--lift-4)" : "var(--lift-1)",
                borderColor: isActive ? "rgba(180,69,31,0.4)" : "var(--rule)",
              }}
            >
              <div className="flex items-baseline justify-between">
                <span
                  className="numeral text-[22px] leading-none"
                  style={{ color: isActive ? "var(--ember)" : "var(--muted)" }}
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="font-mono text-[10px] text-[var(--muted)]">
                  {formatYear(m.date)}
                </span>
              </div>

              <p className="display mt-2 line-clamp-3 text-[13.5px] leading-[1.28] text-ink">
                {m.lesson.title || m.subject}
              </p>

              <div className="absolute bottom-3 left-4 right-4 flex gap-2 font-mono text-[9.5px]">
                <span className="text-[var(--pine)]">+{m.additions}</span>
                <span className="text-[var(--ember)]">−{m.deletions}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
