import { useScrollY } from "../hooks/use3d";

/**
 * The receding grid plane that sits behind every screen. It is a real 3D
 * rotation, and the grid scrolls along it, so the page reads as depth rather
 * than a flat texture.
 */
export default function Floor() {
  const y = useScrollY();

  return (
    <div className="floor" aria-hidden="true">
      <div
        className="floor__plane"
        style={{ backgroundPosition: `0px ${y * 0.35}px` }}
      />
    </div>
  );
}
