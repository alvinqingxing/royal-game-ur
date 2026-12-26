import React from 'react';

interface TetrahedralDiceProps {
  faces: boolean[];
  rolling: boolean;
  zeroCountsAsFour: boolean;
  rawRoll: number | null;
  effectiveRoll: number | null;
  compact?: boolean;
}

export const TetrahedralDice: React.FC<TetrahedralDiceProps> = ({
  faces,
  rolling,
  zeroCountsAsFour,
  rawRoll,
  effectiveRoll,
  compact = false,
}) => {
  const isZeroPromoted = rawRoll === 0 && zeroCountsAsFour;

  return (
    <div className={`flex items-center justify-center ${compact ? 'gap-2' : 'gap-3'}`}>
      <div
        className={`flex items-center ${compact ? 'gap-1.5' : 'gap-2.5 sm:gap-3'}`}
        aria-label={`Dice showing ${effectiveRoll ?? 'ready'}`}
      >
        {faces.map((marked, idx) => (
          <div
            key={idx}
            className={`${compact ? 'w-7 h-7 sm:w-9 sm:h-9' : 'w-11 h-11 sm:w-12 sm:h-12'} relative ${
              rolling ? 'animate-die-tumble' : ''
            }`}
            style={{ animationDelay: `${idx * 45}ms` }}
          >
            <svg viewBox="0 0 64 60" className="w-full h-full drop-shadow-[0_3px_4px_rgba(0,0,0,0.45)]" aria-hidden="true">
              {/* Shadow base */}
              <ellipse cx="32" cy="54" rx="22" ry="4" fill="#000000" fillOpacity="0.35" />
              {/* Left sunlit pyramid face */}
              <polygon
                points="32,6 6,50 32,54"
                fill={marked ? '#EDE4D3' : '#322A25'}
                stroke={marked ? '#B88B32' : '#574B42'}
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              {/* Right shaded pyramid face */}
              <polygon
                points="32,6 58,50 32,54"
                fill={marked ? '#CFC1AA' : '#211C18'}
                stroke={marked ? '#8E6D28' : '#433932'}
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              {/* Marked apex tip */}
              {marked ? (
                <>
                  <polygon points="32,6 24,20 32,22" fill="#ECC36B" />
                  <polygon points="32,6 40,20 32,22" fill="#C99838" />
                  <circle cx="32" cy="14" r="3" fill="#B83B2C" />
                </>
              ) : (
                <circle cx="32" cy="36" r="2.5" fill="#5E5248" fillOpacity="0.6" />
              )}
            </svg>
          </div>
        ))}
      </div>

      {/* Numeric total with tabular alignment */}
      <div
        className={`flex flex-col items-start border-l border-[#3B322A] ${
          compact ? 'min-w-[40px] pl-1.5' : 'min-w-[54px] pl-1'
        }`}
      >
        <span
          className={`font-mono tabular-nums font-semibold leading-none text-[#F1EAE0] ${
            compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
          }`}
        >
          {rolling ? '—' : effectiveRoll !== null ? effectiveRoll : '·'}
        </span>
        <span className={`${compact ? 'text-[10px]' : 'text-[11px]'} text-[#B4A796] mt-0.5 whitespace-nowrap`}>
          {rolling
            ? 'Rolling'
            : isZeroPromoted
            ? '0 → 4'
            : effectiveRoll === 0
            ? 'No move'
            : effectiveRoll !== null
            ? effectiveRoll === 1
              ? '1 step'
              : `${effectiveRoll} steps`
            : `${faces.length} dice`}
        </span>
      </div>
    </div>
  );
};
