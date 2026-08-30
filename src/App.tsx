import { useCallback, useEffect, useRef, useState } from "react";
import type { Tour } from "../shared/types";
import { buildTour, detectMode, type Mode } from "./lib/api";
import Building from "./components/Building";
import Floor from "./components/Floor";
import Landing from "./components/Landing";
import TourView from "./components/TourView";

type Screen =
  | { name: "landing"; error?: { message: string; hint?: string } | null }
  | { name: "building"; repo: string }
  | { name: "tour"; tour: Tour };

interface Stage {
  key: string;
  label: string;
  detail?: string;
}

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: "landing" });
  const [stages, setStages] = useState<Stage[]>([]);
  // Null until probed, so nothing renders a mode-dependent message too early.
  const [mode, setMode] = useState<Mode | null>(null);
  const abort = useRef<(() => void) | null>(null);

  useEffect(() => {
    void detectMode().then(setMode);
  }, []);

  const start = useCallback((repo: string, refresh = false) => {
    abort.current?.();
    setStages([]);
    setScreen({ name: "building", repo });
    window.scrollTo({ top: 0 });

    abort.current = buildTour(
      repo,
      {
        onStage: (stage) =>
          setStages((prev) => {
            // Replace the trailing entry when a stage reports new detail,
            // so the log shows one line per stage rather than one per tick.
            const last = prev[prev.length - 1];
            if (last && last.key === stage.key) {
              return [...prev.slice(0, -1), stage];
            }
            return [...prev, stage];
          }),
        onDone: (tour) => {
          setScreen({ name: "tour", tour });
          window.scrollTo({ top: 0 });
        },
        onError: (message, hint) =>
          setScreen({ name: "landing", error: { message, hint } }),
      },
      refresh,
      mode ?? "live",
    );
  }, [mode]);

  useEffect(() => () => abort.current?.(), []);

  const home = useCallback(() => {
    abort.current?.();
    setScreen({ name: "landing" });
    window.scrollTo({ top: 0 });
  }, []);

  return (
    <>
      <Floor />

      {screen.name === "landing" && (
        <Landing
          onStart={(repo) => start(repo)}
          initialError={screen.error}
          mode={mode}
        />
      )}

      {screen.name === "building" && (
        <Building repo={screen.repo} stages={stages} onCancel={home} />
      )}

      {screen.name === "tour" && (
        <TourView
          tour={screen.tour}
          mode={mode ?? "live"}
          onHome={home}
          onRebuild={() =>
            start(`${screen.tour.repo.owner}/${screen.tour.repo.name}`, true)
          }
        />
      )}
    </>
  );
}
