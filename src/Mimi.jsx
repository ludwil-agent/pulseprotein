import React from 'react';

// Mimi: a neon-green glass heart that fills up with your protein, holographic
// "+" eyes (one bigger than the other), a holographic wave mouth that only
// moves in sync with her voice, a beauty mark, a clean halo, no black smudges
// and no dashed line under the mouth.
export default function Mimi({ percent = 0, speaking = false, size = 320 }) {
  const pct = Math.max(0, Math.min(100, percent));
  // Heart in a 300x300 viewBox; the liquid rises from y=275 (0%) to y=45 (100%).
  const liquidY = 275 - (pct / 100) * 230;
  const bars = [10, 20, 30, 40, 30, 20, 10];
  return (
    <div className="mimi-wrap" style={{ width: size, height: size }} aria-label={`Mimi, ${Math.round(pct)}% of your goal`}>
      <svg viewBox="0 0 300 300" className="mimi-svg" role="img">
        <defs>
          <linearGradient id="glass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#baffd9" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#19f07c" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#03a34d" stopOpacity="0.22" />
          </linearGradient>
          <linearGradient id="liquid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7dffb0" />
            <stop offset="45%" stopColor="#19f07c" />
            <stop offset="100%" stopColor="#00a653" />
          </linearGradient>
          <linearGradient id="holo" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#39ff9a" />
            <stop offset="55%" stopColor="#7dffce" />
            <stop offset="100%" stopColor="#25e6ff" />
          </linearGradient>
          <clipPath id="heartClip">
            <path d="M150 262 C60 196 34 140 34 96 C34 56 63 30 98 30 C123 30 142 43 150 60 C158 43 177 30 202 30 C237 30 266 56 266 96 C266 140 240 196 150 262 Z" />
          </clipPath>
          <filter id="glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* clean halo */}
        <ellipse cx="150" cy="38" rx="58" ry="13" fill="none" stroke="#f5c86b" strokeWidth="4" opacity="0.9" filter="url(#glow)" className="mimi-halo" />

        <g className="mimi-pulse">
          {/* glass */}
          <path d="M150 262 C60 196 34 140 34 96 C34 56 63 30 98 30 C123 30 142 43 150 60 C158 43 177 30 202 30 C237 30 266 56 266 96 C266 140 240 196 150 262 Z"
            fill="url(#glass)" stroke="#39ff9a" strokeWidth="5" filter="url(#glow)" />
          {/* liquid with wave and bubbles */}
          <g clipPath="url(#heartClip)">
            <g className="mimi-liquid" style={{ transform: `translateY(${liquidY}px)` }}>
              <path className="mimi-wave" d="M-40 8 Q 10 -8 60 8 T 160 8 T 260 8 T 360 8 L360 320 L-40 320 Z" fill="url(#liquid)" opacity="0.92" />
              {[70, 115, 160, 205, 240].map((x, i) => (
                <circle key={x} cx={x} cy={70 + i * 34} r={4 + (i % 3) * 2} fill="#d8ffe9" opacity="0.55" className="mimi-bubble" style={{ animationDelay: `${i * 0.7}s` }} />
              ))}
            </g>
            {/* glass shine */}
            <ellipse cx="92" cy="86" rx="30" ry="52" fill="#ffffff" opacity="0.16" transform="rotate(-18 92 86)" />
          </g>

          {/* "+" eyes: left bigger, right smaller */}
          <g stroke="url(#holo)" strokeLinecap="round" filter="url(#glow)" className="mimi-eyes">
            <g className="mimi-eye">
              <line x1="92" y1="118" x2="132" y2="118" strokeWidth="11" />
              <line x1="112" y1="98" x2="112" y2="138" strokeWidth="11" />
            </g>
            <g className="mimi-eye">
              <line x1="176" y1="118" x2="204" y2="118" strokeWidth="9" />
              <line x1="190" y1="104" x2="190" y2="132" strokeWidth="9" />
            </g>
          </g>

          {/* beauty mark */}
          <circle cx="216" cy="152" r="4.5" fill="#0b3d22" opacity="0.85" />

          {/* mouth: holographic waves only while speaking; quiet, a little smile */}
          {speaking ? (
            <g className="mimi-mouth-wave" filter="url(#glow)">
              {bars.map((h, i) => (
                <rect key={i} x={118 + i * 11} y={168 - h / 2} width="6" height={h} rx="3"
                  fill="url(#holo)" className="mimi-bar" style={{ animationDelay: `${i * 0.09}s` }} />
              ))}
            </g>
          ) : (
            <path d="M126 162 Q150 182 176 162" fill="none" stroke="url(#holo)" strokeWidth="7"
              strokeLinecap="round" filter="url(#glow)" />
          )}
        </g>
      </svg>
    </div>
  );
}
