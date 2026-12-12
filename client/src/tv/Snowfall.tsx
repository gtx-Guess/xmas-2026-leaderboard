/**
 * Subtle snowfall behind everything: three tiled layers of soft dots, each sliding down by exactly
 * one tile height in a loop (seamless, transform-only, no JS). Hidden for prefers-reduced-motion.
 */
export function Snowfall() {
  return (
    <div className="tv-snow" aria-hidden>
      <div className="tv-snow-layer tv-snow-far" />
      <div className="tv-snow-layer tv-snow-mid" />
      <div className="tv-snow-layer tv-snow-near" />
    </div>
  );
}
