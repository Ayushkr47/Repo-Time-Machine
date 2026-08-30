import { useEffect, useState } from "react";
import { fetchCached, type CachedRepo, type Mode } from "../lib/api";
import { usePointerTilt } from "../hooks/use3d";

const SUGGESTIONS = [
  { slug: "pallets/flask", note: "a web framework, from one file" },
  { slug: "expressjs/express", note: "middleware, invented in public" },
  { slug: "chalk/chalk", note: "small enough to read in full" },
  { slug: "sindresorhus/got", note: "an HTTP client growing up" },
];

/**
 * The stack of commit cards beside the headline. Each card shows a real
 * fragment of a diff rather than placeholder bars — a skeleton reads as an
 * unfinished mockup, and this is the first thing anyone sees.
 */
const DECK = [
  {
    sha: "e4b1c07",
    date: "2010",
    title: "The first route handler",
    stat: "+184 −22 · 6 files",
    diff: [
      ["ctx", "class Flask:" ],
      ["add", "    def route(self, rule, **options):" ],
      ["add", "        def decorator(f):" ],
      ["add", "            self.add_url_rule(rule, f)" ],
      ["del", "    # routing goes here eventually" ],
    ],
  },
  {
    sha: "9af2d31",
    date: "2011",
    title: "Sessions land",
    stat: "+312 −61 · 9 files",
    diff: [
      ["ctx", "from itsdangerous import Signer" ],
      ["add", "class SecureCookieSession(dict):" ],
      ["add", "    modified = False" ],
      ["del", "session = {}" ],
      ["ctx", "" ],
    ],
  },
  {
    sha: "1c7e440",
    date: "2013",
    title: "The big split",
    stat: "+901 −744 · 23 files",
    diff: [
      ["del", "from .app import Flask, request, session" ],
      ["add", "from .globals import request, session" ],
      ["add", "from .ctx import RequestContext" ],
      ["ctx", "" ],
      ["ctx", "" ],
    ],
  },
  {
    sha: "77b0e9a",
    date: "2016",
    title: "Plugins open up",
    stat: "+248 −18 · 7 files",
    diff: [
      ["add", "class Blueprint(Scaffold):" ],
      ["add", "    def register(self, app, options):" ],
      ["ctx", "        ..." ],
      ["ctx", "" ],
      ["ctx", "" ],
    ],
  },
];

const DIFF_TONE: Record<string, string> = {
  add: "text-[#2f5843]",
  del: "text-[#9b4423]",
  ctx: "text-[#a49b8a]",
};

function HeroDeck() {
  const { ref, tilt } = usePointerTilt<HTMLDivElement>(13);

  return (
    <div ref={ref} className="scene relative h-[440px] w-full">
      <div
        className="herodeck absolute left-2 top-16 h-[236px] w-[318px] sm:w-[338px]"
        style={{
          transform: `rotateX(${tilt.x + 5}deg) rotateY(${tilt.y - 15}deg)`,
        }}
      >
        {/* Cast onto the floor, so the stack sits in the scene. */}
        <span
          className="contact"
          style={{
            left: "-6%",
            right: "-6%",
            bottom: "-56px",
            height: "70px",
          }}
        />

        {DECK.map((card, i) => (
          <div
            key={card.sha}
            className="herodeck__slot"
            style={{
              transform: `translate3d(${i * 30}px, ${i * -26}px, ${i * -78}px) rotateZ(${i * -4}deg)`,
              zIndex: DECK.length - i,
              // Depth of field: the eye reads the front card as in focus and
              // the rest as genuinely further away, not merely smaller.
              filter: i === 0 ? "none" : `blur(${i * 0.55}px)`,
              opacity: 1 - i * 0.13,
            }}
          >
            <div
              className="herodeck__float card card--rich flex flex-col p-5"
              style={{ animationDelay: `${i * 1.1}s` }}
            >
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-[11px] font-medium tracking-wide text-[var(--ember)]">
                  {card.sha}
                </span>
                <span className="font-mono text-[10px] tracking-[0.14em] text-[var(--muted)]">
                  {card.date}
                </span>
              </div>

              <p className="display mt-[10px] text-[19px] leading-snug text-ink">
                {card.title}
              </p>

              <div className="mt-4 flex-1 space-y-[3px] font-mono text-[9.5px] leading-[1.5]">
                {card.diff.map(([kind, text], j) => (
                  <div
                    key={j}
                    className={`truncate ${DIFF_TONE[kind]}`}
                    style={{
                      background:
                        kind === "add"
                          ? "rgba(46,74,59,0.055)"
                          : kind === "del"
                            ? "rgba(180,69,31,0.05)"
                            : "transparent",
                    }}
                  >
                    {kind === "add" ? "+" : kind === "del" ? "−" : " "}
                    {text}
                  </div>
                ))}
              </div>

              <div className="mt-3 rule-t pt-[10px] font-mono text-[10px] tracking-wide text-[var(--muted)]">
                {card.stat}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface Props {
  onStart: (repo: string) => void;
  initialError?: { message: string; hint?: string } | null;
  /** Null while the backend probe is still in flight. */
  mode: Mode | null;
}

export default function Landing({ onStart, initialError, mode }: Props) {
  const [value, setValue] = useState("");
  const [cached, setCached] = useState<CachedRepo[]>([]);
  const isStatic = mode === "static";

  useEffect(() => {
    if (!mode) return;
    void fetchCached(mode).then(setCached);
  }, [mode]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (value.trim()) onStart(value.trim());
  };

  return (
    <main className="relative z-10 mx-auto max-w-[1180px] px-6 pb-24 pt-10 sm:px-10">
      <header className="flex items-center justify-between">
        <div className="flex items-baseline gap-3">
          <span className="display text-[19px] tracking-tight">
            Repo Time Machine
          </span>
          <span className="micro hidden sm:inline">v0.1</span>
        </div>
        <span className="micro">
          {isStatic ? "static demo" : "public repos only"}
        </span>
      </header>

      <div className="mt-16 grid items-center gap-10 lg:mt-24 lg:grid-cols-[1.05fr_0.95fr] lg:gap-6">
        <div className="fade-up">
          <p className="micro mb-6">A codebase teaches itself</p>

          <h1 className="display-xl text-[46px] sm:text-[62px] lg:text-[70px]">
            Read a codebase
            <br />
            in the order it
            <br />
            <span className="relative inline-block">
              was written.
              <svg
                className="absolute -bottom-2 left-0 w-full"
                height="10"
                viewBox="0 0 300 10"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M2 7 C 60 2, 120 9, 180 4 S 280 3, 298 6"
                  fill="none"
                  stroke="var(--ember)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  opacity="0.85"
                />
              </svg>
            </span>
          </h1>

          <p className="mt-9 max-w-[46ch] text-[17px] leading-relaxed text-[var(--graphite)]">
            Opening an unfamiliar repository means facing four hundred files
            with no entry point. But the repository already contains its own
            curriculum: the commit history. This walks that history, finds the
            ten commits where the architecture actually appeared, and turns each
            one into a lesson.
          </p>

          <form onSubmit={submit} className="mt-10 max-w-[520px]">
            <label className="micro mb-3 block" htmlFor="repo">
              Repository
            </label>

            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="well flex-1 rounded-[3px]">
                <input
                  id="repo"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder="github.com/pallets/flask"
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full bg-transparent px-4 py-[13px] font-mono text-[14px] text-ink outline-none placeholder:text-[#a89f8e]"
                />
              </div>

              <button
                type="submit"
                disabled={!value.trim()}
                className="key3d key3d--primary shrink-0 rounded-[3px] border px-6 py-[13px] font-mono text-[13px] font-medium tracking-wide disabled:cursor-not-allowed"
              >
                Build the tour
              </button>
            </div>
          </form>

          {isStatic && (
            <p className="mt-4 max-w-[520px] text-[13.5px] leading-relaxed text-[var(--muted)]">
              This deployment is a static demo: the tours below were built
              ahead of time and ship as JSON, so there are no API keys and
              nothing to rate-limit. Clone the repo and run it locally to point
              it at any public repository.
            </p>
          )}

          {initialError && (
            <div className="mt-6 max-w-[520px] border-l-2 border-[var(--ember)] pl-4">
              <p className="text-[14px] font-medium text-ink">
                {initialError.message}
              </p>
              {initialError.hint && (
                <p className="mt-1 text-[13.5px] text-[var(--muted)]">
                  {initialError.hint}
                </p>
              )}
            </div>
          )}

          <div className="mt-10">
            <p className="micro mb-4">
              {isStatic ? "Pre-built tours" : "Start here"}
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                // Cached tours load instantly, so they lead.
                ...cached.map((c) => ({
                  slug: `${c.owner}/${c.name}`,
                  note: isStatic ? "ready to read" : "cached — opens instantly",
                })),
                // A static deploy can only serve what was baked in, so don't
                // advertise repositories it cannot build.
                ...(isStatic
                  ? []
                  : SUGGESTIONS.filter(
                      (s) =>
                        !cached.some(
                          (c) =>
                            `${c.owner}/${c.name}`.toLowerCase() ===
                            s.slug.toLowerCase(),
                        ),
                    )),
              ].map((s) => (
                <button
                  key={s.slug}
                  onClick={() => onStart(s.slug)}
                  className="key3d group rounded-[3px] border border-[var(--rule)] bg-[var(--card)] px-3 py-2 text-left"
                >
                  <span className="block font-mono text-[12.5px] text-ink">
                    {s.slug}
                  </span>
                  <span className="block text-[11px] text-[var(--muted)]">
                    {s.note}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="hidden lg:block">
          <HeroDeck />
        </div>
      </div>

      <section className="mt-28 grid gap-px rule-t bg-[var(--rule)] sm:grid-cols-3">
        {[
          {
            n: "01",
            h: "Sample the whole life",
            p: "Commits are read across the repository's entire history, not just the recent page. Most turning points happen in year one.",
          },
          {
            n: "02",
            h: "Score the turning points",
            p: "Message intent, new files, new directories, and diff size rank every candidate. Merges, lockfiles and typo fixes score themselves out.",
          },
          {
            n: "03",
            h: "Write the lesson",
            p: "Claude reads each surviving diff and writes what changed, why it mattered, and which files to open next.",
          },
        ].map((step) => (
          <div key={step.n} className="bg-[var(--paper)] px-1 pt-7 sm:px-6">
            <span className="numeral block text-[30px] text-[var(--ember)]">
              {step.n}
            </span>
            <h3 className="display mt-3 text-[18px]">{step.h}</h3>
            <p className="mt-2 max-w-[34ch] text-[14px] leading-relaxed text-[var(--muted)]">
              {step.p}
            </p>
          </div>
        ))}
      </section>
    </main>
  );
}
