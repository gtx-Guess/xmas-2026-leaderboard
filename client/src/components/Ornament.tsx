import type React from 'react';
import './Ornament.css';

export type OrnamentTone = 'gold' | 'silver' | 'bronze' | 'plain';

/** A player's photo hung in a round Christmas ornament with a metal cap. The signature visual of the app. */
export function Ornament({ src, alt, size, tone = 'plain' }: { src: string; alt: string; size: number; tone?: OrnamentTone }) {
  return (
    <span
      className={`ornament ornament-${tone}`}
      style={{ width: size, height: size * 1.12, '--ring-w': `${Math.max(3, Math.round(size * 0.06))}px` } as React.CSSProperties}
    >
      <span className="ornament-cap" />
      <img className="ornament-photo" src={src} alt={alt} width={size} height={size} />
    </span>
  );
}

/** Gold/silver/bronze for the top 3, but only once they have scored. */
export function toneForRank(rank: number, points: number): OrnamentTone {
  if (points === 0) return 'plain';
  return rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : 'plain';
}
