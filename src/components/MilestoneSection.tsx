import { useState } from "react";
import type { Milestone } from "../../shared/types";
import { formatDate, gapBetween } from "../lib/format";
import { usePointerTilt, useReveal } from "../hooks/use3d";
import { DiffPanel, FilesPanel } from "./Diff";

const TABS = ["Lesson", "Diff", "Files"] as const;
type Tab = (typeof TABS)[number];

interface Props {
  milestone: Milestone;
  index: number;
  total: number;
  previousDate?: string;
}

export default function MilestoneSection({
  milestone: m,
  index,
  total,
  previousDate,
}: Props) {
  const [tab, setTab] = useState<Tab>("Lesson");
  const [direction, setDirection] = useState(1);
  const reveal = useReveal<HTMLElement>(0.12);
  const { ref: cardRef, tilt } = usePointerTilt<HTMLDivElement>(2.4);

  const gap = previousDate ? gapBetween(previousDate, m.date) : null;

  const switchTab = (next: Tab) => {
    if (next === tab) return;
    setDirection(TABS.indexOf(next) > TABS.indexOf(tab) ? 1 : -1);
    setTab(next);
  };

  return (
    <section
      id={`milestone-${index}`}
      ref={reveal}
      className="reveal scene scroll-mt-28 py-16 first:pt-4"
    >
      {gap && (
        <div className="mb-10 flex items-center gap-4">
          <span className="h-px flex-1 bg-[var(--rule)]" />
          <span className="micro">{gap}</span>
          <span className="h-px flex-1 bg-[var(--rule)]" />
        </div>
      )}

      <div className="flex items-baseline gap-5">
        <span
          className="numeral text-[54px] leading-none text-[var(--ember)] sm:text-[68px]"
          style={{
            textShadow: "1px 1px 0 rgba(180,69,31,0.18), 3px 3px 0 rgba(180,69,31,0.08)",
          }}
        >
          {String(index + 1).padStart(2, "0")}
        </span>
        <div className="flex-1">
          <p className="micro">
            {formatDate(m.date)} · {index + 1} of {total}
          </p>
          <a
            href={m.htmlUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-block font-mono text-[12px] text-[var(--muted)] transition-colors hover:text-[var(--ember)]"
          >
            {m.shortSha} · {m.author} ↗
          </a>
        </div>
      </div>

      <h2 className="display mt-6 max-w-[22ch] text-[30px] leading-[1.12] sm:text-[38px]">
        {m.lesson.title || m.subject}
      </h2>

      <p className="mt-5 max-w-[62ch] border-l-2 border-[var(--rule)] pl-4 font-mono text-[12.5px] leading-relaxed text-[var(--muted)]">
        {m.subject}
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11.5px]">
        <span className="text-[var(--pine)]">+{m.additions.toLocaleString()}</span>
        <span className="text-[var(--ember)]">−{m.deletions.toLocaleString()}</span>
        <span className="text-[var(--muted)]">
          {m.filesChanged} file{m.filesChanged === 1 ? "" : "s"}
        </span>
        {m.signals.map((s) => (
          <span
            key={s}
            className="rounded-full border border-[var(--rule)] bg-[var(--card)] px-[10px] py-[3px] text-[10.5px] text-[var(--graphite)]"
          >
            {s}
          </span>
        ))}
      </div>

      {/* Tab keys: physical, and they depress when pressed. */}
      <div className="mt-9 flex gap-2" role="tablist" aria-label="Milestone views">
        {TABS.map((name) => {
          const on = tab === name;
          return (
            <button
              key={name}
              role="tab"
              aria-selected={on}
              onClick={() => switchTab(name)}
              className={`key3d rounded-[3px] border px-4 py-[9px] font-mono text-[12px] tracking-wide ${
                on
                  ? "key3d--on border-[rgba(180,69,31,0.45)] bg-[#fdf6f1] text-[var(--ember)]"
                  : "border-[var(--rule)] bg-[var(--card)] text-[var(--graphite)]"
              }`}
            >
              {name}
              {name === "Diff" && (
                <span className="ml-2 text-[10px] opacity-60">
                  {m.files.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="deck mt-5">
        <div
          key={tab}
          className="deck__anim"
          style={{ "--from-y": `${direction * 26}deg` } as React.CSSProperties}
        >
          <div
            ref={cardRef}
            className="deck__panel card card--rich rounded-[3px] p-6 sm:p-8"
            style={{
              transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
            }}
          >
            {tab === "Lesson" && (
            <div className="prose-lesson max-w-[68ch]">
              <p className="micro !mb-3">What changed</p>
              <p>{m.lesson.whatChanged}</p>

              <p className="micro !mb-3 !mt-8">Why it mattered</p>
              <p>{m.lesson.whyItMattered}</p>

              {m.lesson.readNext.length > 0 && (
                <>
                  <p className="micro !mb-3 !mt-8">Read next</p>
                  <ul className="space-y-2">
                    {m.lesson.readNext.map((r) => (
                      <li key={r.path} className="flex flex-wrap items-baseline gap-x-3">
                        <a
                          href={`${m.htmlUrl.replace(/\/commit\/.*$/, "")}/blob/HEAD/${r.path}`}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono text-[12.5px] text-[var(--ember)] underline decoration-[rgba(180,69,31,0.3)] underline-offset-4 hover:decoration-[var(--ember)]"
                        >
                          {r.path}
                        </a>
                        <span className="text-[13.5px] text-[var(--muted)]">
                          {r.reason}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {m.lesson.concepts.length > 0 && (
                <div className="mt-8 flex flex-wrap gap-2 rule-t pt-5">
                  {m.lesson.concepts.map((c) => (
                    <span
                      key={c}
                      className="rounded-[2px] bg-[var(--halo)] px-2 py-1 font-mono text-[11px] text-[var(--graphite)]"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

            {tab === "Diff" && <DiffPanel files={m.files} />}
            {tab === "Files" && <FilesPanel files={m.files} />}
          </div>
        </div>
      </div>
    </section>
  );
}
