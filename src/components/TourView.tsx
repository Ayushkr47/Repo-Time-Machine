import { useCallback, useEffect } from "react";
import type { Tour } from "../../shared/types";
import { compactNumber, formatDate } from "../lib/format";
import type { Mode } from "../lib/api";
import { useActiveSection, usePointerTilt, useScrolledPast } from "../hooks/use3d";
import Coverflow from "./Coverflow";
import MilestoneSection from "./MilestoneSection";
import Rail from "./Rail";

interface Props {
  tour: Tour;
  mode: Mode;
  onHome: () => void;
  onRebuild: () => void;
}

export default function TourView({ tour, mode, onHome, onRebuild }: Props) {
  const { repo, milestones } = tour;
  const [active] = useActiveSection(milestones.length);
  const condensed = useScrolledPast(260);
  const { ref: titleRef, tilt } = usePointerTilt<HTMLDivElement>(6);

  const goTo = useCallback((index: number) => {
    const clamped = Math.max(0, Math.min(index, milestones.length - 1));
    document
      .getElementById(`milestone-${clamped}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [milestones.length]);

  // Keyboard navigation between milestones.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;

      if (event.key === "j" || event.key === "ArrowDown") {
        event.preventDefault();
        goTo(active + 1);
      } else if (event.key === "k" || event.key === "ArrowUp") {
        event.preventDefault();
        goTo(active - 1);
      } else if (event.key === "Home") {
        event.preventDefault();
        goTo(0);
      } else if (event.key === "End") {
        event.preventDefault();
        goTo(milestones.length - 1);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, goTo, milestones.length]);

  const progress = milestones.length > 1 ? active / (milestones.length - 1) : 1;

  return (
    <>
      {/* Sticky bar. It thins as you scroll, and carries the progress line. */}
      <header
        className="sticky top-0 z-40 border-b transition-all duration-500"
        style={{
          background: "rgba(246,242,234,0.86)",
          backdropFilter: "blur(14px)",
          borderColor: condensed ? "var(--rule)" : "transparent",
        }}
      >
        <div className="mx-auto flex max-w-[1180px] items-center gap-4 px-6 sm:px-10">
          <button
            onClick={onHome}
            className="micro shrink-0 py-4 transition-colors hover:text-[var(--ember)]"
          >
            ← new tour
          </button>

          <span
            className="display flex-1 truncate text-center text-[15px] transition-opacity duration-500"
            style={{ opacity: condensed ? 1 : 0 }}
          >
            {repo.owner}/{repo.name}
          </span>

          <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--muted)]">
            {String(active + 1).padStart(2, "0")} / {milestones.length}
          </span>
        </div>

        <div
          className="h-[2px] bg-[var(--ember)] transition-[width] duration-300 ease-out"
          style={{ width: `${progress * 100}%` }}
        />
      </header>

      <main className="relative z-10 mx-auto max-w-[1180px] px-6 pb-32 sm:px-10">
        <section className="scene pt-14">
          <div
            ref={titleRef}
            className="p3d"
            style={{
              transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
            }}
          >
            <p className="micro">
              {milestones.length} milestones · {compactNumber(tour.commitsScanned)}{" "}
              commits scanned
            </p>

            <h1 className="display-xl mt-4 text-[42px] sm:text-[58px]">
              <span className="text-[var(--muted)]">{repo.owner}</span>
              <span className="text-[var(--rule)]">/</span>
              <br className="sm:hidden" />
              {repo.name}
            </h1>
          </div>

          {repo.description && (
            <p className="mt-5 max-w-[58ch] text-[16px] leading-relaxed text-[var(--graphite)]">
              {repo.description}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[11.5px] text-[var(--muted)]">
            <span>★ {compactNumber(repo.stars)}</span>
            {repo.language && <span>{repo.language}</span>}
            <span>since {formatDate(repo.createdAt)}</span>
            <a
              href={repo.htmlUrl}
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-[var(--ember)]"
            >
              github ↗
            </a>
            {mode === "live" && (
              <button
                onClick={onRebuild}
                className="transition-colors hover:text-[var(--ember)]"
              >
                rebuild ↻
              </button>
            )}
          </div>
        </section>

        {tour.offlineLessons && (
          <div className="mt-10 card card--rich rounded-[3px] border-l-[3px] border-l-[var(--ember)] p-5">
            <p className="micro !text-[var(--ember)]">Offline mode</p>
            <p className="mt-2 max-w-[70ch] text-[14.5px] leading-relaxed text-[var(--graphite)]">
              No <span className="font-mono text-[13px]">ANTHROPIC_API_KEY</span>{" "}
              is set, so nothing below was written by Claude. The picker still
              found the turning points, but the text is mechanical: line counts
              and the picker's own scoring reasons, not an explanation of what
              this project is or why each commit mattered. Add a key to{" "}
              <span className="font-mono text-[13px]">.env</span>, restart, and
              press <span className="font-mono text-[13px]">rebuild ↻</span>.
            </p>
          </div>
        )}

        {/* Orientation before history. A timeline of decisions means nothing
            until the reader knows what the thing is. */}
        {tour.orientation && (
          <section className="mt-14 rule-t pt-10">
            <p className="micro mb-5">What this is</p>
            <p className="max-w-[70ch] text-[19px] leading-[1.62] text-ink">
              {tour.orientation.whatItIs}
            </p>

            <div className="mt-10 grid gap-10 md:grid-cols-[1.15fr_0.85fr]">
              <div>
                <p className="micro mb-3">How it is organised</p>
                <p className="max-w-[54ch] text-[15.5px] leading-[1.7] text-[var(--graphite)]">
                  {tour.orientation.howItsOrganised}
                </p>

                {tour.orientation.startHere.length > 0 && (
                  <>
                    <p className="micro mb-3 mt-8">Start here</p>
                    <ul className="space-y-2">
                      {tour.orientation.startHere.map((entry) => (
                        <li
                          key={entry.path}
                          className="flex flex-wrap items-baseline gap-x-3"
                        >
                          <a
                            href={`${repo.htmlUrl}/tree/${repo.defaultBranch}/${entry.path.replace(/\/$/, "")}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono text-[12.5px] text-[var(--ember)] underline decoration-[rgba(180,69,31,0.3)] underline-offset-4 hover:decoration-[var(--ember)]"
                          >
                            {entry.path}
                          </a>
                          <span className="text-[13.5px] text-[var(--muted)]">
                            {entry.reason}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>

              {/* The tree, sized by weight, so the shape is visible at a glance. */}
              {tour.structure && tour.structure.top.length > 0 && (
                <div>
                  <p className="micro mb-3">
                    The tree today · {tour.structure.totalFiles.toLocaleString()}{" "}
                    files
                  </p>
                  <div className="space-y-[7px]">
                    {tour.structure.top.slice(0, 10).map((entry) => (
                      <div key={entry.path}>
                        <div className="flex items-baseline gap-3">
                          <span
                            className="flex-1 truncate font-mono text-[12px]"
                            style={{
                              color:
                                entry.kind === "dir"
                                  ? "var(--ink)"
                                  : "var(--muted)",
                            }}
                          >
                            {entry.path}
                          </span>
                          {entry.kind === "dir" && (
                            <span className="font-mono text-[10.5px] tabular-nums text-[var(--muted)]">
                              {entry.files}
                            </span>
                          )}
                        </div>
                        {entry.kind === "dir" && (
                          <div className="mt-[3px] h-[4px] overflow-hidden rounded-full bg-[var(--halo)]">
                            <span
                              className="block h-full transition-all duration-700"
                              style={{
                                width: `${Math.max(
                                  4,
                                  (entry.files /
                                    Math.max(
                                      1,
                                      tour.structure!.top[0]?.files ?? 1,
                                    )) *
                                    100,
                                )}%`,
                                background: "rgba(46,74,59,0.5)",
                              }}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* The arc: one paragraph on the shape of the whole history. */}
        <section className="mt-14 rule-t pt-10">
          <p className="micro mb-5">How it got here</p>
          <p className="max-w-[70ch] text-[19px] leading-[1.62] text-ink">
            {tour.arc}
          </p>
        </section>

        <section className="mt-12">
          <p className="micro mb-2">Jump</p>
          <Coverflow milestones={milestones} active={active} onSelect={goTo} />
        </section>

        <div className="mt-8 grid gap-12 lg:grid-cols-[230px_1fr] lg:gap-16">
          <Rail
            milestones={milestones}
            active={active}
            progress={progress}
            onSelect={goTo}
          />

          <div>
            {milestones.map((m, i) => (
              <MilestoneSection
                key={m.sha}
                milestone={m}
                index={i}
                total={milestones.length}
                previousDate={i > 0 ? milestones[i - 1].date : undefined}
              />
            ))}

            <footer className="rule-t mt-10 flex flex-wrap items-center justify-between gap-4 pt-10">
              <div>
                <p className="display text-[20px]">End of the tour.</p>
                <p className="mt-1 max-w-[46ch] text-[14px] text-[var(--muted)]">
                  From here the repository should read as a sequence of
                  decisions rather than a directory listing.
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => goTo(0)}
                  className="key3d rounded-[3px] border border-[var(--rule)] bg-[var(--card)] px-4 py-[9px] font-mono text-[12px]"
                >
                  ↑ back to the start
                </button>
                <button
                  onClick={onHome}
                  className="key3d rounded-[3px] border border-[var(--rule)] bg-[var(--card)] px-4 py-[9px] font-mono text-[12px]"
                >
                  another repo
                </button>
              </div>
            </footer>
          </div>
        </div>
      </main>
    </>
  );
}
