import React from 'react';
import { Coins, Plus } from 'lucide-react';
import { POWER_UP_COSTS, PowerUpType } from '../game/types';

interface PowerUpBarProps {
  counts: Record<PowerUpType, number>;
  coins: number;
  magnetTimeLeft: number;
  disabled: boolean;
  onUsePowerUp: (type: PowerUpType) => void;
}

export const PowerUpBar: React.FC<PowerUpBarProps> = ({
  counts,
  coins,
  magnetTimeLeft,
  disabled,
  onUsePowerUp,
}) => {
  const items: {
    type: PowerUpType;
    label: string;
    ringGrad: string;
    icon: React.ReactNode;
  }[] = [
    {
      type: 'magnet',
      label: 'Magnet',
      ringGrad: 'linear-gradient(180deg, #FFE46B 0%, #F59E0B 100%)',
      icon: (
        <svg viewBox="0 0 48 48" className="w-9 h-9 drop-shadow-sm">
          <path
            d="M11 10h9v14a4 4 0 0 0 8 0V10h9v14c0 7.18-5.82 13-13 13s-13-5.82-13-13V10z"
            fill="#EF4444"
            stroke="#591717"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <rect x="11" y="10" width="9" height="7" rx="1.5" fill="#E2E8F0" stroke="#334155" strokeWidth="2" />
          <rect x="28" y="10" width="9" height="7" rx="1.5" fill="#E2E8F0" stroke="#334155" strokeWidth="2" />
          <path d="M16 25c0 4.4 3.6 8 8 8" stroke="#FCA5A5" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          <path d="M19 6l2-3M29 6l-2-3M24 7V3" stroke="#38BDF8" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      type: 'shuffle',
      label: 'Sort',
      ringGrad: 'linear-gradient(180deg, #A78BFA 0%, #7C3AED 100%)',
      icon: (
        <svg viewBox="0 0 48 48" className="w-9 h-9 drop-shadow-sm">
          <path
            d="M11 17h11l8 14h7"
            fill="none"
            stroke="#FDE047"
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M11 31h11l8-14h7"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M33 11l7 6-7 6z" fill="#38BDF8" stroke="#1E3A8A" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M33 25l7 6-7 6z" fill="#FDE047" stroke="#854D0E" strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="13" cy="17" r="3.6" fill="#F472B6" stroke="#831843" strokeWidth="1.5" />
          <circle cx="13" cy="31" r="3.6" fill="#4ADE80" stroke="#14532D" strokeWidth="1.5" />
        </svg>
      ),
    },
    {
      type: 'rocket',
      label: 'Clear',
      ringGrad: 'linear-gradient(180deg, #60A5FA 0%, #2563EB 100%)',
      icon: (
        <svg viewBox="0 0 48 48" className="w-9 h-9 drop-shadow-sm">
          <path d="M16 32l-7 7 3-10z" fill="#FBBF24" stroke="#92400E" strokeWidth="1.8" strokeLinejoin="round" />
          <path
            d="M20 28c-2-8 5-19 16-20-1 11-12 18-20 16l4 4z"
            fill="#F8FAFC"
            stroke="#1E293B"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M29 11l8 8c-2 2-4 3-6 4l-6-6c1-2 2-4 4-6z" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1.5" />
          <circle cx="24" cy="24" r="3.8" fill="#38BDF8" stroke="#0F172A" strokeWidth="1.8" />
          <path d="M16 21l-5 2 3 5M27 32l-2 5-5-3" fill="#EC4899" stroke="#831843" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      ),
    },
  ];

  return (
    <div className="relative z-20 w-full flex items-center justify-center gap-5 px-4 pt-1 pb-2">
      {items.map((item) => {
        const count = counts[item.type];
        const cost = POWER_UP_COSTS[item.type];
        const canAfford = coins >= cost;
        const isMagnetActive = item.type === 'magnet' && magnetTimeLeft > 0;
        const isDisabled = disabled || (count <= 0 && !canAfford);

        return (
          <button
            key={item.type}
            type="button"
            onClick={() => onUsePowerUp(item.type)}
            disabled={isDisabled}
            aria-label={count > 0 ? `${item.label} (${count} left)` : `Buy ${item.label} for ${cost} coins`}
            className={`group relative flex flex-col items-center focus:outline-none focus-visible:ring-4 focus-visible:ring-white/80 rounded-full transition-transform duration-150 ${
              isDisabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer active:scale-92 hover:scale-105'
            }`}
          >
            {/* Outer crisp white & glossy colored 3D ring matching video */}
            <div
              className={`relative w-[70px] h-[70px] rounded-full p-[3px] bg-white ${
                isMagnetActive ? 'animate-pulse ring-4 ring-amber-300/90' : ''
              }`}
              style={{
                boxShadow:
                  '0 5px 0 rgba(53, 38, 108, 0.48), 0 10px 22px rgba(40, 26, 86, 0.42)',
              }}
            >
              <div
                className="w-full h-full rounded-full p-[4px]"
                style={{
                  background: item.ringGrad,
                  boxShadow: 'inset 0 2px 3px rgba(255,255,255,0.72)',
                }}
              >
                {/* Inner crisp pearl button well */}
                <div
                  className="w-full h-full rounded-full flex items-center justify-center"
                  style={{
                    background: 'radial-gradient(circle at 50% 25%, #FFFFFF 0%, #EFEBFD 72%, #DBD5FA 100%)',
                    boxShadow: 'inset 0 2px 5px rgba(72, 58, 138, 0.22)',
                  }}
                >
                  {item.icon}
                </div>
              </div>

              {/* Active Magnet countdown pill */}
              {isMagnetActive && (
                <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-amber-500 text-white font-display font-bold text-[11px] px-1.5 py-0.5 rounded-full border-2 border-white shadow tabular-nums whitespace-nowrap">
                  {magnetTimeLeft.toFixed(1)}s
                </div>
              )}

              {/* Bottom-right stock or green + badge */}
              <div
                className="absolute -bottom-0.5 -right-0.5 min-w-[26px] h-[26px] px-1 rounded-full flex items-center justify-center border-2 border-white shadow-md font-display font-bold text-[12px] tabular-nums"
                style={{
                  background: count > 0
                    ? 'linear-gradient(180deg, #52EE52 0%, #16A34A 100%)'
                    : canAfford
                      ? 'linear-gradient(180deg, #FCD34D 0%, #D97706 100%)'
                      : '#94A3B8',
                  color: '#FFFFFF',
                }}
              >
                {count > 0 ? (
                  count
                ) : (
                  <span className="flex items-center gap-0.5">
                    <Plus className="w-3 h-3 stroke-[3.5]" />
                    <Coins className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
};
