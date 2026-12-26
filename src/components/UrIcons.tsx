import React from 'react';
import { PlayerId, TileMotif } from '../game/types';

export const TileInlaySVG: React.FC<{ motif: TileMotif; isShared: boolean }> = ({ motif, isShared }) => {
  if (motif === 'rosette') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full pointer-events-none" aria-hidden="true">
        {/* Subtle lapis framing border */}
        <rect x="4" y="4" width="92" height="92" rx="6" fill="none" stroke="#1E4D8C" strokeWidth="3.5" strokeOpacity="0.85" />
        <rect x="11" y="11" width="78" height="78" rx="4" fill="#1E4D8C" fillOpacity="0.14" stroke="#B88B32" strokeWidth="1.5" strokeOpacity="0.7" />
        <g transform="translate(50 50)">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
            <g key={angle} transform={`rotate(${angle})`}>
              <path
                d="M0,-35 C7,-24 8,-13 0,-7 C-8,-13 -7,-24 0,-35 Z"
                fill="#1E4D8C"
                stroke="#B88B32"
                strokeWidth="1.2"
              />
              <circle cx="0" cy="-21" r="3" fill="#B83B2C" />
            </g>
          ))}
          <circle r="10.5" fill="#EDE4D3" stroke="#B88B32" strokeWidth="2.2" />
          <circle r="4.5" fill="#B83B2C" />
        </g>
      </svg>
    );
  }

  if (motif === 'eyes') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full pointer-events-none" aria-hidden="true">
        <rect x="5" y="5" width="90" height="90" rx="5" fill="none" stroke="#2D241E" strokeWidth="2" strokeOpacity="0.35" />
        {[
          [26, 26],
          [74, 26],
          [26, 74],
          [74, 74],
          [50, 50],
        ].map(([cx, cy], idx) => (
          <g key={idx}>
            <circle cx={cx} cy={cy} r="10.5" fill="#1E4D8C" fillOpacity={idx === 4 ? '0.9' : '0.68'} />
            <circle cx={cx} cy={cy} r="6.5" fill="#EDE4D3" />
            <circle cx={cx} cy={cy} r="3.4" fill="#2A231E" />
          </g>
        ))}
        <path d="M50 18 L50 32 M50 68 L50 82 M18 50 L32 50 M68 50 L82 50" stroke="#B83B2C" strokeWidth="2" strokeOpacity="0.55" />
      </svg>
    );
  }

  if (motif === 'dots5') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full pointer-events-none" aria-hidden="true">
        <rect x="5" y="5" width="90" height="90" rx="5" fill="none" stroke={isShared ? '#B83B2C' : '#2D241E'} strokeWidth="2" strokeOpacity="0.35" />
        <rect x="16" y="16" width="68" height="68" rx="3" fill="none" stroke="#1E4D8C" strokeWidth="1.2" strokeOpacity="0.35" strokeDasharray="4 4" />
        {[
          [30, 30],
          [70, 30],
          [30, 70],
          [70, 70],
          [50, 50],
        ].map(([cx, cy], idx) => (
          <g key={idx}>
            <circle cx={cx} cy={cy} r="7.5" fill={idx === 4 ? '#B83B2C' : '#2A231E'} fillOpacity="0.72" />
            <circle cx={cx} cy={cy} r="3.2" fill="#EDE4D3" />
          </g>
        ))}
      </svg>
    );
  }

  if (motif === 'cross') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full pointer-events-none" aria-hidden="true">
        <rect x="5" y="5" width="90" height="90" rx="5" fill="none" stroke="#2D241E" strokeWidth="2" strokeOpacity="0.35" />
        <g stroke="#1E4D8C" strokeOpacity="0.45" strokeWidth="2">
          <line x1="50" y1="14" x2="50" y2="86" />
          <line x1="14" y1="50" x2="86" y2="50" />
          <line x1="22" y1="22" x2="78" y2="78" />
          <line x1="78" y1="22" x2="22" y2="78" />
        </g>
        <rect x="34" y="34" width="32" height="32" transform="rotate(45 50 50)" fill="#EDE4D3" stroke="#B83B2C" strokeWidth="2.5" strokeOpacity="0.7" />
        <circle cx="50" cy="50" r="6" fill="#1E4D8C" fillOpacity="0.85" />
      </svg>
    );
  }

  if (motif === 'labyrinth') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full pointer-events-none" aria-hidden="true">
        <rect x="6" y="6" width="88" height="88" rx="5" fill="none" stroke="#2D241E" strokeWidth="2" strokeOpacity="0.32" />
        <rect x="18" y="18" width="64" height="64" fill="none" stroke="#1E4D8C" strokeWidth="2" strokeOpacity="0.42" />
        <rect x="30" y="30" width="40" height="40" fill="none" stroke="#B83B2C" strokeWidth="2" strokeOpacity="0.52" />
        <rect x="42" y="42" width="16" height="16" fill="#1E4D8C" fillOpacity="0.55" />
      </svg>
    );
  }

  // dots4 default
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full pointer-events-none" aria-hidden="true">
      <rect x="5" y="5" width="90" height="90" rx="5" fill="none" stroke="#2D241E" strokeWidth="2" strokeOpacity="0.3" />
      <rect x="20" y="20" width="60" height="60" rx="2" fill="none" stroke="#B88B32" strokeWidth="1.2" strokeOpacity="0.35" />
      {[
        [33, 33],
        [67, 33],
        [33, 67],
        [67, 67],
      ].map(([cx, cy], idx) => (
        <g key={idx}>
          <circle cx={cx} cy={cy} r="6.5" fill="#1E4D8C" fillOpacity="0.55" />
          <circle cx={cx} cy={cy} r="2.6" fill="#EDE4D3" />
        </g>
      ))}
    </svg>
  );
};

export const GameTokenSVG: React.FC<{
  player: PlayerId;
  sizeClass?: string;
  highlighted?: boolean;
  label?: string;
}> = ({ player, sizeClass = 'w-full h-full', highlighted = false, label }) => {
  const isLight = player === 'light';
  return (
    <svg viewBox="0 0 100 100" className={`${sizeClass} drop-shadow-[0_3px_5px_rgba(0,0,0,0.5)]`} aria-hidden="true">
      {/* Highlight halo */}
      {highlighted && (
        <circle cx="50" cy="50" r="46" fill="none" stroke="#ECC36B" strokeWidth="4.5" strokeOpacity="0.95" />
      )}
      {/* Outer beveled rim */}
      <circle
        cx="50"
        cy="50"
        r="40"
        fill={isLight ? '#D7C8AF' : '#16355F'}
        stroke={isLight ? '#7E6B50' : '#D4A446'}
        strokeWidth="3.5"
      />
      {/* Top disc surface */}
      <circle
        cx="50"
        cy="47"
        r="34"
        fill={isLight ? '#F7F1E6' : '#1E4D8C'}
        stroke={isLight ? '#FFFFFF' : '#3B78C4'}
        strokeWidth="1.5"
      />
      {/* Traditional 5 inlaid pips on Royal Game of Ur counters */}
      {[
        [50, 47],
        [34, 33],
        [66, 33],
        [34, 61],
        [66, 61],
      ].map(([cx, cy], idx) => (
        <circle
          key={idx}
          cx={cx}
          cy={cy}
          r={idx === 0 ? 6.2 : 4.8}
          fill={isLight ? (idx === 0 ? '#B83B2C' : '#1E4D8C') : idx === 0 ? '#ECC36B' : '#EDE4D3'}
          stroke={isLight ? '#1E4D8C' : '#122A4D'}
          strokeWidth={isLight && idx !== 0 ? '0' : '0.8'}
        />
      ))}
      {label && (
        <text x="50" y="53" textAnchor="middle" fill={isLight ? '#14110F' : '#FFFFFF'} fontSize="22" fontWeight="700">
          {label}
        </text>
      )}
    </svg>
  );
};
