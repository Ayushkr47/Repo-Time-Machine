interface Stage {
  key: string;
  label: string;
  detail?: string;
}

const PIPELINE = [
  { key: "repo", face: "fetch" },
  { key: "structure", face: "orient" },
  { key: "history", face: "sample" },
  { key: "rank", face: "rank" },
  { key: "diffs", face: "read" },
  { key: "write", face: "write" },
];

const SIZE = 168;

interface Props {
  repo: string;
  stages: Stage[];
  onCancel: () => void;
}

/**
 * The build takes twenty to sixty seconds, so this shows the actual pipeline
 * rather than a spinner. The cube's four faces are the stages of the run.
 */
export default function Building({ repo, stages, onCancel }: Props) {
  const current = stages[stages.length - 1];
  const faces = ["orient", "rank", "read", "write"];

  return (
    <main className="relative z-10 mx-auto flex min-h-screen max-w-[1180px] flex-col items-center justify-center px-6 py-16">
      <div
        className="scene-near mb-16"
        style={{ width: SIZE, height: SIZE }}
        aria-hidden="true"
      >
        <div className="cube h-full w-full">
          {faces.map((face, i) => (
            <div
              key={face}
              className="cube__face"
              style={{
                transform: `rotateY(${i * 90}deg) translateZ(${SIZE / 2}px)`,
              }}
            >
              <span className="display text-[22px] tracking-tight text-ink">
                {face}
              </span>
            </div>
          ))}
        </div>
      </div>

      <p className="micro">Building the tour</p>
      <h1 className="display mt-3 text-center text-[30px] sm:text-[36px]">
        {repo}
      </h1>

      <p
        className="mt-4 min-h-[24px] text-center font-mono text-[13px] text-[var(--muted)]"
        aria-live="polite"
      >
        {current ? (
          <>
            {current.label}
            {current.detail ? (
              <span className="text-[var(--ember)]"> — {current.detail}</span>
            ) : null}
          </>
        ) : (
          "opening the stream…"
        )}
      </p>

      <ol className="mt-14 w-full max-w-[430px] space-y-px">
        {PIPELINE.map((step) => {
          const seen = stages.find((s) => s.key === step.key);
          const isCurrent = current?.key === step.key;
          const done = !!seen && !isCurrent;

          return (
            <li
              key={step.key}
              className="flex items-center gap-4 rule-b py-3 transition-opacity duration-500"
              style={{ opacity: seen ? 1 : 0.32 }}
            >
              <span
                className="inline-block h-[7px] w-[7px] rounded-full transition-all duration-500"
                style={{
                  background: isCurrent
                    ? "var(--ember)"
                    : done
                      ? "var(--pine)"
                      : "var(--rule)",
                  transform: isCurrent ? "scale(1.6)" : "scale(1)",
                }}
              />
              <span className="flex-1 font-mono text-[12.5px] text-ink">
                {seen?.label ?? step.key}
              </span>
              <span className="font-mono text-[11px] text-[var(--muted)]">
                {isCurrent ? "running" : done ? "done" : "queued"}
              </span>
            </li>
          );
        })}
      </ol>

      <button
        onClick={onCancel}
        className="micro mt-12 transition-colors hover:text-[var(--ember)]"
      >
        cancel
      </button>
    </main>
  );
}
