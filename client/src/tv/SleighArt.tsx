/**
 * Original SVG: Santa in a cranberry sleigh with gold runners, pulled by three reindeer (the lead
 * one with a glowing red nose). Drawn facing right; flip with scaleX(-1) to fly the other way.
 * Bold shapes and a dark outline so it reads from across a room.
 */

const INK = '#2a1408';
const FUR = '#8a5a34';
const FUR_DARK = '#6b4226';
const FUR_LIGHT = '#d9b88a';
const ANTLER = '#e8d3a8';

function Reindeer({ x, y, lead = false, phase = 0 }: { x: number; y: number; lead?: boolean; phase?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(1.12)`}>
      <g className="sleigh-deer" style={{ animationDelay: `${-phase}s` }}>
        {/* far legs (darker, behind body) */}
        <g className="sleigh-leg sleigh-leg-front" style={{ animationDelay: `${-phase - 0.12}s` }}>
          <path d="M22 4 L36 14 L50 10" stroke={FUR_DARK} />
          <path d="M50 10 l5 -2" stroke={INK} />
        </g>
        <g className="sleigh-leg sleigh-leg-back" style={{ animationDelay: `${-phase - 0.12}s` }}>
          <path d="M-22 4 L-40 12 L-56 8" stroke={FUR_DARK} />
          <path d="M-56 8 l-5 -1" stroke={INK} />
        </g>

        {/* antlers (far one first) */}
        <g stroke={ANTLER} strokeWidth="3.6" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M47 -50 C49 -62 47 -72 39 -80 M48 -62 L57 -68 M44 -72 L47 -83 M41 -77 L33 -82" opacity="0.75" />
          <path d="M41 -50 C37 -62 31 -68 21 -72 M36 -61 L35 -72 M30 -66 L25 -78 M25 -70 L15 -68" />
        </g>

        {/* body + neck + head silhouette */}
        <path
          d="M-34 -6 C-32 -18 -16 -20 0 -19 C10 -19 18 -22 23 -30 C27 -38 32 -46 38 -50
             C44 -54 52 -53 56 -49 L68 -41 C72 -38 71 -34 66 -33 L56 -33
             C50 -31 44 -24 40 -12 C37 2 28 14 14 15 C0 16 -16 15 -26 12 C-34 9 -36 2 -34 -6 Z"
          fill={FUR}
          stroke={INK}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {/* pale belly & muzzle */}
        <path d="M-24 9 C-10 13 6 13 18 9 C10 6 -10 6 -24 9 Z" fill={FUR_LIGHT} />
        <path d="M58 -48 L67 -41 C69 -39 68 -36 65 -36 L58 -36 C60 -40 60 -44 58 -48 Z" fill={FUR_LIGHT} />
        {/* ear */}
        <path d="M44 -50 C38 -57 31 -57 26 -55 C30 -50 37 -48 44 -48 Z" fill={FUR_DARK} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        {/* tail */}
        <path d="M-33 -8 C-40 -14 -44 -12 -42 -6 C-40 -4 -36 -4 -33 -6 Z" fill="#f6f3ec" stroke={INK} strokeWidth="1.5" />
        {/* eye */}
        <circle cx="53" cy="-45" r="2.8" fill={INK} />
        <circle cx="53.9" cy="-45.9" r="1" fill="#fff" />

        {/* harness: cranberry collar with gold bells */}
        <path d="M24 -30 C31 -22 36 -14 39 -4" stroke="#b3202f" strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M-6 -18 C-6 -6 -4 4 -2 12" stroke="#b3202f" strokeWidth="5" fill="none" strokeLinecap="round" />
        <circle cx="31" cy="-19" r="3.4" fill="#e2b64a" stroke={INK} strokeWidth="1" />
        <circle cx="36" cy="-10" r="3.4" fill="#e2b64a" stroke={INK} strokeWidth="1" />
        <circle cx="-4" cy="0" r="3" fill="#e2b64a" stroke={INK} strokeWidth="1" />

        {/* near legs */}
        <g className="sleigh-leg sleigh-leg-front">
          <path d="M18 6 L30 18 L46 16" stroke={FUR} />
          <path d="M46 16 l6 -1" stroke={INK} />
        </g>
        <g className="sleigh-leg sleigh-leg-back">
          <path d="M-26 6 L-42 16 L-58 16" stroke={FUR} />
          <path d="M-58 16 l-6 0" stroke={INK} />
        </g>

        {/* nose */}
        {lead ? (
          <>
            <circle cx="68" cy="-39" r="10" fill="#ff4a4a" opacity="0.35" className="sleigh-nose-glow" />
            <circle cx="68" cy="-39" r="5" fill="#ff3b3b" stroke={INK} strokeWidth="1.2" />
            <circle cx="66.6" cy="-40.6" r="1.5" fill="#ffd0d0" />
          </>
        ) : (
          <circle cx="68" cy="-39" r="3.4" fill={INK} />
        )}
      </g>
    </g>
  );
}

export function SleighArt() {
  return (
    <svg className="sleigh-art" viewBox="0 0 680 230" aria-hidden focusable="false">
      <defs>
        <linearGradient id="sleigh-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d23444" />
          <stop offset="0.6" stopColor="#b3202f" />
          <stop offset="1" stopColor="#841723" />
        </linearGradient>
        <linearGradient id="sleigh-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff1c2" />
          <stop offset="0.45" stopColor="#e2b64a" />
          <stop offset="1" stopColor="#a87a22" />
        </linearGradient>
        <linearGradient id="sleigh-coat" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e23a3a" />
          <stop offset="1" stopColor="#b01e22" />
        </linearGradient>
      </defs>

      {/* traces: gold lines from the sleigh to each reindeer's harness */}
      <g stroke="#e2b64a" strokeWidth="2.6" fill="none" strokeLinecap="round">
        {/* reins from Santa's mitten to the first collar */}
        <path d="M156 100 C210 84 290 92 334 104" />
        {/* traces: sleigh front -> girth strap, collar -> next girth strap */}
        <path d="M232 130 C256 134 276 134 296 134" />
        <path d="M339 106 C370 104 396 110 420 114" />
        <path d="M466 92 C496 88 522 90 546 94" />
      </g>

      {/* reindeer: rear first so the leader overlaps */}
      <Reindeer x={304} y={134} phase={0.25} />
      <Reindeer x={428} y={116} phase={0.12} />
      <Reindeer x={552} y={98} lead />

      {/* sack of presents behind Santa */}
      <g stroke={INK} strokeWidth="2.5" strokeLinejoin="round">
        <rect x="30" y="58" width="34" height="30" rx="3" fill="#2f8a5a" transform="rotate(-12 47 73)" />
        <path d="M36 62 l20 -4 M46 56 l4 30" stroke="#e2b64a" strokeWidth="4" transform="rotate(-12 47 73)" />
        <rect x="60" y="48" width="26" height="26" rx="3" fill="#e2b64a" transform="rotate(8 73 61)" />
        <path d="M73 48 v26" stroke="#b3202f" strokeWidth="4" transform="rotate(8 73 61)" />
        <path d="M26 112 C18 92 28 76 50 72 C70 70 86 80 88 100 C90 112 80 118 56 118 C40 118 30 118 26 112 Z" fill="#8b5a2b" />
        <path d="M44 74 C50 70 58 70 64 74" stroke="#e2b64a" strokeWidth="3" fill="none" />
      </g>

      {/* Santa */}
      <g stroke={INK} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
        {/* body */}
        <path d="M86 118 C82 94 92 74 114 70 C134 68 146 82 148 100 L150 118 Z" fill="url(#sleigh-coat)" />
        {/* arm reaching to the reins */}
        <path d="M120 90 C132 96 142 100 152 100" stroke="#b01e22" strokeWidth="13" fill="none" />
        <path d="M120 90 C132 96 142 100 152 100" stroke={INK} strokeWidth="0" fill="none" />
        <circle cx="155" cy="101" r="6.5" fill={INK} />
        <path d="M145 95 v12" stroke="#f6f3ec" strokeWidth="5" />
        {/* head */}
        <circle cx="122" cy="54" r="15" fill="#f2c7a5" />
        {/* beard */}
        <path d="M107 56 C106 76 116 88 126 88 C138 86 142 72 138 56 C132 62 114 62 107 56 Z" fill="#f6f3ec" />
        {/* moustache + nose + eye */}
        <path d="M118 62 C122 58 128 58 136 62 C130 66 124 66 118 62 Z" fill="#fff" strokeWidth="1.6" />
        <circle cx="134" cy="56" r="3.4" fill="#e98a7a" strokeWidth="1.4" />
        <circle cx="128" cy="50" r="1.8" fill={INK} stroke="none" />
        {/* hat */}
        <path d="M104 46 C104 26 120 16 136 22 C148 26 154 36 150 44 C138 34 124 34 112 44 Z" fill="url(#sleigh-coat)" />
        <path d="M136 22 C146 18 156 22 160 32" stroke="#b01e22" strokeWidth="9" fill="none" />
        <circle cx="161" cy="35" r="7" fill="#f6f3ec" />
        <path d="M104 47 C116 38 136 38 146 46" stroke="#f6f3ec" strokeWidth="9" fill="none" />
        {/* belt */}
        <path d="M88 104 C106 108 130 108 148 104" stroke="#1a0f08" strokeWidth="7" fill="none" />
        <rect x="112" y="100" width="12" height="10" rx="2" fill="none" stroke="#e2b64a" strokeWidth="2.6" />
      </g>

      {/* sleigh body */}
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path
          d="M22 70 C10 70 6 82 14 92 C20 100 22 112 26 140 C30 160 44 170 70 170 L170 170
             C196 170 206 156 208 140 C212 124 222 118 232 122 C240 126 236 136 228 134
             C230 120 216 112 200 118 C186 124 176 120 150 120 L86 120 C60 120 44 112 40 90
             C38 76 32 70 22 70 Z"
          fill="url(#sleigh-body)"
        />
        {/* gold trim & scroll */}
        <path d="M40 132 C70 140 140 140 196 134" stroke="url(#sleigh-gold)" strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M22 76 C14 80 16 90 24 90 C30 90 30 82 24 82" stroke="#e2b64a" strokeWidth="3.4" fill="none" strokeLinecap="round" />
        <path d="M60 150 C66 144 76 144 80 150 C84 156 94 156 100 150" stroke="#e2b64a" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <path d="M120 150 C126 144 136 144 140 150 C144 156 154 156 160 150" stroke="#e2b64a" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      </g>

      {/* runners */}
      <g stroke={INK} strokeWidth="2" fill="url(#sleigh-gold)" strokeLinejoin="round">
        <rect x="58" y="168" width="8" height="22" />
        <rect x="160" y="168" width="8" height="22" />
        <path d="M14 186 L214 186 C236 186 248 176 246 162 C244 150 230 148 226 158 C230 154 238 158 236 166 C234 176 224 180 212 180 L14 180 C8 180 8 186 14 186 Z" />
      </g>
    </svg>
  );
}
