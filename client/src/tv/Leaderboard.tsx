import { useLayoutEffect, useRef } from "react";
import type { LeaderboardEntry } from "../api";
import { Ornament, toneForRank } from "../components/Ornament";
import { useAutoScroll } from "./useAutoScroll";

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Full leaderboard: one compact row per player, auto-scrolling when it doesn't fit. */
export function Leaderboard({
  players,
  compact,
}: {
  players: LeaderboardEntry[];
  compact?: boolean;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const overflowing = useAutoScroll(viewportRef, listRef);
  const rowEls = useRef(new Map<string, HTMLLIElement>());
  const lastTops = useRef(new Map<string, number>());

  // FLIP: when the order changes, slide each row from where it was to where it is now.
  useLayoutEffect(() => {
    const tops = new Map<string, number>();
    rowEls.current.forEach((el, id) => tops.set(id, el.offsetTop));
    if (!reducedMotion()) {
      tops.forEach((top, id) => {
        const before = lastTops.current.get(id);
        if (before === undefined || before === top) return;
        rowEls.current
          .get(id)
          ?.animate(
            [
              { transform: `translate3d(0, ${before - top}px, 0)` },
              { transform: "translate3d(0, 0, 0)" },
            ],
            { duration: 900, easing: "cubic-bezier(.2,.8,.2,1)" },
          );
      });
    }
    lastTops.current = tops;
  });

  return (
    <>
      {/* Sits outside the scrolling area so it stays put while the rows auto-scroll. */}
      <h2 id="tv-board-label" className="tv-board-label">
        Leaderboard
      </h2>
      <div
        ref={viewportRef}
        className={`tv-board${overflowing ? " is-overflowing" : ""}${compact ? " is-compact" : ""}`}
      >
        <ol ref={listRef} className="tv-rows" aria-labelledby="tv-board-label">
          {players.map((p) => {
            const tone = toneForRank(p.rank, p.points);
            return (
              <li
                key={p.id}
                ref={(el) => {
                  if (el) rowEls.current.set(p.id, el);
                  else rowEls.current.delete(p.id);
                }}
                className={`tv-row tv-row-${tone}`}
              >
                <span className="tv-rank">{p.rank}</span>
                <Ornament
                  src={p.photoUrl}
                  alt=""
                  size={compact ? 46 : 54}
                  tone={tone}
                />
                <span className="tv-who">
                  <span className="tv-name">{p.name}</span>
                  {/* keyed by title so a new title fades in when titles rotate */}
                  <span key={p.title} className="tv-player-title">
                    {p.title}
                  </span>
                </span>
                <span
                  className={`tv-wins${p.points === 0 ? " is-zero" : ""}`}
                  aria-label={`${p.points} points`}
                >
                  {p.points}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </>
  );
}
