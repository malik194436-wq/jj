import React from 'react';
import { BucketItem, SAND_COLORS } from '../game/types';

interface Bucket3DProps {
  bucket: BucketItem;
  isActive: boolean;
  isReceiving: boolean;
  compact?: boolean;
}

const BOX_SPRITES: Record<number, { src: string; filter?: string }> = {
  1: { src: '/assets/buckets/bucket_orange.png' },
  2: { src: '/assets/buckets/bucket_green.png' },
  3: {
    src: '/assets/buckets/bucket_yellow.png',
    filter: 'saturate(0.24) brightness(1.18) contrast(0.96)',
  },
  4: { src: '/assets/buckets/bucket_purple.png' },
  5: { src: '/assets/buckets/bucket_yellow.png' },
  6: {
    src: '/assets/buckets/bucket_purple.png',
    filter: 'hue-rotate(-72deg) saturate(1.12) brightness(1.06)',
  },
  7: {
    src: '/assets/buckets/bucket_purple.png',
    filter: 'hue-rotate(60deg) saturate(1.18) brightness(1.05)',
  },
  8: {
    src: '/assets/buckets/bucket_green.png',
    filter: 'hue-rotate(54deg) saturate(0.95) brightness(1.04)',
  },
};

export const Bucket3D: React.FC<Bucket3DProps> = ({
  bucket,
  isActive,
  isReceiving,
  compact = false,
}) => {
  const sprite = BOX_SPRITES[bucket.colorId] || BOX_SPRITES[1];
  const def = SAND_COLORS[bucket.colorId] || SAND_COLORS[1];
  const fillRatio =
    bucket.capacity > 0
      ? Math.min(1, Math.max(0, 1 - bucket.remaining / bucket.capacity))
      : 0;

  const shadow = isActive
    ? 'drop-shadow(0 4px 6px rgba(32, 20, 72, 0.3))'
    : 'drop-shadow(0 2px 3px rgba(32, 20, 72, 0.22))';

  return (
    <div
      className={`relative w-full select-none flex items-end justify-center transition-transform duration-150 ${
        isActive ? 'z-10' : 'scale-[0.95]'
      } ${isActive && isReceiving ? 'animate-bucket-receive' : ''} ${
        isActive && bucket.justPromoted ? 'animate-bucket-pop' : ''
      }`}
      style={{
        height: compact ? 46 : 64,
      }}
    >
      <div className="relative h-full w-full flex items-end justify-center">
        <img
          src={sprite.src}
          alt={def.name}
          draggable={false}
          className="h-full w-auto max-w-full object-contain pointer-events-none select-none"
          style={{
            filter: sprite.filter ? `${sprite.filter} ${shadow}` : shadow,
          }}
        />

        {/* Active pouring sand glow inside the open top cavity */}
        {isActive && isReceiving && (
          <div
            className="pointer-events-none absolute left-[12%] right-[12%] top-[7%] h-[32%] rounded-full animate-pulse"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(255,255,255,0.68) 0%, transparent 74%)',
            }}
          />
        )}

        {/* Rising textured granular sand dune visibly filling the open box mouth */}
        {isActive && fillRatio > 0.02 && (
          <div
            className="pointer-events-none absolute left-[12%] right-[12%] top-[8%] h-[32%] overflow-hidden"
            style={{
              borderRadius: '10px 10px 8px 8px',
            }}
          >
            <div
              className="absolute inset-x-[-6%] bottom-0 transition-transform duration-150 origin-bottom"
              style={{
                height: '105%',
                borderRadius: '50% 50% 20% 20% / 58% 58% 15% 15%',
                background: `
                  radial-gradient(circle at 22% 38%, rgba(255,255,255,0.55) 1.2px, transparent 1.6px),
                  radial-gradient(circle at 52% 28%, rgba(0,0,0,0.12) 1.1px, transparent 1.5px),
                  radial-gradient(circle at 74% 46%, rgba(255,255,255,0.48) 1.2px, transparent 1.6px),
                  radial-gradient(circle at 38% 64%, rgba(0,0,0,0.1) 1.1px, transparent 1.6px),
                  radial-gradient(circle at 64% 72%, rgba(255,255,255,0.45) 1.2px, transparent 1.6px),
                  radial-gradient(ellipse at 50% 18%, ${def.lightHex} 0%, ${def.hex} 62%, ${def.darkHex} 100%)
                `,
                backgroundSize: '14px 12px, 16px 14px, 12px 12px, 15px 15px, 13px 11px, 100% 100%',
                transform: `scaleY(${Math.min(1, 0.14 + fillRatio * 0.88)})`,
                boxShadow:
                  fillRatio >= 0.82
                    ? `0 -2px 8px rgba(255,255,255,0.85), inset 0 2px 3px rgba(255,255,255,0.65)`
                    : 'inset 0 2px 2px rgba(255,255,255,0.5)',
              }}
            />
          </div>
        )}

        {/* Crisp cartoon-outlined countdown number centered on the front face */}
        <div
          className="pointer-events-none absolute inset-x-0 flex items-center justify-center"
          style={{ bottom: compact ? '13%' : '12%' }}
        >
          <span
            className={`font-display font-bold tabular-nums leading-none tracking-tight text-white text-stroke-sprite ${
              compact ? 'text-[16px]' : 'text-[21px]'
            }`}
          >
            {Math.max(0, bucket.remaining)}
          </span>
        </div>
      </div>
    </div>
  );
};
