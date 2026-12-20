import { BucketItem, LevelDefinition } from './types';

export const GRID_W = 120;
/** Height of the pixel-sand picture itself */
export const ART_H = 126;
/** Empty open funnel chamber height directly below the picture (matches reference!) */
export const CHAMBER_H = 30;
export const GRID_H = ART_H + CHAMBER_H;

/**
 * Shared funnel wall mask for the bottom curved shield slope inside the empty chamber.
 * Exported so both level bucket counting and falling-sand physics agree 100%.
 */
export function isUpperFunnelWall(x: number, y: number, w = GRID_W, h = GRID_H): boolean {
  const slopeStart = h - 16;
  if (y < slopeStart) return false;
  const progress = (y - slopeStart) / 16; // 0..1
  // Smooth slightly curved funnel slope converging cleanly to central spout (width ~18 cells)
  const curved = Math.pow(progress, 0.85);
  const slopeInset = Math.floor(curved * 51);
  return x < slopeInset || x >= w - slopeInset;
}

const C = {
  ORANGE: 1,
  GREEN: 2,
  CREAM: 3,
  PURPLE: 4,
  YELLOW: 5,
  SKY: 6,
  CORAL: 7,
  TEAL: 8,
} as const;

/** Deterministic pseudo-random for crisp organic sand grain texture */
function hash(x: number, y: number, seed = 17): number {
  let n = x * 374761393 + y * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

class ArtCanvas {
  public colors = new Uint8Array(GRID_W * GRID_H);
  public shades = new Int8Array(GRID_W * GRID_H);
  private seed: number;

  constructor(seed: number) {
    this.seed = seed;
    for (let y = 0; y < ART_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        const idx = y * GRID_W + x;
        const r = hash(x, y, this.seed);
        this.shades[idx] = Math.round((r - 0.5) * 28);
      }
    }
  }

  set(x: number, y: number, colorId: number, shadeDelta = 0) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    // Keep strictly inside the upper artwork region so the bottom funnel chamber stays EMPTY at start!
    if (ix < 0 || ix >= GRID_W || iy < 0 || iy >= ART_H) return;
    const idx = iy * GRID_W + ix;
    this.colors[idx] = colorId;
    const base = Math.round((hash(ix, iy, this.seed) - 0.5) * 26);
    this.shades[idx] = Math.max(-95, Math.min(45, base + shadeDelta));
  }

  fill(colorId: number) {
    for (let y = 0; y < ART_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        this.set(x, y, colorId);
      }
    }
  }

  circle(cx: number, cy: number, r: number, colorId: number, shadeDelta = 0) {
    const r2 = r * r;
    const minX = Math.max(0, Math.floor(cx - r));
    const maxX = Math.min(GRID_W - 1, Math.ceil(cx + r));
    const minY = Math.max(0, Math.floor(cy - r));
    const maxY = Math.min(GRID_H - 1, Math.ceil(cy + r));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r2) {
          this.set(x, y, colorId, shadeDelta);
        }
      }
    }
  }

  ellipse(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    colorId: number,
    angle = 0,
    shadeDelta = 0
  ) {
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);
    const bound = Math.max(rx, ry) + 2;
    const minX = Math.max(0, Math.floor(cx - bound));
    const maxX = Math.min(GRID_W - 1, Math.ceil(cx + bound));
    const minY = Math.max(0, Math.floor(cy - bound));
    const maxY = Math.min(GRID_H - 1, Math.ceil(cy + bound));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const nx = (dx * cos - dy * sin) / rx;
        const ny = (dx * sin + dy * cos) / ry;
        if (nx * nx + ny * ny <= 1) {
          this.set(x, y, colorId, shadeDelta);
        }
      }
    }
  }

  triangle(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
    colorId: number,
    shadeDelta = 0
  ) {
    const minX = Math.max(0, Math.floor(Math.min(x1, x2, x3)));
    const maxX = Math.min(GRID_W - 1, Math.ceil(Math.max(x1, x2, x3)));
    const minY = Math.max(0, Math.floor(Math.min(y1, y2, y3)));
    const maxY = Math.min(GRID_H - 1, Math.ceil(Math.max(y1, y2, y3)));
    const sign = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
      (ax - cx) * (by - cy) - (bx - cx) * (ay - cy);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const d1 = sign(x, y, x1, y1, x2, y2);
        const d2 = sign(x, y, x2, y2, x3, y3);
        const d3 = sign(x, y, x3, y3, x1, y1);
        const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
        const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
        if (!(hasNeg && hasPos)) {
          this.set(x, y, colorId, shadeDelta);
        }
      }
    }
  }

  rect(x: number, y: number, w: number, h: number, colorId: number, shadeDelta = 0) {
    for (let py = Math.floor(y); py < Math.ceil(y + h); py++) {
      for (let px = Math.floor(x); px < Math.ceil(x + w); px++) {
        this.set(px, py, colorId, shadeDelta);
      }
    }
  }

  line(x1: number, y1: number, x2: number, y2: number, thickness: number, colorId: number, shadeDelta = 0) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 1.5));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.circle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, thickness, colorId, shadeDelta);
    }
  }

  arc(
    cx: number,
    cy: number,
    r: number,
    startAng: number,
    endAng: number,
    thickness: number,
    colorId: number,
    shadeDelta = 0
  ) {
    const steps = Math.max(12, Math.ceil(Math.abs(endAng - startAng) * r * 2));
    for (let i = 0; i <= steps; i++) {
      const a = startAng + (endAng - startAng) * (i / steps);
      this.circle(cx + Math.cos(a) * r, cy + Math.sin(a) * r, thickness, colorId, shadeDelta);
    }
  }

  heart(cx: number, cy: number, size: number, colorId: number, shadeDelta = 0) {
    for (let y = Math.floor(cy - size * 1.3); y <= Math.ceil(cy + size * 1.4); y++) {
      for (let x = Math.floor(cx - size * 1.4); x <= Math.ceil(cx + size * 1.4); x++) {
        const nx = (x - cx) / size;
        const ny = -(y - cy) / size + 0.15;
        const eq = Math.pow(nx * nx + ny * ny - 1, 3) - nx * nx * Math.pow(ny, 3);
        if (eq <= 0) {
          this.set(x, y, colorId, shadeDelta);
        }
      }
    }
  }

  /** Apply curved funnel bottom cutout? No, keep full rectangular grid inside clipped funnel border. */
  applyStarSpecks(skyColor: number, speckColor: number, maxY: number, count: number) {
    for (let i = 0; i < count; i++) {
      const sx = Math.floor(hash(i, 3, this.seed + 99) * (GRID_W - 6)) + 3;
      const sy = Math.floor(hash(i, 7, this.seed + 55) * maxY) + 2;
      const idx = sy * GRID_W + sx;
      if (this.colors[idx] === skyColor) {
        this.set(sx, sy, speckColor, 20);
      }
    }
  }
}

/**
 * Generates exact-sum, layer-aware bucket queues across 4 columns.
 * Early layers (near the bottom/funnel) appear earlier, with natural
 * cross-color interleaving so the buffer tray fill % rises, falls,
 * and can hit red warning if the player drops too much un-matched sand!
 */
function buildBucketColumns(
  colors: Uint8Array,
  levelId: number,
  targetBucketSize: number
): { columns: BucketItem[][]; totalGrains: number } {
  const counts = new Map<number, number>();
  const weightedY = new Map<number, number>();
  let totalGrains = 0;

  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const c = colors[y * GRID_W + x];
      if (!c) continue;
      counts.set(c, (counts.get(c) || 0) + 1);
      weightedY.set(c, (weightedY.get(c) || 0) + y);
      totalGrains++;
    }
  }

  interface RawChunk {
    colorId: number;
    capacity: number;
    tier: number;
  }

  const chunksByColor: Map<number, RawChunk[]> = new Map();
  const sortedColors = Array.from(counts.entries()).sort((a, b) => {
    const avgYA = (weightedY.get(a[0]) || 0) / a[1];
    const avgYB = (weightedY.get(b[0]) || 0) / b[1];
    return avgYB - avgYA; // Higher Y (closer to bottom/funnel) first
  });

  for (const [colorId, total] of sortedColors) {
    const avgY = (weightedY.get(colorId) || 0) / total;
    const nBuckets = Math.max(1, Math.round(total / targetBucketSize));
    const base = Math.floor(total / nBuckets);
    let rem = total - base * nBuckets;
    const arr: RawChunk[] = [];
    for (let i = 0; i < nBuckets; i++) {
      const size = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
      // Earlier buckets slightly favor bottom layers
      const tier = avgY - i * 16 + (hash(colorId, i, levelId * 31) - 0.5) * 14;
      arr.push({ colorId, capacity: size, tier });
    }
    chunksByColor.set(colorId, arr);
  }

  const allChunks: RawChunk[] = [];
  chunksByColor.forEach((arr) => allChunks.push(...arr));
  // Sort so bottom-most colors sit toward the front of queues
  allChunks.sort((a, b) => b.tier - a.tier);

  const columns: BucketItem[][] = [[], [], [], []];
  let uid = 0;

  // Place the user's exact 4 sprite-sheet buckets (Orange, Green, Yellow, Purple)
  // in the starting active row whenever the level contains them!
  const pick = (cid: number): RawChunk | undefined => {
    const idx = allChunks.findIndex((c) => c.colorId === cid);
    if (idx === -1) return undefined;
    return allChunks.splice(idx, 1)[0];
  };
  const preferredOrder = [C.ORANGE, C.GREEN, C.YELLOW, C.PURPLE];
  const hasAllPreferred = preferredOrder.every((cid) =>
    allChunks.some((ch) => ch.colorId === cid)
  );
  if (hasAllPreferred) {
    preferredOrder.forEach((cid, col) => {
      const ch = pick(cid);
      if (ch) {
        columns[col].push({
          id: `L${levelId}-B${uid++}`,
          colorId: ch.colorId,
          capacity: ch.capacity,
          remaining: ch.capacity,
        });
      }
    });
  } else {
    const firstColor = sortedColors[0]?.[0];
    const secondColor = sortedColors[1]?.[0];
    if (firstColor && secondColor) {
      const starter: (RawChunk | undefined)[] = [
        pick(secondColor),
        pick(firstColor),
        pick(firstColor),
        pick(secondColor),
      ];
      starter.forEach((ch, col) => {
        if (ch) {
          columns[col].push({
            id: `L${levelId}-B${uid++}`,
            colorId: ch.colorId,
            capacity: ch.capacity,
            remaining: ch.capacity,
          });
        }
      });
    }
  }

  // Distribute remaining chunks round-robin, avoiding identical neighbors directly behind
  let cursor = 0;
  for (const ch of allChunks) {
    let bestCol = cursor % 4;
    let minLen = columns[bestCol].length;
    for (let offset = 0; offset < 4; offset++) {
      const c = (cursor + offset) % 4;
      const last = columns[c][columns[c].length - 1];
      const lenPenalty = columns[c].length + (last && last.colorId === ch.colorId ? 0.6 : 0);
      if (lenPenalty < minLen + 0.01) {
        minLen = columns[c].length;
        bestCol = c;
      }
    }
    columns[bestCol].push({
      id: `L${levelId}-B${uid++}`,
      colorId: ch.colorId,
      capacity: ch.capacity,
      remaining: ch.capacity,
    });
    cursor++;
  }

  return { columns, totalGrains };
}

function buildFoxArt(): ArtCanvas {
  const a = new ArtCanvas(108);
  // Deep purple night sky
  a.fill(C.PURPLE);
  // Subtle night horizon glow (still purple bucket)
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const shade = Math.round(((GRID_H - y) / GRID_H - 0.5) * -14);
      a.set(x, y, C.PURPLE, shade);
    }
  }
  a.applyStarSpecks(C.PURPLE, C.CREAM, 65, 22);

  // Bright yellow full moon on top-right (just like the video!)
  a.circle(92, 29, 17, C.YELLOW, 6);
  a.circle(88, 25, 4, C.YELLOW, -8);
  a.circle(98, 33, 3.5, C.YELLOW, -7);

  // Rolling green grass hill at bottom
  for (let x = 0; x < GRID_W; x++) {
    const hillY = 89 + Math.sin(x * 0.045 + 0.6) * 7 + Math.cos(x * 0.025) * 4;
    for (let y = Math.floor(hillY); y < GRID_H; y++) {
      const shade = y < hillY + 5 ? 10 : -Math.round((y - hillY) * 0.25);
      a.set(x, y, C.GREEN, shade);
    }
  }

  // Softly curled orange sleeping fox body
  a.ellipse(66, 86, 36, 23, C.ORANGE, -0.04, 2);
  a.ellipse(79, 82, 24, 22, C.ORANGE, 0.2, -3);

  // Big fluffy tail curled forward toward the front-left
  a.ellipse(42, 95, 24, 13, C.ORANGE, 0.12, 4);
  a.ellipse(31, 95, 16, 12, C.CREAM, -0.1, 6);
  // Zig-zag tail tip meeting orange tail
  a.triangle(44, 86, 35, 92, 48, 94, C.CREAM, 5);
  a.triangle(43, 94, 34, 100, 49, 102, C.CREAM, 4);
  a.triangle(46, 98, 39, 105, 51, 105, C.CREAM, 4);

  // Fox neck / shoulder
  a.ellipse(49, 77, 17, 15, C.ORANGE, -0.2, 2);

  // Fox left & right ears
  a.triangle(28, 63, 25, 42, 43, 55, C.ORANGE, 5);
  a.triangle(48, 56, 56, 39, 64, 59, C.ORANGE, 5);
  // Soft inner ear shading (cream)
  a.triangle(30, 60, 29, 48, 39, 56, C.CREAM, 0);
  a.triangle(51, 56, 55, 46, 60, 57, C.CREAM, 0);

  // Fox head
  a.ellipse(42, 68, 22, 16, C.ORANGE, 0.06, 4);
  // Cream cheeks and chin
  a.ellipse(32, 74, 11, 7, C.CREAM, 0.38, 6);
  a.ellipse(49, 74, 12, 7, C.CREAM, -0.35, 6);
  a.ellipse(41, 77, 10, 6.5, C.CREAM, 0, 7);

  // Cute sleeping closed curved eyes & button nose (dark purple-black shade -> sorts into purple!)
  a.arc(34, 67, 5, 0.15, Math.PI - 0.15, 1.35, C.PURPLE, -82);
  a.arc(49, 67, 5, 0.15, Math.PI - 0.15, 1.35, C.PURPLE, -82);
  a.ellipse(40.5, 75, 2.7, 2.1, C.PURPLE, 0, -88);

  return a;
}

function buildCatHeartArt(): ArtCanvas {
  const a = new ArtCanvas(202);
  a.fill(C.SKY);

  // Warm floating clouds
  a.circle(26, 26, 11, C.CREAM, 6);
  a.circle(38, 24, 13, C.CREAM, 8);
  a.circle(50, 28, 9, C.CREAM, 5);

  // Floating coral heart top-right
  a.heart(87, 34, 14, C.CORAL, 8);

  // Green cushion hill
  for (let x = 0; x < GRID_W; x++) {
    const hillY = 92 + Math.sin(x * 0.032) * 8;
    for (let y = Math.floor(hillY); y < GRID_H; y++) {
      a.set(x, y, C.TEAL, y < hillY + 4 ? 10 : -5);
    }
  }

  // Cute seated cream cat
  a.ellipse(58, 88, 25, 26, C.CREAM, 0, 2);
  a.ellipse(81, 96, 11, 17, C.CREAM, 0.45, -4); // tail base
  a.circle(88, 82, 8, C.ORANGE, 4); // tail tip

  // Ears
  a.triangle(36, 56, 33, 33, 52, 46, C.ORANGE, 6);
  a.triangle(64, 46, 81, 33, 80, 56, C.ORANGE, 6);
  a.triangle(39, 53, 38, 41, 48, 48, C.CORAL, 8);
  a.triangle(68, 48, 76, 41, 76, 53, C.CORAL, 8);

  // Head
  a.ellipse(58, 59, 23, 18, C.CREAM, 0, 4);
  a.ellipse(58, 44, 12, 6, C.ORANGE, 0, 2); // forehead patch
  a.ellipse(50, 62, 2.5, 3, C.SKY, 0, -90);
  a.ellipse(66, 62, 2.5, 3, C.SKY, 0, -90);
  a.triangle(55, 66, 61, 66, 58, 70, C.CORAL, -6);

  // Belly patch & paws
  a.ellipse(58, 92, 14, 15, C.ORANGE, 0, 5);
  a.ellipse(47, 108, 7, 5, C.CREAM, 0, 6);
  a.ellipse(69, 108, 7, 5, C.CREAM, 0, 6);

  return a;
}

function buildDesertSunsetArt(): ArtCanvas {
  const a = new ArtCanvas(303);
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      if (y < 36) a.set(x, y, C.PURPLE, -6);
      else if (y < 68) a.set(x, y, C.CORAL, 4);
      else a.set(x, y, C.ORANGE, 6);
    }
  }
  // Big golden setting sun
  a.circle(60, 62, 22, C.YELLOW, 8);

  // Dunes
  for (let x = 0; x < GRID_W; x++) {
    const dune1 = 80 + Math.sin(x * 0.04) * 11;
    for (let y = Math.floor(dune1); y < GRID_H; y++) {
      a.set(x, y, C.ORANGE, -8);
    }
    const dune2 = 97 + Math.cos(x * 0.036 + 1.2) * 12;
    for (let y = Math.floor(dune2); y < GRID_H; y++) {
      a.set(x, y, C.CREAM, -4);
    }
  }

  // Teal cactus silhouette
  a.rect(31, 62, 11, 44, C.TEAL, -2);
  a.circle(36.5, 62, 5.5, C.TEAL, 4);
  a.rect(20, 74, 13, 8, C.TEAL, -2);
  a.rect(20, 65, 8, 13, C.TEAL, 2);
  a.circle(24, 65, 4, C.TEAL, 6);
  a.rect(40, 78, 12, 8, C.TEAL, -2);
  a.rect(45, 68, 8, 15, C.TEAL, 2);
  a.circle(49, 68, 4, C.TEAL, 6);

  // Distant smaller cactus
  a.rect(89, 76, 7, 28, C.TEAL, -12);
  a.circle(92.5, 76, 3.5, C.TEAL, -10);

  return a;
}

function buildSailboatArt(): ArtCanvas {
  const a = new ArtCanvas(404);
  a.fill(C.SKY);

  // Sun top-left
  a.circle(28, 28, 15, C.YELLOW, 8);

  // Clouds
  a.circle(78, 28, 10, C.CREAM, 8);
  a.circle(90, 26, 12, C.CREAM, 10);
  a.circle(102, 30, 8, C.CREAM, 6);

  // Ocean waves
  for (let x = 0; x < GRID_W; x++) {
    const waveY = 82 + Math.sin(x * 0.09) * 4;
    for (let y = Math.floor(waveY); y < GRID_H; y++) {
      const band = Math.sin(x * 0.09 + y * 0.25) > 0.35 ? 10 : -4;
      a.set(x, y, C.TEAL, band);
    }
  }

  // Warm sand beach strip at bottom
  for (let x = 0; x < GRID_W; x++) {
    const beachY = 113 + Math.sin(x * 0.045) * 4;
    for (let y = Math.floor(beachY); y < GRID_H; y++) {
      a.set(x, y, C.YELLOW, -10);
    }
  }

  // Sailboat hull
  a.triangle(28, 76, 92, 76, 80, 91, C.ORANGE, 2);
  a.triangle(28, 76, 40, 91, 80, 91, C.ORANGE, -6);

  // Mast
  a.rect(57, 29, 4, 48, C.ORANGE, -22);

  // Main sail (cream) & front jib (coral)
  a.triangle(56, 31, 56, 73, 27, 73, C.CREAM, 10);
  a.triangle(62, 34, 62, 73, 91, 73, C.CORAL, 6);
  // Top pennant
  a.triangle(61, 29, 61, 36, 74, 32, C.YELLOW, 8);

  return a;
}

function buildOwlArt(): ArtCanvas {
  const a = new ArtCanvas(505);
  a.fill(C.PURPLE);
  a.applyStarSpecks(C.PURPLE, C.YELLOW, 52, 24);

  // Crescent moon top-right
  a.circle(90, 26, 15, C.YELLOW, 8);
  a.circle(84, 23, 13, C.PURPLE, 0);

  // Green leafy branch
  a.rect(0, 96, GRID_W, 12, C.ORANGE, -24);
  a.ellipse(22, 108, 16, 8, C.GREEN, -0.3, 6);
  a.ellipse(98, 108, 18, 9, C.GREEN, 0.25, 6);
  a.ellipse(18, 90, 12, 6, C.GREEN, 0.4, 8);
  a.ellipse(102, 91, 13, 6, C.GREEN, -0.35, 8);

  // Soft green hill beneath
  for (let x = 0; x < GRID_W; x++) {
    const hillY = 114 + Math.cos(x * 0.05) * 4;
    for (let y = Math.floor(hillY); y < GRID_H; y++) {
      a.set(x, y, C.GREEN, -6);
    }
  }

  // Owl body
  a.ellipse(60, 74, 26, 29, C.ORANGE, 0, -2);
  a.ellipse(38, 76, 10, 20, C.ORANGE, 0.25, -14);
  a.ellipse(82, 76, 10, 20, C.ORANGE, -0.25, -14);
  // Belly
  a.ellipse(60, 82, 16, 17, C.CREAM, 0, 6);
  // Head tufts
  a.triangle(39, 49, 34, 32, 50, 44, C.ORANGE, 4);
  a.triangle(81, 49, 86, 32, 70, 44, C.ORANGE, 4);
  // Big round owl eyes
  a.circle(49, 55, 11, C.CREAM, 10);
  a.circle(71, 55, 11, C.CREAM, 10);
  a.circle(49, 55, 5.5, C.PURPLE, -82);
  a.circle(71, 55, 5.5, C.PURPLE, -82);
  a.circle(47, 53, 2, C.CREAM, 15);
  a.circle(69, 53, 2, C.CREAM, 15);
  // Beak
  a.triangle(55, 62, 65, 62, 60, 71, C.YELLOW, 8);

  return a;
}

function buildButterflyArt(): ArtCanvas {
  const a = new ArtCanvas(606);
  a.fill(C.SKY);

  // Lush green meadow bottom
  for (let x = 0; x < GRID_W; x++) {
    const hillY = 98 + Math.sin(x * 0.05) * 6;
    for (let y = Math.floor(hillY); y < GRID_H; y++) {
      a.set(x, y, C.GREEN, y < hillY + 4 ? 10 : -4);
    }
  }

  // Yellow & coral flowers
  a.circle(24, 112, 7, C.CORAL, 6);
  a.circle(24, 112, 3, C.YELLOW, 10);
  a.circle(96, 110, 8, C.YELLOW, 8);
  a.circle(96, 110, 3.5, C.ORANGE, 4);

  // Upper wings
  a.ellipse(38, 51, 24, 20, C.ORANGE, -0.45, 5);
  a.ellipse(82, 51, 24, 20, C.ORANGE, 0.45, 5);
  a.circle(34, 48, 9, C.YELLOW, 10);
  a.circle(86, 48, 9, C.YELLOW, 10);
  a.circle(26, 42, 4.5, C.PURPLE, 4);
  a.circle(94, 42, 4.5, C.PURPLE, 4);

  // Lower wings
  a.ellipse(42, 78, 17, 15, C.CORAL, 0.4, 5);
  a.ellipse(78, 78, 17, 15, C.CORAL, -0.4, 5);
  a.circle(40, 80, 6, C.YELLOW, 8);
  a.circle(80, 80, 6, C.YELLOW, 8);

  // Body & antennae
  a.ellipse(60, 64, 5.5, 22, C.PURPLE, 0, -24);
  a.circle(60, 41, 6, C.PURPLE, -16);
  a.line(58, 37, 46, 22, 1.4, C.PURPLE, -18);
  a.line(62, 37, 74, 22, 1.4, C.PURPLE, -18);
  a.circle(46, 21, 2.8, C.YELLOW, 8);
  a.circle(74, 21, 2.8, C.YELLOW, 8);

  return a;
}

function buildMountainsArt(): ArtCanvas {
  const a = new ArtCanvas(707);
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      a.set(x, y, y < 38 ? C.CORAL : C.YELLOW, y < 38 ? 6 : 2);
    }
  }
  a.circle(60, 44, 16, C.CREAM, 12);

  // Back purple mountains
  a.triangle(-10, 96, 36, 36, 86, 96, C.PURPLE, -4);
  a.triangle(40, 96, 88, 32, 132, 96, C.PURPLE, 4);

  // Crisp cream snowcaps
  a.triangle(20, 56, 36, 36, 52, 56, C.CREAM, 10);
  a.triangle(68, 56, 88, 32, 108, 56, C.CREAM, 10);

  // Front pine green hills
  for (let x = 0; x < GRID_W; x++) {
    const hill = 86 + Math.sin(x * 0.055 + 1) * 7;
    for (let y = Math.floor(hill); y < 106; y++) {
      a.set(x, y, C.GREEN, -4);
    }
  }

  // Calm teal alpine lake
  for (let y = 102; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const shimmer = Math.sin(y * 0.55 + x * 0.08) > 0.65 ? 12 : -4;
      a.set(x, y, C.TEAL, shimmer);
    }
  }

  // Little pine trees
  const trees = [
    [18, 92],
    [32, 88],
    [94, 90],
    [106, 94],
  ];
  for (const [tx, ty] of trees) {
    a.triangle(tx - 8, ty, tx + 8, ty, tx, ty - 18, C.GREEN, -16);
  }

  return a;
}

function buildCupcakeArt(): ArtCanvas {
  const a = new ArtCanvas(808);
  a.fill(C.PURPLE);
  a.applyStarSpecks(C.PURPLE, C.YELLOW, 100, 26);

  // Cute table base
  a.rect(0, 108, GRID_W, 24, C.TEAL, -4);

  // Golden pleated wrapper
  a.triangle(28, 72, 92, 72, 80, 112, C.ORANGE, 2);
  a.triangle(28, 72, 40, 112, 80, 112, C.ORANGE, -2);
  for (let x = 36; x <= 84; x += 10) {
    a.line(x, 73, 60 + (x - 60) * 0.66, 111, 1.3, C.YELLOW, 4);
  }

  // Swirled cream frosting
  a.ellipse(60, 68, 34, 15, C.CREAM, 0, 6);
  a.ellipse(60, 54, 26, 14, C.CORAL, 0, 8);
  a.ellipse(60, 41, 17, 11, C.CREAM, 0, 8);

  // Bright cherry on top
  a.circle(60, 27, 9, C.CORAL, -6);
  a.circle(57, 24, 2.5, C.CREAM, 14);
  a.line(60, 20, 72, 10, 1.4, C.GREEN, 6);

  // Sprinkles
  const sprinkles: [number, number, number][] = [
    [40, 66, C.YELLOW],
    [52, 69, C.TEAL],
    [68, 66, C.YELLOW],
    [79, 70, C.CORAL],
    [48, 54, C.YELLOW],
    [62, 52, C.TEAL],
    [73, 55, C.YELLOW],
    [58, 41, C.TEAL],
  ];
  for (const [sx, sy, sc] of sprinkles) {
    a.circle(sx, sy, 2.6, sc, 10);
  }

  return a;
}

const LEVEL_BLUEPRINTS: {
  id: number;
  name: string;
  subtitle: string;
  trayCapacity: number;
  targetBucketSize: number;
  rewardCoins: number;
  build: () => ArtCanvas;
}[] = [
  {
    id: 1,
    name: 'Sleeping Fox',
    subtitle: 'Fox & Full Moon',
    trayCapacity: 3200,
    targetBucketSize: 675,
    rewardCoins: 120,
    build: buildFoxArt,
  },
  {
    id: 2,
    name: 'Cozy Cat',
    subtitle: 'Tabby & Heart',
    trayCapacity: 3200,
    targetBucketSize: 660,
    rewardCoins: 130,
    build: buildCatHeartArt,
  },
  {
    id: 3,
    name: 'Desert Sunset',
    subtitle: 'Dunes & Cactus',
    trayCapacity: 3100,
    targetBucketSize: 650,
    rewardCoins: 140,
    build: buildDesertSunsetArt,
  },
  {
    id: 4,
    name: 'Sailboat Bay',
    subtitle: 'Sea & Waves',
    trayCapacity: 3150,
    targetBucketSize: 660,
    rewardCoins: 150,
    build: buildSailboatArt,
  },
  {
    id: 5,
    name: 'Midnight Owl',
    subtitle: 'Owl & Crescent',
    trayCapacity: 3000,
    targetBucketSize: 650,
    rewardCoins: 160,
    build: buildOwlArt,
  },
  {
    id: 6,
    name: 'Garden Wings',
    subtitle: 'Bright Butterfly',
    trayCapacity: 3000,
    targetBucketSize: 640,
    rewardCoins: 170,
    build: buildButterflyArt,
  },
  {
    id: 7,
    name: 'Snowy Peaks',
    subtitle: 'Alpine Dawn',
    trayCapacity: 2950,
    targetBucketSize: 620,
    rewardCoins: 185,
    build: buildMountainsArt,
  },
  {
    id: 8,
    name: 'Berry Cupcake',
    subtitle: 'Sweet Frosting',
    trayCapacity: 2900,
    targetBucketSize: 620,
    rewardCoins: 200,
    build: buildCupcakeArt,
  },
];

export const TOTAL_LEVELS = LEVEL_BLUEPRINTS.length;

export function getLevelMetaList() {
  return LEVEL_BLUEPRINTS.map((bp) => ({
    id: bp.id,
    name: bp.name,
    subtitle: bp.subtitle,
    rewardCoins: bp.rewardCoins,
  }));
}

export function createLevel(levelId: number): LevelDefinition {
  const bp =
    LEVEL_BLUEPRINTS.find((l) => l.id === levelId) || LEVEL_BLUEPRINTS[0];
  const art = bp.build();
  // Zero out pixels occluded by the funnel slopes so every counted grain can fall cleanly
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      if (isUpperFunnelWall(x, y, GRID_W, GRID_H)) {
        art.colors[y * GRID_W + x] = 0;
      }
    }
  }
  const { columns, totalGrains } = buildBucketColumns(
    art.colors,
    bp.id,
    bp.targetBucketSize
  );
  return {
    id: bp.id,
    name: bp.name,
    subtitle: bp.subtitle,
    gridW: GRID_W,
    gridH: GRID_H,
    trayCapacity: bp.trayCapacity,
    colors: art.colors,
    shades: art.shades,
    initialColumns: columns,
    totalGrains,
    rewardCoins: bp.rewardCoins,
  };
}
