import React from 'react';

// Mimi: exactly the mobile character — a neon-green outlined heart on black,
// hollow "+" eyes (left bigger than the right), faint brow arcs, a straight
// little mouth line, a neon beauty-mark dot, dark glass interior with a soft
// green glow and the protein liquid rising inside. No halo, no black smudges.
export default function Mimi({ percent = 0, speaking = false, size = 320 }) {
  const pct = Math.max(0, Math.min(100, percent));
  const liquidY = 275 - (pct / 100) * 230;
  const bars = [10, 20, 30, 40, 30, 20, 10];
  const heart = 'M150 268 C52 200 26 142 26 94 C26 52 58 24 96 24 C122 24 142 38 150 58 C158 38 178 24 204 24 C242 24 274 52 274 94 C274 142 248 200 150 268 Z';
  return (
    <div className="mimi-wrap" style={{ width: size, height: size }} aria-label={`Mimi, ${Math.round(pct)}% of your goal`}>
      <svg viewBox="0 0 300 300" className="mimi-svg" role="img">
        <defs>
          <radialGradient id="innerGlow" cx="50%" cy="46%" r="55%">
            <stop offset="0%" stopColor="#1d7a3a" stopOpacity="0.55" />
            <stop offset="55%" stopColor="#0a3d1e" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.9" />
          </radialGradient>
          <linearGradient id="liquid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#39ff6a" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#03a34d" stopOpacity="0.5" />
          </linearGradient>
          <clipPath id="heartClip"><path d={heart} /></clipPath>
          <filter id="glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <g className="mimi-pulse">
          <path d={heart} fill="url(#innerGlow)" stroke="#7dff9a" strokeWidth="4.5" filter="url(#glow)" />
          <g clipPath="url(#heartClip)">
            <g className="mimi-liquid" style={{ transform: `translateY(${liquidY}px)` }}>
              <path className="mimi-wave" d="M-40 8 Q 10 -8 60 8 T 160 8 T 260 8 T 360 8 L360 320 L-40 320 Z" fill="url(#liquid)" />
              {[70, 115, 160, 205, 240].map((x, i) => (
                <circle key={x} cx={x} cy={70 + i * 34} r={3.5 + (i % 3) * 2} fill="#d8ffe9" opacity="0.5" className="mimi-bubble" style={{ animationDelay: `${i * 0.7}s` }} />
              ))}
            </g>
          </g>
          {/* faint brow arcs */}
          <path d="M84 84 Q112 70 140 84" fill="none" stroke="#39ff6a" strokeWidth="3" opacity="0.35" strokeLinecap="round" />
          <path d="M172 84 Q192 74 212 84" fill="none" stroke="#39ff6a" strokeWidth="3" opacity="0.35" strokeLinecap="round" />
          {/* hollow "+" eyes: left bigger, right smaller */}
          <g fill="rgba(0,0,0,0.55)" stroke="#a9ffc4" strokeWidth="4" filter="url(#glow)">
            <path className="mimi-eye" d="M102 92 h20 v18 h18 v20 h-18 v18 h-20 v-18 h-18 v-20 h18 Z" />
            <path className="mimi-eye" d="M186 100 h14 v12 h12 v14 h-12 v12 h-14 v-12 h-12 v-14 h12 Z" />
          </g>
          {/* beauty mark: neon dot */}
          <circle cx="214" cy="176" r="4" fill="#a9ffc4" />
          {/* mouth: straight little line; holographic waves only while speaking */}
          {speaking ? (
            <g filter="url(#glow)">
              {bars.map((h, i) => (
                <rect key={i} x={118 + i * 11} y={168 - h / 2} width="6" height={h} rx="3" fill="#7dff9a" className="mimi-bar" style={{ animationDelay: `${i * 0.09}s` }} />
              ))}
            </g>
          ) : (
            <path d="M112 164 Q150 172 188 164" fill="none" stroke="#a9ffc4" strokeWidth="5" strokeLinecap="round" filter="url(#glow)" />
          )}
        </g>
      </svg>
    </div>
  );
}
