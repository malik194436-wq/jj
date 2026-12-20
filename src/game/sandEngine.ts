import {
  BucketItem,
  BrushSize,
  GamePhase,
  LevelDefinition,
  SAND_COLORS,
} from './types';
import { sound } from './sound';
import { isUpperFunnelWall } from './levels';

export const TRAY_CANVAS_W = 326;
export const TRAY_CANVAS_H = 102;

// Exact 1:1 concentric stadium/racetrack conveyor loop geometry matching frame_hopper.png cavity
const BELT_CY = TRAY_CANVAS_H / 2; // 51
const BELT_OUTER_R = 51;
const BELT_INNER_R = 24;
const BELT_MID_R = (BELT_OUTER_R + BELT_INNER_R) / 2; // 37.5
const BELT_LEFT_CX = 51;
const BELT_RIGHT_CX = TRAY_CANVAS_W - 51; // 275
const BELT_STRAIGHT_LEN = BELT_RIGHT_CX - BELT_LEFT_CX; // 224
const BELT_ARC_LEN = Math.PI * BELT_MID_R;
const BELT_PERIMETER = 2 * BELT_STRAIGHT_LEN + 2 * BELT_ARC_LEN;

const EMPTY = 0;
const FROZEN = 1;
const LOOSE = 2;

interface BeltGrain {
  /** Arc-length position along clockwise loop [0, BELT_PERIMETER), 0 = top-center under funnel */
  s: number;
  /** Radial lane across belt band [0 = inner edge, 1 = outer edge] */
  lane: number;
  /** Gentle organic swirl phase */
  wobblePhase: number;
  /** Slight differential speed so sand ribbons swirl naturally */
  speedMul: number;
  colorId: number;
  shade: number;
}

interface BeltSample {
  x: number;
  y: number;
  /** Tangent angle in radians pointing CLOCKWISE */
  angle: number;
  /** True if currently on bottom half facing the 4 buckets */
  isBottom: boolean;
}

const BRUSH_RADII: Record<BrushSize, number> = {
  small: 9,
  medium: 13,
  large: 18,
};

interface FlyingGrain {
  x: number;
  y: number;
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  targetX: number;
  targetY: number;
  t: number;
  speed: number;
  color: string;
  size: number;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  star?: boolean;
  kind?: 'dot' | 'star5' | 'sparkle4' | 'puff';
  rot?: number;
  vrot?: number;
  gravity?: number;
}

interface CompletionFlash {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
}

interface RocketFx {
  x: number;
  y: number;
  active: boolean;
  progress: number;
}

interface ColStreamState {
  intensity: number;
  colorId: number;
  sourceXNorm: number; // 0..1 across tray width
  targetSourceXNorm: number;
  scroll: number;
}

interface SplashDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface NeckGrain {
  xNorm: number; // -0.5..+0.5 inside open throat
  t: number;     // 0 (top of throat) -> 1 (lands on moving belt!)
  speed: number;
  colorId: number;
  size: number;
}

interface SwipePoint {
  x: number; // 0..1 normalized in top canvas
  y: number;
  life: number;
  maxLife: number;
}

export interface EngineSnapshot {
  phase: GamePhase;
  fillPercent: number;
  isDanger: boolean;
  columns: BucketItem[][];
  receivingCols: [boolean, boolean, boolean, boolean];
  remainingGrains: number;
  totalGrains: number;
  magnetTimeLeft: number;
  trayCount: number;
  trayCapacity: number;
  overflowProgress: number;
  canShuffle: boolean;
  hasAnyLoose: boolean;
}

export interface OverlayLayout {
  width: number;
  height: number;
  topRect: { x: number; y: number; w: number; h: number };
  trayRect: { x: number; y: number; w: number; h: number };
  bucketCenters: { x: number; y: number }[];
}

function wrapS(s: number): number {
  const m = s % BELT_PERIMETER;
  return m < 0 ? m + BELT_PERIMETER : m;
}

/**
 * Samples a point along the clockwise conveyor belt stadium loop.
 * s = 0 is TOP-CENTER (directly under the upper funnel neck).
 */
function sampleBelt(rawS: number, lane: number): BeltSample {
  const s = wrapS(rawS);
  const clampedLane = Math.max(0.06, Math.min(0.94, lane));
  const r = BELT_INNER_R + clampedLane * (BELT_OUTER_R - BELT_INNER_R);
  const halfStraight = BELT_STRAIGHT_LEN / 2;

  // Segment 1: Top-center -> Top-right (moving RIGHT)
  if (s < halfStraight) {
    return {
      x: BELT_LEFT_CX + halfStraight + s,
      y: BELT_CY - r,
      angle: 0,
      isBottom: false,
    };
  }
  const s1 = s - halfStraight;

  // Segment 2: Right semicircle (curving CLOCKWISE down)
  if (s1 < BELT_ARC_LEN) {
    const theta = -Math.PI / 2 + (s1 / BELT_ARC_LEN) * Math.PI;
    return {
      x: BELT_RIGHT_CX + Math.cos(theta) * r,
      y: BELT_CY + Math.sin(theta) * r,
      angle: theta + Math.PI / 2,
      isBottom: theta > -0.15,
    };
  }
  const s2 = s1 - BELT_ARC_LEN;

  // Segment 3: Bottom straightaway (moving LEFT)
  if (s2 < BELT_STRAIGHT_LEN) {
    return {
      x: BELT_RIGHT_CX - s2,
      y: BELT_CY + r,
      angle: Math.PI,
      isBottom: true,
    };
  }
  const s3 = s2 - BELT_STRAIGHT_LEN;

  // Segment 4: Left semicircle (curving CLOCKWISE up)
  if (s3 < BELT_ARC_LEN) {
    const theta = Math.PI / 2 + (s3 / BELT_ARC_LEN) * Math.PI;
    return {
      x: BELT_LEFT_CX + Math.cos(theta) * r,
      y: BELT_CY + Math.sin(theta) * r,
      angle: theta + Math.PI / 2,
      isBottom: theta < Math.PI + 0.15,
    };
  }
  const s4 = s3 - BELT_ARC_LEN;

  // Segment 5: Top-left -> Top-center (moving RIGHT)
  return {
    x: BELT_LEFT_CX + s4,
    y: BELT_CY - r,
    angle: 0,
    isBottom: false,
  };
}

function drawRoundedStadiumPath(
  ctx: CanvasRenderingContext2D,
  cxLeft: number,
  cxRight: number,
  cy: number,
  radius: number
) {
  ctx.beginPath();
  ctx.arc(cxRight, cy, radius, -Math.PI / 2, Math.PI / 2, false);
  ctx.arc(cxLeft, cy, radius, Math.PI / 2, (Math.PI * 3) / 2, false);
  ctx.closePath();
}

export class SandGameEngine {
  public level: LevelDefinition;
  public gridW: number;
  public gridH: number;

  // Upper tank cellular falling-sand grids
  private colors: Uint8Array;
  private states: Uint8Array;
  private shades: Int8Array;

  // Intro cascade target backup
  private targetColors: Uint8Array;
  private targetShades: Int8Array;
  private introProgress = 0;

  // Moving clockwise conveyor belt sand grains!
  private beltGrains: BeltGrain[] = [];
  private beltOffset = 0;
  private beltSpeed = 104; // pixels/sec clockwise

  // Game state
  public phase: GamePhase = 'INTRO';
  public columns: BucketItem[][] = [[], [], [], []];
  private receivingCols: [boolean, boolean, boolean, boolean] = [false, false, false, false];
  private tickCount = 0;
  private overflowTimer = 0;
  private magnetTimer = 0;
  private brushSize: BrushSize = 'medium';
  private pointerDown = false;
  private pointerGridX = -1;
  private pointerGridY = -1;
  private lastPointerGridX = -1;
  private lastPointerGridY = -1;

  // Canvases
  private topCanvas: HTMLCanvasElement | null = null;
  private trayCanvas: HTMLCanvasElement | null = null;
  private overlayCanvas: HTMLCanvasElement | null = null;
  private topImgData: ImageData | null = null;
  private layout: OverlayLayout | null = null;

  // Precomputed fast grain draw strings per colorId + shade bucket (-2..+2)
  private colorLut: Record<number, string[]> = {};

  // FX
  private flyingGrains: FlyingGrain[] = [];
  private bursts: BurstParticle[] = [];
  private completionFlashes: CompletionFlash[] = [];
  private splashDrops: SplashDrop[] = [];
  private neckGrains: NeckGrain[] = [];
  private swipeTrail: SwipePoint[] = [];
  private colStreams: ColStreamState[] = [
    { intensity: 0, colorId: 1, sourceXNorm: 0.14, targetSourceXNorm: 0.14, scroll: 0 },
    { intensity: 0, colorId: 2, sourceXNorm: 0.38, targetSourceXNorm: 0.38, scroll: 0.3 },
    { intensity: 0, colorId: 2, sourceXNorm: 0.62, targetSourceXNorm: 0.62, scroll: 0.6 },
    { intensity: 0, colorId: 1, sourceXNorm: 0.86, targetSourceXNorm: 0.86, scroll: 0.9 },
  ];
  private rocketFx: RocketFx = { x: 0, y: 0, active: false, progress: 0 };

  // Exact empty upper chamber color sampled from user's frame_hopper.png (#7F60DC)
  private readonly emptyTopRgb: [number, number, number] = [127, 96, 220];

  private onSnapshot: (snap: EngineSnapshot) => void;
  private lastSnapshotTime = 0;

  constructor(level: LevelDefinition, onSnapshot: (snap: EngineSnapshot) => void) {
    this.level = level;
    this.gridW = level.gridW;
    this.gridH = level.gridH;
    this.onSnapshot = onSnapshot;

    const totalCells = this.gridW * this.gridH;
    this.colors = new Uint8Array(totalCells);
    this.states = new Uint8Array(totalCells);
    this.shades = new Int8Array(totalCells);
    this.targetColors = new Uint8Array(level.colors);
    this.targetShades = new Int8Array(level.shades);
    this.columns = level.initialColumns.map((col) => col.map((b) => ({ ...b })));
    this.buildColorLut();
  }

  private buildColorLut() {
    for (const key of Object.keys(SAND_COLORS)) {
      const id = Number(key);
      const [r, g, b] = SAND_COLORS[id].rgb;
      const arr: string[] = [];
      for (const delta of [-28, -14, 0, 14, 28]) {
        const cr = Math.max(0, Math.min(255, r + delta));
        const cg = Math.max(0, Math.min(255, g + delta));
        const cb = Math.max(0, Math.min(255, b + delta));
        arr.push(`rgb(${cr},${cg},${cb})`);
      }
      this.colorLut[id] = arr;
    }
  }

  public attachCanvases(
    top: HTMLCanvasElement | null,
    tray: HTMLCanvasElement | null,
    overlay: HTMLCanvasElement | null
  ) {
    this.topCanvas = top;
    this.trayCanvas = tray;
    this.overlayCanvas = overlay;

    if (top) {
      top.width = this.gridW;
      top.height = this.gridH;
      const ctx = top.getContext('2d');
      if (ctx) this.topImgData = ctx.createImageData(this.gridW, this.gridH);
    }
    if (tray) {
      tray.width = TRAY_CANVAS_W;
      tray.height = TRAY_CANVAS_H;
    }
    this.render();
  }

  public setLayout(layout: OverlayLayout) {
    this.layout = layout;
    if (this.overlayCanvas) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.overlayCanvas.width = Math.max(1, Math.floor(layout.width * dpr));
      this.overlayCanvas.height = Math.max(1, Math.floor(layout.height * dpr));
    }
  }

  public setBrushSize(size: BrushSize) {
    this.brushSize = size;
  }

  public loadLevel(level: LevelDefinition) {
    this.level = level;
    this.gridW = level.gridW;
    this.gridH = level.gridH;
    const totalCells = this.gridW * this.gridH;
    this.colors = new Uint8Array(totalCells);
    this.states = new Uint8Array(totalCells);
    this.shades = new Int8Array(totalCells);
    this.targetColors = new Uint8Array(level.colors);
    this.targetShades = new Int8Array(level.shades);
    this.beltGrains = [];
    this.beltOffset = 0;
    this.columns = level.initialColumns.map((col) => col.map((b) => ({ ...b })));
    this.receivingCols = [false, false, false, false];
    this.flyingGrains = [];
    this.bursts = [];
    this.completionFlashes = [];
    this.splashDrops = [];
    this.neckGrains = [];
    this.swipeTrail = [];
    this.colStreams.forEach((s, idx) => {
      s.intensity = 0;
      const nx = (idx + 0.5) / 4;
      s.sourceXNorm = nx;
      s.targetSourceXNorm = nx;
    });
    this.rocketFx.active = false;
    this.overflowTimer = 0;
    this.magnetTimer = 0;
    this.introProgress = 0;
    this.phase = 'INTRO';
    this.pointerDown = false;
    this.emitSnapshot(true);
  }

  public setPaused(paused: boolean) {
    if (paused && this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.pointerDown = false;
      this.emitSnapshot(true);
    } else if (!paused && this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.emitSnapshot(true);
    }
  }

  public skipIntro() {
    if (this.phase !== 'INTRO') return;
    this.colors.set(this.targetColors);
    this.shades.set(this.targetShades);
    for (let i = 0; i < this.colors.length; i++) {
      this.states[i] = this.colors[i] ? FROZEN : EMPTY;
    }
    this.introProgress = 1;
    this.phase = 'PLAYING';
    this.emitSnapshot(true);
  }

  public onPointerDown(normX: number, normY: number) {
    sound.unlock();
    if (this.phase === 'INTRO') {
      this.skipIntro();
    }
    if (this.phase !== 'PLAYING') return;
    this.pointerDown = true;
    const gx = normX * this.gridW;
    const gy = normY * this.gridH;
    this.pointerGridX = gx;
    this.pointerGridY = gy;
    this.lastPointerGridX = gx;
    this.lastPointerGridY = gy;
    this.swipeTrail.push({ x: normX, y: normY, life: 0, maxLife: 0.42 });
    this.releaseBrushAt(gx, gy);
  }

  public onPointerMove(normX: number, normY: number) {
    if (!this.pointerDown || this.phase !== 'PLAYING') return;
    const gx = normX * this.gridW;
    const gy = normY * this.gridH;
    const dist = Math.hypot(gx - this.lastPointerGridX, gy - this.lastPointerGridY);
    const steps = Math.max(1, Math.ceil(dist / 4));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      this.releaseBrushAt(
        this.lastPointerGridX + (gx - this.lastPointerGridX) * t,
        this.lastPointerGridY + (gy - this.lastPointerGridY) * t
      );
    }
    this.pointerGridX = gx;
    this.pointerGridY = gy;
    this.lastPointerGridX = gx;
    this.lastPointerGridY = gy;
    if (this.swipeTrail.length < 28) {
      this.swipeTrail.push({ x: normX, y: normY, life: 0, maxLife: 0.42 });
    } else {
      this.swipeTrail.shift();
      this.swipeTrail.push({ x: normX, y: normY, life: 0, maxLife: 0.42 });
    }
  }

  public onPointerUp() {
    this.pointerDown = false;
    this.pointerGridX = -1;
    this.pointerGridY = -1;
  }

  private releaseBrushAt(cx: number, cy: number) {
    const r = BRUSH_RADII[this.brushSize];
    const r2 = r * r;
    const minX = Math.max(0, Math.floor(cx - r));
    const maxX = Math.min(this.gridW - 1, Math.ceil(cx + r));
    const minY = Math.max(0, Math.floor(cy - r));
    const maxY = Math.min(this.gridH - 1, Math.ceil(cy + r));
    let wokeAny = false;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy > r2) continue;
        const idx = y * this.gridW + x;
        if (this.colors[idx] !== 0 && this.states[idx] === FROZEN) {
          this.states[idx] = LOOSE;
          wokeAny = true;
        }
      }
    }

    if (wokeAny) {
      sound.playSandRelease();
    }
  }

  private isUpperWall(x: number, y: number): boolean {
    return isUpperFunnelWall(x, y, this.gridW, this.gridH);
  }

  public step(dt: number) {
    const clampedDt = Math.min(dt, 0.05);
    this.tickCount++;

    // Keep the conveyor belt gently marching even during intro so it feels alive!
    const fillPct = this.getFillPercent();
    const targetSpeed = fillPct >= 95 ? 128 : this.magnetTimer > 0 ? 150 : 104;
    this.beltSpeed += (targetSpeed - this.beltSpeed) * Math.min(1, clampedDt * 5);

    if (this.phase === 'INTRO') {
      this.beltOffset = wrapS(this.beltOffset + this.beltSpeed * 0.55 * clampedDt);
      this.stepIntro(clampedDt);
      this.updateFx(clampedDt);
      this.render();
      this.emitSnapshot(false);
      return;
    }

    if (this.phase === 'PAUSED' || this.phase === 'WON' || this.phase === 'LOST') {
      this.updateFx(clampedDt);
      this.render();
      return;
    }

    // Active play
    if (this.pointerDown && this.pointerGridX >= 0) {
      this.releaseBrushAt(this.pointerGridX, this.pointerGridY);
    }

    if (this.magnetTimer > 0) {
      this.magnetTimer = Math.max(0, this.magnetTimer - clampedDt);
    }

    // Advance the clockwise conveyor belt and EVERY sand grain riding on it!
    this.beltOffset = wrapS(this.beltOffset + this.beltSpeed * clampedDt);
    const baseDeltaS = this.beltSpeed * clampedDt;
    for (let i = 0; i < this.beltGrains.length; i++) {
      const g = this.beltGrains[i];
      g.s = wrapS(g.s + baseDeltaS * g.speedMul);
    }

    // 2 smooth sub-steps of upper funnel falling sand
    this.stepUpperSand();
    this.stepUpperSand();

    // Drain matching sand straight off the moving conveyor belt into active buckets
    this.stepBucketDraining(clampedDt);

    // Check fill % danger warning (>= 95%)
    const currentFill = this.getFillPercent();
    if (currentFill >= 95) {
      sound.playDangerPulse();
    }

    if (currentFill >= 100) {
      this.overflowTimer += clampedDt;
      if (this.overflowTimer >= 0.95) {
        this.phase = 'LOST';
        this.pointerDown = false;
        sound.playLose();
        this.emitSnapshot(true);
      }
    } else {
      this.overflowTimer = Math.max(0, this.overflowTimer - clampedDt * 1.6);
    }

    if (this.phase === 'PLAYING' && this.getRemainingBucketTotal() === 0) {
      this.phase = 'WON';
      this.pointerDown = false;
      this.spawnWinConfetti();
      sound.playWin();
      this.emitSnapshot(true);
    }

    this.updateFx(clampedDt);
    this.render();
    this.emitSnapshot(false);
  }

  private stepIntro(dt: number) {
    this.introProgress = Math.min(1, this.introProgress + dt * 0.95);
    const fillRowLimit = Math.floor(this.introProgress * (this.gridH + 14));
    for (let y = 0; y < this.gridH; y++) {
      for (let x = 0; x < this.gridW; x++) {
        const idx = y * this.gridW + x;
        const target = this.targetColors[idx];
        if (!target) continue;
        const waveOffset = Math.sin(x * 0.14) * 5 + ((x * 17 + y * 31) % 9);
        const revealHeight = (this.gridH - 30) - y + waveOffset;
        if (revealHeight <= fillRowLimit) {
          this.colors[idx] = target;
          this.shades[idx] = this.targetShades[idx];
          this.states[idx] = FROZEN;
        }
      }
    }
    if (this.introProgress >= 1) {
      this.skipIntro();
    }
  }

  private stepUpperSand() {
    const w = this.gridW;
    const h = this.gridH;
    const flip = (this.tickCount & 1) === 0;

    for (let y = h - 1; y >= 0; y--) {
      const startX = flip ? 0 : w - 1;
      const endX = flip ? w : -1;
      const stepX = flip ? 1 : -1;

      for (let x = startX; x !== endX; x += stepX) {
        const idx = y * w + x;
        if (this.states[idx] !== LOOSE) continue;
        const col = this.colors[idx];
        if (col === 0) {
          this.states[idx] = EMPTY;
          continue;
        }

        // Bottom funnel neck -> drop directly onto TOP-CENTER (s ≈ 0) of the moving conveyor belt!
        if (y === h - 1) {
          if (this.tryDropOntoBelt(x, col, this.shades[idx])) {
            this.colors[idx] = 0;
            this.states[idx] = EMPTY;
          }
          continue;
        }

        const belowIdx = (y + 1) * w + x;
        const canMoveTo = (nx: number, ny: number): boolean => {
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) return false;
          if (this.isUpperWall(nx, ny)) return false;
          return this.colors[ny * w + nx] === 0;
        };

        if (canMoveTo(x, y + 1)) {
          this.colors[belowIdx] = col;
          this.shades[belowIdx] = this.shades[idx];
          this.states[belowIdx] = LOOSE;
          this.colors[idx] = 0;
          this.states[idx] = EMPTY;
          continue;
        }

        const dir = ((x + y + this.tickCount) & 1) === 0 ? 1 : -1;
        if (canMoveTo(x + dir, y + 1)) {
          const ti = (y + 1) * w + (x + dir);
          this.colors[ti] = col;
          this.shades[ti] = this.shades[idx];
          this.states[ti] = LOOSE;
          this.colors[idx] = 0;
          this.states[idx] = EMPTY;
          continue;
        }
        if (canMoveTo(x - dir, y + 1)) {
          const ti = (y + 1) * w + (x - dir);
          this.colors[ti] = col;
          this.shades[ti] = this.shades[idx];
          this.states[ti] = LOOSE;
          this.colors[idx] = 0;
          this.states[idx] = EMPTY;
          continue;
        }

        // Smoothly slide down funnel slope toward neck center
        if (y >= h - 24) {
          const toCenter = x < w / 2 ? 1 : x > w / 2 ? -1 : dir;
          if (canMoveTo(x + toCenter, y)) {
            const ti = y * w + (x + toCenter);
            this.colors[ti] = col;
            this.shades[ti] = this.shades[idx];
            this.states[ti] = LOOSE;
            this.colors[idx] = 0;
            this.states[idx] = EMPTY;
          } else if (canMoveTo(x + toCenter * 2, y + 1)) {
            const ti = (y + 1) * w + (x + toCenter * 2);
            this.colors[ti] = col;
            this.shades[ti] = this.shades[idx];
            this.states[ti] = LOOSE;
            this.colors[idx] = 0;
            this.states[idx] = EMPTY;
          }
        }
      }
    }
  }

  private tryDropOntoBelt(upperX: number, colorId: number, shade: number): boolean {
    if (this.beltGrains.length >= this.level.trayCapacity) {
      return false;
    }
    const relX = (upperX - this.gridW / 2) * 1.45;
    const lane = 0.14 + Math.random() * 0.74;
    const s = wrapS(relX + (Math.random() - 0.5) * 10);
    this.beltGrains.push({
      s,
      lane,
      wobblePhase: Math.random() * Math.PI * 2,
      speedMul: 0.96 + lane * 0.08 + (Math.random() - 0.5) * 0.04,
      colorId,
      shade,
    });
    // Visually pour grains straight down through the open curved throat onto the moving belt!
    if (this.neckGrains.length < 110) {
      this.neckGrains.push({
        xNorm: Math.max(-0.46, Math.min(0.46, (upperX - this.gridW / 2) / 22)),
        t: 0,
        speed: 3.4 + Math.random() * 1.4,
        colorId,
        size: 3.2 + Math.random() * 1.8,
      });
    }
    return true;
  }

  private stepBucketDraining(dt: number) {
    this.receivingCols = [false, false, false, false];
    const magnetOn = this.magnetTimer > 0;
    const perBucketCap = magnetOn ? 24 : 9;
    const fillHigh = this.beltGrains.length > this.level.trayCapacity * 0.55;

    for (let colIdx = 0; colIdx < 4; colIdx++) {
      const bucket = this.columns[colIdx][0];
      const stream = this.colStreams[colIdx];
      if (!bucket) {
        stream.intensity = Math.max(0, stream.intensity - dt * 11);
        continue;
      }

      const targetColor = bucket.colorId;
      const maxTake = Math.min(perBucketCap, bucket.remaining);
      const colCenterX = ((colIdx + 0.5) / 4) * TRAY_CANVAS_W;
      let taken = 0;
      let sumX = 0;

      // Primary vertical catch zone directly over this bucket (matches the video's straight pouring streams!)
      const tightReach = magnetOn ? 220 : fillHigh ? 130 : 76;

      for (let i = this.beltGrains.length - 1; i >= 0 && taken < maxTake; i--) {
        const g = this.beltGrains[i];
        if (g.colorId !== targetColor) continue;
        const pos = sampleBelt(g.s, g.lane);

        const canReach =
          magnetOn ||
          (pos.isBottom && Math.abs(pos.x - colCenterX) <= tightReach) ||
          (fillHigh && pos.y >= BELT_CY && Math.abs(pos.x - colCenterX) <= 165);

        if (!canReach) continue;

        const last = this.beltGrains.length - 1;
        this.beltGrains[i] = this.beltGrains[last];
        this.beltGrains.pop();

        bucket.remaining--;
        taken++;
        sumX += pos.x;
      }

      // Magnet bonus: pull directly from upper sand artwork too
      if (magnetOn && taken < maxTake) {
        const needed = maxTake - taken;
        let pulled = 0;
        for (let i = this.colors.length - 1; i >= 0 && pulled < needed; i--) {
          if (this.colors[i] === targetColor) {
            const gx = i % this.gridW;
            const gy = Math.floor(i / this.gridW);
            this.colors[i] = 0;
            this.states[i] = EMPTY;
            bucket.remaining--;
            taken++;
            pulled++;
            sumX += (gx / this.gridW) * TRAY_CANVAS_W;
            if (pulled % 5 === 1 && this.flyingGrains.length < 220) {
              this.spawnFlyingGrainFromUpper(gx, gy, colIdx, targetColor);
            }
          }
        }
      }

      if (taken > 0) {
        this.receivingCols[colIdx] = true;
        stream.colorId = targetColor;
        stream.intensity = Math.min(1, stream.intensity + dt * 13);
        stream.scroll = (stream.scroll + dt * 4.4) % 1;
        // Anchor spout smoothly to bottom belt region directly near this bucket
        const avgXNorm = (sumX / taken) / TRAY_CANVAS_W;
        const colNorm = (colIdx + 0.5) / 4;
        // Clamp spout within natural vertical pour angle over the bucket
        const clampedX = Math.max(
          0.11,
          Math.min(0.89, colNorm + (avgXNorm - colNorm) * 0.45)
        );
        stream.targetSourceXNorm = clampedX;
        stream.sourceXNorm += (stream.targetSourceXNorm - stream.sourceXNorm) * Math.min(1, dt * 14);
        this.spawnBucketMouthSplash(colIdx, targetColor);
        sound.playBucketTick(targetColor);
      } else {
        stream.intensity = Math.max(0, stream.intensity - dt * 10);
      }

      if (bucket.remaining <= 0) {
        this.spawnBucketClearBurst(colIdx, targetColor, 26);
        sound.playBucketClear();
        stream.intensity = 0;
        this.columns[colIdx].shift();
        if (this.columns[colIdx][0]) {
          this.columns[colIdx][0].justPromoted = Date.now();
        }
      }
    }
  }

  private spawnBucketMouthSplash(colIdx: number, colorId: number) {
    if (!this.layout || this.splashDrops.length > 130) return;
    const center = this.layout.bucketCenters[colIdx];
    if (!center) return;
    const def = SAND_COLORS[colorId];
    if (!def) return;
    // Emit tiny crisp sand flecks bouncing lightly off the curved mound inside the mouth
    for (let k = 0; k < 3; k++) {
      if (Math.random() > 0.7) continue;
      this.splashDrops.push({
        x: center.x + (Math.random() - 0.5) * 20,
        y: center.y - 1 + (Math.random() - 0.5) * 5,
        vx: (Math.random() - 0.5) * 76,
        vy: -32 - Math.random() * 52,
        life: 0,
        maxLife: 0.22 + Math.random() * 0.18,
        color: k === 0 ? def.lightHex : k === 1 ? def.hex : '#FFFFFF',
        size: k === 2 ? 2.1 : 2.5 + Math.random() * 1.9,
      });
    }
  }

  /** Power-Up 1: Magnet — rapid suction from entire belt & upper tank */
  public activateMagnet(): boolean {
    if (this.phase !== 'PLAYING') return false;
    this.magnetTimer = 4.5;
    sound.playPowerUp('magnet');
    this.emitSnapshot(true);
    return true;
  }

  /** Power-Up 2: Shuffle — brings most-trapped belt colors straight to front buckets */
  public activateShuffle(): boolean {
    if (this.phase !== 'PLAYING') return false;

    const counts = new Map<number, number>();
    for (let i = 0; i < this.beltGrains.length; i++) {
      const c = this.beltGrains[i].colorId;
      counts.set(c, (counts.get(c) || 0) + 1);
    }

    const pool: BucketItem[] = [];
    for (let c = 0; c < 4; c++) {
      pool.push(...this.columns[c]);
    }
    if (pool.length <= 4) return false;

    pool.sort((a, b) => {
      const ca = counts.get(a.colorId) || 0;
      const cb = counts.get(b.colorId) || 0;
      if (cb !== ca) return cb - ca;
      return a.remaining - b.remaining;
    });

    const nextCols: BucketItem[][] = [[], [], [], []];
    const usedTopColors = new Set<number>();
    const chosen: BucketItem[] = [];

    for (let i = 0; i < pool.length && chosen.length < 4; i++) {
      if (!usedTopColors.has(pool[i].colorId)) {
        chosen.push(pool[i]);
        usedTopColors.add(pool[i].colorId);
        pool.splice(i, 1);
        i--;
      }
    }
    while (chosen.length < 4 && pool.length > 0) {
      chosen.push(pool.shift()!);
    }

    chosen.forEach((b, idx) => {
      b.justPromoted = Date.now();
      nextCols[idx].push(b);
    });
    pool.forEach((b, idx) => {
      nextCols[idx % 4].push(b);
    });

    this.columns = nextCols;
    this.overflowTimer = 0;
    for (let c = 0; c < 4; c++) {
      const top = this.columns[c][0];
      if (top) this.spawnBucketClearBurst(c, top.colorId, 10);
    }
    sound.playPowerUp('shuffle');
    this.emitSnapshot(true);
    return true;
  }

  /** Power-Up 3: Rocket — blasts ~850 grains off the belt straight into matching buckets */
  public activateRocket(maxBlast = 850): boolean {
    if (this.phase !== 'PLAYING') return false;
    this.clearBeltGrainsIntoMatchingBuckets(maxBlast);
    this.rocketFx = { x: 0, y: 0.5, active: true, progress: 0 };
    this.overflowTimer = 0;
    sound.playPowerUp('rocket');
    this.emitSnapshot(true);
    return true;
  }

  public reviveFromOverflow() {
    if (this.phase !== 'LOST') return;
    this.clearBeltGrainsIntoMatchingBuckets(1250);
    this.rocketFx = { x: 0, y: 0.5, active: true, progress: 0 };
    this.overflowTimer = 0;
    this.phase = 'PLAYING';
    sound.playPowerUp('rocket');
    this.emitSnapshot(true);
  }

  private clearBeltGrainsIntoMatchingBuckets(limit: number) {
    let blasted = 0;
    for (let i = this.beltGrains.length - 1; i >= 0 && blasted < limit; i--) {
      const g = this.beltGrains[i];
      const target = this.findAnyBucketForColor(g.colorId);
      if (!target) continue;

      const pos = sampleBelt(g.s, g.lane);
      const last = this.beltGrains.length - 1;
      this.beltGrains[i] = this.beltGrains[last];
      this.beltGrains.pop();

      target.bucket.remaining--;
      blasted++;

      if (blasted % 12 === 0) {
        this.spawnFlyingGrainFromBelt(pos.x, pos.y, target.colIdx, g.colorId);
      }
      if (target.bucket.remaining <= 0) {
        this.spawnBucketClearBurst(target.colIdx, g.colorId, 14);
        this.columns[target.colIdx].splice(target.rowIdx, 1);
        if (this.columns[target.colIdx][0]) {
          this.columns[target.colIdx][0].justPromoted = Date.now();
        }
      }
    }

    if (this.layout && blasted > 0) {
      const { trayRect } = this.layout;
      for (let i = 0; i < 36; i++) {
        this.bursts.push({
          x: trayRect.x + Math.random() * trayRect.w,
          y: trayRect.y + Math.random() * trayRect.h,
          vx: (Math.random() - 0.5) * 140,
          vy: -40 - Math.random() * 140,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.35,
          color: i % 2 === 0 ? '#FFE566' : '#FFFFFF',
          size: 3 + Math.random() * 4,
          star: i % 3 === 0,
        });
      }
    }
  }

  private findAnyBucketForColor(
    colorId: number
  ): { colIdx: number; rowIdx: number; bucket: BucketItem } | null {
    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 4; col++) {
        const b = this.columns[col][row];
        if (b && b.colorId === colorId && b.remaining > 0) {
          return { colIdx: col, rowIdx: row, bucket: b };
        }
      }
    }
    return null;
  }

  private spawnFlyingGrainFromBelt(bx: number, by: number, colIdx: number, colorId: number) {
    if (!this.layout) return;
    const { trayRect, bucketCenters } = this.layout;
    const target = bucketCenters[colIdx];
    if (!target) return;
    const sx = trayRect.x + (bx / TRAY_CANVAS_W) * trayRect.w;
    const sy = trayRect.y + (by / TRAY_CANVAS_H) * trayRect.h;
    const def = SAND_COLORS[colorId];
    this.flyingGrains.push({
      x: sx,
      y: sy,
      startX: sx,
      startY: sy,
      ctrlX: (sx + target.x) * 0.5 + (Math.random() - 0.5) * 24,
      ctrlY: sy + 18 + Math.random() * 12,
      targetX: target.x + (Math.random() - 0.5) * 18,
      targetY: target.y,
      t: 0,
      speed: 2.9 + Math.random() * 1.3,
      color: def ? def.lightHex : '#fff',
      size: 3.4 + Math.random() * 2.2,
    });
  }

  private spawnFlyingGrainFromUpper(gx: number, gy: number, colIdx: number, colorId: number) {
    if (!this.layout) return;
    const { topRect, bucketCenters } = this.layout;
    const target = bucketCenters[colIdx];
    if (!target) return;
    const sx = topRect.x + (gx / this.gridW) * topRect.w;
    const sy = topRect.y + (gy / this.gridH) * topRect.h;
    const def = SAND_COLORS[colorId];
    this.flyingGrains.push({
      x: sx,
      y: sy,
      startX: sx,
      startY: sy,
      ctrlX: (sx + target.x) * 0.5 + (Math.random() - 0.5) * 48,
      ctrlY: (sy + target.y) * 0.5,
      targetX: target.x + (Math.random() - 0.5) * 18,
      targetY: target.y,
      t: 0,
      speed: 2.2 + Math.random() * 0.9,
      color: def ? def.lightHex : '#fff',
      size: 3.4 + Math.random() * 2,
    });
  }

  private spawnBucketClearBurst(colIdx: number, colorId: number, count = 20) {
    if (!this.layout) return;
    const center = this.layout.bucketCenters[colIdx];
    if (!center) return;
    const def = SAND_COLORS[colorId];
    const mainHex = def ? def.hex : '#FFB144';
    const lightHex = def ? def.lightHex : '#FFE76E';

    // Expanding luminous white/pastel flash ring directly over the completed box!
    this.completionFlashes.push({
      x: center.x,
      y: center.y + 8,
      life: 0,
      maxLife: 0.42,
      color: lightHex,
    });

    // Soft puffy bright sand mist clouds rising out of the full box mouth
    for (let i = 0; i < 7; i++) {
      const spreadX = (i - 3) * 8 + (Math.random() - 0.5) * 8;
      this.bursts.push({
        x: center.x + spreadX,
        y: center.y + 2 + (Math.random() - 0.5) * 8,
        vx: spreadX * 1.9 + (Math.random() - 0.5) * 28,
        vy: -48 - Math.random() * 58,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.22,
        color: i % 2 === 0 ? '#FFFFFF' : lightHex,
        size: 11 + Math.random() * 9,
        kind: 'puff',
        gravity: -15,
      });
    }

    // Plump spinning 5-point glossy stars popping upward from inside the box!
    const starCount = Math.max(7, Math.round(count * 0.36));
    for (let i = 0; i < starCount; i++) {
      const ang = -Math.PI / 2 + ((i / (starCount - 1)) - 0.5) * 2.25 + (Math.random() - 0.5) * 0.25;
      const spd = 115 + Math.random() * 125;
      const palette = i % 3 === 0 ? '#FFFFFF' : i % 3 === 1 ? '#FFE76E' : mainHex;
      this.bursts.push({
        x: center.x + (Math.random() - 0.5) * 22,
        y: center.y + 2 + (Math.random() - 0.5) * 6,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        life: 0,
        maxLife: 0.62 + Math.random() * 0.34,
        color: palette,
        size: 8.5 + Math.random() * 6.5,
        kind: 'star5',
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 9,
        gravity: 245,
      });
    }

    // Crisp twinkling 4-point diamond sparkles radiating around the burst
    for (let i = 0; i < 10; i++) {
      const ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.35;
      const spd = 70 + Math.random() * 115;
      this.bursts.push({
        x: center.x + (Math.random() - 0.5) * 18,
        y: center.y + 4 + (Math.random() - 0.5) * 10,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        life: 0,
        maxLife: 0.48 + Math.random() * 0.26,
        color: i % 2 === 0 ? '#FFFFFF' : lightHex,
        size: 5 + Math.random() * 4.5,
        kind: 'sparkle4',
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 5,
        gravity: 110,
      });
    }

    // Fine celebratory sand flecks
    for (let i = 0; i < 12; i++) {
      const ang = (Math.PI * 2 * i) / 12 + Math.random() * 0.3;
      const spd = 80 + Math.random() * 120;
      this.bursts.push({
        x: center.x + (Math.random() - 0.5) * 20,
        y: center.y + (Math.random() - 0.5) * 8,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 55,
        life: 0,
        maxLife: 0.4 + Math.random() * 0.26,
        color: i % 2 === 0 ? mainHex : lightHex,
        size: 2.8 + Math.random() * 2.5,
        kind: 'dot',
        gravity: 340,
      });
    }
  }

  private spawnWinConfetti() {
    if (!this.layout) return;
    const colors = ['#FFB144', '#73D23C', '#FFF8DD', '#9160E8', '#FFE76E', '#FF86A6', '#52DEC9'];
    for (let i = 0; i < 95; i++) {
      this.bursts.push({
        x: this.layout.width * (0.15 + Math.random() * 0.7),
        y: this.layout.height * (0.2 + Math.random() * 0.3),
        vx: (Math.random() - 0.5) * 280,
        vy: -140 - Math.random() * 210,
        life: 0,
        maxLife: 1.3 + Math.random() * 0.9,
        color: colors[i % colors.length],
        size: 4 + Math.random() * 5,
        star: i % 3 === 0,
      });
    }
  }

  private updateFx(dt: number) {
    for (let i = this.flyingGrains.length - 1; i >= 0; i--) {
      const g = this.flyingGrains[i];
      g.t += dt * g.speed;
      if (g.t >= 1) {
        this.flyingGrains.splice(i, 1);
        continue;
      }
      const inv = 1 - g.t;
      g.x = inv * inv * g.startX + 2 * inv * g.t * g.ctrlX + g.t * g.t * g.targetX;
      g.y = inv * inv * g.startY + 2 * inv * g.t * g.ctrlY + g.t * g.t * g.targetY;
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const p = this.bursts[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.bursts.splice(i, 1);
        continue;
      }
      const g = p.gravity ?? 320;
      p.vy += g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.vrot) {
        p.rot = (p.rot || 0) + p.vrot * dt;
      }
      if (p.kind === 'puff') {
        p.vx *= Math.max(0, 1 - dt * 2.5);
        p.vy *= Math.max(0, 1 - dt * 1.4);
      }
    }

    for (let i = this.completionFlashes.length - 1; i >= 0; i--) {
      const f = this.completionFlashes[i];
      f.life += dt;
      if (f.life >= f.maxLife) {
        this.completionFlashes.splice(i, 1);
      }
    }

    for (let i = this.splashDrops.length - 1; i >= 0; i--) {
      const d = this.splashDrops[i];
      d.life += dt;
      if (d.life >= d.maxLife) {
        this.splashDrops.splice(i, 1);
        continue;
      }
      d.vy += 290 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
    }

    for (let i = this.neckGrains.length - 1; i >= 0; i--) {
      const n = this.neckGrains[i];
      n.t += dt * n.speed;
      if (n.t >= 1) {
        this.neckGrains.splice(i, 1);
      }
    }

    for (let i = this.swipeTrail.length - 1; i >= 0; i--) {
      const s = this.swipeTrail[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.swipeTrail.splice(i, 1);
      }
    }

    if (this.rocketFx.active) {
      this.rocketFx.progress += dt * 2.2;
      if (this.rocketFx.progress >= 1) {
        this.rocketFx.active = false;
      }
    }
  }

  private renderConveyorTray() {
    const canvas = this.trayCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, TRAY_CANVAS_W, TRAY_CANVAS_H);

    // 1. Exact violet-purple stadium conveyor belt bed sampled from user's frame_hopper.png (#5D43C4)
    drawRoundedStadiumPath(ctx, BELT_LEFT_CX, BELT_RIGHT_CX, BELT_CY, BELT_OUTER_R);
    ctx.fillStyle = '#5D43C4';
    ctx.fill();

    ctx.save();
    drawRoundedStadiumPath(ctx, BELT_LEFT_CX, BELT_RIGHT_CX, BELT_CY, BELT_OUTER_R);
    ctx.clip();

    // Soft ambient depth groove along outer belt edge matching the beveled rim shadow
    drawRoundedStadiumPath(ctx, BELT_LEFT_CX, BELT_RIGHT_CX, BELT_CY, BELT_OUTER_R - 1);
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(42, 22, 118, 0.36)';
    ctx.stroke();

    // 2. Bold chunky rounded TRIANGLE ARROWS marching CLOCKWISE around the belt!
    const arrowCount = 10;
    const spacing = BELT_PERIMETER / arrowCount;
    for (let i = 0; i < arrowCount; i++) {
      const s = wrapS(i * spacing + this.beltOffset);
      const pt = sampleBelt(s, 0.52);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.angle);
      ctx.beginPath();
      ctx.moveTo(8.5, 0);
      ctx.lineTo(-5.8, -7.2);
      ctx.lineTo(-5.8, 7.2);
      ctx.closePath();
      ctx.fillStyle = 'rgba(154, 134, 232, 0.65)';
      ctx.strokeStyle = 'rgba(154, 134, 232, 0.65)';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2.0;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 3. Lush, dense, chunky orbiting sand carpet riding clockwise around the moving belt!
    const nowSec = this.tickCount * 0.016;
    const maxDraw = this.beltGrains.length;
    for (let i = 0; i < maxDraw; i++) {
      const g = this.beltGrains[i];
      const wobble = Math.sin(nowSec * 3.2 + g.wobblePhase) * 0.026;
      const pos = sampleBelt(g.s, g.lane + wobble);
      const shadeIdx = Math.max(0, Math.min(4, Math.round((g.shade + 28) / 14)));
      const lut = this.colorLut[g.colorId];
      // Slightly larger chunky sand dots overlap smoothly like a rich flowing ribbon of sand
      ctx.fillStyle = lut ? lut[shadeIdx] : '#fff';
      const sz = (i & 3) === 0 ? 4.8 : 4.2;
      ctx.fillRect(pos.x - sz * 0.5, pos.y - sz * 0.5, sz, sz);
    }

    // Outer subtle bevel highlight inside rim (leaving top-center pouring mouth open!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, TRAY_CANVAS_W / 2 - 22, TRAY_CANVAS_H);
    ctx.rect(TRAY_CANVAS_W / 2 + 22, 0, TRAY_CANVAS_W / 2 - 22, TRAY_CANVAS_H);
    ctx.rect(0, 12, TRAY_CANVAS_W, TRAY_CANVAS_H - 12);
    ctx.clip();
    drawRoundedStadiumPath(ctx, BELT_LEFT_CX, BELT_RIGHT_CX, BELT_CY, BELT_OUTER_R - 1);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(24, 16, 62, 0.42)';
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  private render() {
    // 1. Upper Sand Artwork Tank
    if (this.topCanvas && this.topImgData) {
      const ctx = this.topCanvas.getContext('2d');
      if (ctx) {
        const data = this.topImgData.data;
        const w = this.gridW;
        const h = this.gridH;
        const [er, eg, eb] = this.emptyTopRgb;

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = y * w + x;
            const p = idx * 4;
            const c = this.colors[idx];

            if (this.isUpperWall(x, y)) {
              // Transparent so the crisp SVG curved white-beveled shield funnel frame shines through cleanly!
              data[p] = 0;
              data[p + 1] = 0;
              data[p + 2] = 0;
              data[p + 3] = 0;
              continue;
            }

            if (c === 0) {
              // Slight horizontal shade line separating the open chamber just like the screenshot
              const chamberTopShade = y >= this.gridH - 30 && y < this.gridH - 27 ? -10 : 0;
              data[p] = Math.max(0, er + chamberTopShade);
              data[p + 1] = Math.max(0, eg + chamberTopShade);
              data[p + 2] = Math.max(0, eb + chamberTopShade);
              data[p + 3] = 255;
              continue;
            }

            const def = SAND_COLORS[c];
            const sh = this.shades[idx];
            const looseBoost = this.states[idx] === LOOSE ? 8 : 0;
            data[p] = Math.max(0, Math.min(255, def.rgb[0] + sh + looseBoost));
            data[p + 1] = Math.max(0, Math.min(255, def.rgb[1] + sh + looseBoost));
            data[p + 2] = Math.max(0, Math.min(255, def.rgb[2] + sh + looseBoost));
            data[p + 3] = 255;
          }
        }
        ctx.putImageData(this.topImgData, 0, 0);
      }
    }

    // 2. Moving Clockwise Conveyor Belt + Orbiting Sand Grains
    this.renderConveyorTray();

    // 3. Overlay FX Canvas (flying streams, cursor, rocket, bursts)
    if (this.overlayCanvas && this.layout) {
      const ctx = this.overlayCanvas.getContext('2d');
      if (ctx) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, this.layout.width, this.layout.height);

        // Silky translucent white finger swipe ribbon matching the video
        if (this.swipeTrail.length >= 2) {
          const { topRect } = this.layout;
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (let i = 1; i < this.swipeTrail.length; i++) {
            const p0 = this.swipeTrail[i - 1];
            const p1 = this.swipeTrail[i];
            const alpha = Math.max(0, (1 - p1.life / p1.maxLife) * 0.34);
            if (alpha <= 0.01) continue;
            const width = Math.max(2, (1 - p1.life / p1.maxLife) * (BRUSH_RADII[this.brushSize] / this.gridW) * topRect.w * 1.45);
            ctx.beginPath();
            ctx.moveTo(topRect.x + p0.x * topRect.w, topRect.y + p0.y * topRect.h);
            ctx.lineTo(topRect.x + p1.x * topRect.w, topRect.y + p1.y * topRect.h);
            ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
            ctx.lineWidth = width;
            ctx.stroke();
          }
          ctx.restore();
        }

        if (this.pointerDown && this.pointerGridX >= 0 && this.phase === 'PLAYING') {
          const { topRect } = this.layout;
          const cx = topRect.x + (this.pointerGridX / this.gridW) * topRect.w;
          const cy = topRect.y + (this.pointerGridY / this.gridH) * topRect.h;
          const pr = (BRUSH_RADII[this.brushSize] / this.gridW) * topRect.w;
          ctx.beginPath();
          ctx.arc(cx, cy, pr, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(cx, cy, 5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.fill();
        }

        // Live falling grains visibly pouring straight through the open curved throat onto the moving belt!
        if (this.neckGrains.length > 0) {
          const { topRect, trayRect } = this.layout;
          const throatCenterX = (trayRect.x + trayRect.w * 0.5);
          const throatWidth = Math.max(22, trayRect.w * 0.095);
          const yStart = topRect.y + topRect.h - 4;
          const yEnd = trayRect.y + trayRect.h * 0.24;
          for (const n of this.neckGrains) {
            const def = SAND_COLORS[n.colorId];
            if (!def) continue;
            // Subtle rightward drift at the bottom as grains hit the clockwise belt!
            const beltDrag = n.t > 0.65 ? (n.t - 0.65) * 28 : 0;
            const gx = throatCenterX + n.xNorm * throatWidth + beltDrag;
            const gy = yStart + (yEnd - yStart) * n.t;
            ctx.fillStyle = def.lightHex;
            ctx.fillRect(gx - n.size * 0.5, gy - n.size * 0.5, n.size, n.size);
          }
        }

        // Thick continuous pouring sand waterfalls from conveyor belt straight into matching buckets!
        this.renderPouringStreams(ctx);

        // Splash droplets bouncing right off the open bucket mouth
        for (const d of this.splashDrops) {
          const alpha = 1 - d.life / d.maxLife;
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.fillStyle = d.color;
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        for (const g of this.flyingGrains) {
          ctx.fillStyle = g.color;
          ctx.beginPath();
          ctx.arc(g.x, g.y, g.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }

        if (this.rocketFx.active) {
          const { trayRect } = this.layout;
          const rx = trayRect.x + this.rocketFx.progress * trayRect.w;
          const ry = trayRect.y + trayRect.h * 0.5;
          const grad = ctx.createLinearGradient(rx - 90, ry, rx + 10, ry);
          grad.addColorStop(0, 'rgba(255, 224, 102, 0)');
          grad.addColorStop(1, 'rgba(255, 245, 190, 0.95)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = 18;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(Math.max(trayRect.x, rx - 90), ry);
          ctx.lineTo(rx, ry);
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(rx, ry, 10, 0, Math.PI * 2);
          ctx.fill();
        }

        // Expanding luminous ring & glow flash when a box fills completely
        for (const f of this.completionFlashes) {
          const p = f.life / f.maxLife;
          const ease = 1 - Math.pow(1 - p, 3);
          const alpha = (1 - p) * 0.9;
          ctx.save();
          // Soft inner pop glow
          const glowR = 16 + ease * 36;
          const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, glowR);
          grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
          grad.addColorStop(0.55, f.color);
          grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.globalAlpha = alpha * 0.72;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(f.x, f.y, glowR, 0, Math.PI * 2);
          ctx.fill();

          // Crisp expanding halo ring
          ctx.globalAlpha = alpha * 0.85;
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = Math.max(1, (1 - p) * 5);
          ctx.beginPath();
          ctx.arc(f.x, f.y, 12 + ease * 34, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        for (const p of this.bursts) {
          const ratio = p.life / p.maxLife;
          const alpha = p.kind === 'puff' ? (1 - ratio) * 0.78 : Math.min(1, (1 - ratio) * 1.45);
          ctx.save();
          ctx.globalAlpha = Math.max(0, alpha);

          if (p.kind === 'puff') {
            const r = p.size * (0.75 + ratio * 0.95);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fill();
          } else if (p.kind === 'star5' || (p.star && !p.kind)) {
            const popScale = ratio < 0.2 ? 0.5 + (ratio / 0.2) * 0.7 : 1.2 - ratio * 0.55;
            const r = p.size * popScale;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot || 0);
            ctx.fillStyle = p.color;
            this.drawStar(ctx, 0, 0, 5, r, r * 0.48);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          } else if (p.kind === 'sparkle4') {
            const twinkle = 0.75 + Math.sin(ratio * Math.PI * 3) * 0.35;
            const r = p.size * (1 - ratio * 0.45) * twinkle;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot || 0);
            ctx.fillStyle = p.color;
            this.drawStar(ctx, 0, 0, 4, r, r * 0.28);
          } else {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
        ctx.globalAlpha = 1;
        ctx.restore();
      }
    }
  }

  private renderPouringStreams(ctx: CanvasRenderingContext2D) {
    if (!this.layout) return;
    const { trayRect, bucketCenters } = this.layout;
    const nowSec = this.tickCount * 0.016;

    for (let colIdx = 0; colIdx < 4; colIdx++) {
      const stream = this.colStreams[colIdx];
      if (stream.intensity <= 0.03) continue;
      const target = bucketCenters[colIdx];
      const def = SAND_COLORS[stream.colorId];
      if (!target || !def) continue;

      const power = stream.intensity;
      // Source peels smoothly off the bottom rim of the moving conveyor belt
      const x0 = trayRect.x + stream.sourceXNorm * trayRect.w;
      const y0 = trayRect.y + trayRect.h - 14;
      // Target lands cleanly inside the open top cavity of the matching box
      const x1 = target.x;
      const y1 = target.y + 4;

      // Graceful curved waterfall arc matching the video's lively pouring ribbon
      const cx = (x0 + x1) * 0.5 + (x1 - x0) * 0.16 + Math.sin(nowSec * 11 + colIdx * 2.1) * 2.2;
      const cy = y0 + (y1 - y0) * 0.36;

      const sample = (t: number) => {
        const inv = 1 - t;
        const x = inv * inv * x0 + 2 * inv * t * cx + t * t * x1;
        const y = inv * inv * y0 + 2 * inv * t * cy + t * t * y1;
        const dx = 2 * inv * (cx - x0) + 2 * t * (x1 - cx);
        const dy = 2 * inv * (cy - y0) + 2 * t * (y1 - cy);
        const len = Math.hypot(dx, dy) || 1;
        return { x, y, nx: -dy / len, ny: dx / len };
      };

      const lut = this.colorLut[stream.colorId];
      const grainPalette = lut
        ? [lut[0], lut[1], lut[2], lut[3], lut[4]]
        : [def.darkHex, def.hex, def.hex, def.lightHex, '#FFFFFF'];

      // 1. Soft translucent sand-core mist underneath individual grains so stream feels lush & continuous
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
      ctx.strokeStyle = def.hex;
      ctx.globalAlpha = 0.28 * power;
      ctx.lineWidth = 10.5 * power;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();

      // 2. Dense cascading waterfall made of crisp swirling individual sand grains (NO plastic border!)
      const totalGrains = Math.round(92 * power);
      for (let i = 0; i < totalGrains; i++) {
        const seed = i * 127.1 + colIdx * 311.7;
        const h1 = Math.sin(seed) * 43758.5453;
        const r1 = h1 - Math.floor(h1); // 0..1 deterministic random
        const h2 = Math.sin(seed * 1.37 + 19.3) * 29431.112;
        const r2 = h2 - Math.floor(h2);
        const h3 = Math.sin(seed * 2.13 + 7.7) * 18421.77;
        const r3 = h3 - Math.floor(h3);

        // Gravity-accelerated downward scroll so grains fall faster near the box mouth!
        const speedMul = 0.85 + r2 * 0.45;
        const rawT = (i / totalGrains + stream.scroll * 1.55 * speedMul) % 1;
        const t = rawT * 0.35 + rawT * rawT * 0.65;
        const pt = sample(t);

        // Wide funnel pull right off the belt (t≈0), narrows into a tight silky stream, fans gently on impact (t≈1)
        const widthProfile =
          t < 0.24
            ? 24 * (1 - t / 0.24) + 12 * (t / 0.24)
            : t > 0.82
            ? 9 + ((t - 0.82) / 0.18) * 14
            : 11.5 - (t - 0.24) * 3.5;

        // Concentrates densely in the center while letting loose flecks flutter organically on the sides
        const bell = (r1 + r3 - 1) * 1.05; // triangular distribution in [-1, 1]
        const flutter = Math.sin(nowSec * 16 + seed) * 1.8 * (t < 0.2 ? 0.5 : 1);
        const lat = bell * widthProfile * 0.62 * power + flutter;

        const gx = pt.x + pt.nx * lat;
        const gy = pt.y + pt.ny * lat;
        const sz = (2.3 + r2 * 2.1) * (0.85 + power * 0.2);

        // Pick crisp natural sand shade (mostly rich base + bright highlights, occasional dark speck)
        let color = grainPalette[2];
        if (r3 > 0.88) color = '#FFFFFF';
        else if (r3 > 0.6) color = grainPalette[3];
        else if (r3 > 0.3) color = grainPalette[2];
        else if (r3 > 0.12) color = grainPalette[1];
        else color = grainPalette[0];

        ctx.fillStyle = color;
        ctx.globalAlpha = r3 > 0.88 ? 0.72 * power : (0.86 + r2 * 0.14) * power;
        ctx.fillRect(gx - sz * 0.5, gy - sz * 0.5, sz, sz);
      }

      // 3. Extra lively fluttering outer sand grains spilling gently around the pouring arc
      for (let i = 0; i < 12; i++) {
        const seed = i * 73.9 + colIdx * 91.3;
        const r = (Math.sin(seed) * 43758.5) % 1;
        const absR = Math.abs(r);
        const t = (i / 12 + stream.scroll * 1.3 + colIdx * 0.21) % 1;
        const pt = sample(t);
        const dir = i % 2 === 0 ? 1 : -1;
        const offset = (9 + absR * 10 + t * 5) * power * dir;
        const sz = 2.1 + absR * 1.8;
        ctx.fillStyle = i % 3 === 0 ? def.lightHex : def.hex;
        ctx.globalAlpha = (1 - t * 0.3) * 0.82 * power;
        ctx.fillRect(
          pt.x + pt.nx * offset - sz * 0.5,
          pt.y + pt.ny * offset - sz * 0.5,
          sz,
          sz
        );
      }

      // 4. Soft granular landing crest inside the open box mouth (no harsh black ellipse!)
      ctx.globalAlpha = 0.9 * power;
      const moundR = (10 + Math.sin(nowSec * 18 + colIdx) * 1.2) * power;
      const moundGrad = ctx.createRadialGradient(x1, y1 + 1, 0, x1, y1 + 1, moundR);
      moundGrad.addColorStop(0, '#FFFFFF');
      moundGrad.addColorStop(0.35, def.lightHex);
      moundGrad.addColorStop(0.85, def.hex);
      moundGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = moundGrad;
      ctx.beginPath();
      ctx.ellipse(x1, y1 + 1, moundR * 1.35, moundR * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 1;
    }
  }

  private drawStar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    spikes: number,
    outerR: number,
    innerR: number
  ) {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
    ctx.fill();
  }

  private getFillPercent(): number {
    if (this.level.trayCapacity <= 0) return 0;
    return Math.min(100, Math.max(0, Math.round((this.beltGrains.length / this.level.trayCapacity) * 100)));
  }

  private getRemainingBucketTotal(): number {
    let sum = 0;
    for (let c = 0; c < 4; c++) {
      for (const b of this.columns[c]) sum += Math.max(0, b.remaining);
    }
    return sum;
  }

  private emitSnapshot(force: boolean) {
    const now = performance.now();
    if (!force && now - this.lastSnapshotTime < 65) return;
    this.lastSnapshotTime = now;

    const fillPercent = this.getFillPercent();
    const totalBuckets =
      this.columns[0].length +
      this.columns[1].length +
      this.columns[2].length +
      this.columns[3].length;

    let hasAnyLoose = false;
    for (let i = 0; i < this.states.length; i++) {
      if (this.states[i] === LOOSE) {
        hasAnyLoose = true;
        break;
      }
    }

    this.onSnapshot({
      phase: this.phase,
      fillPercent,
      isDanger: fillPercent >= 95,
      columns: this.columns.map((col) => col.map((b) => ({ ...b }))),
      receivingCols: [...this.receivingCols] as [boolean, boolean, boolean, boolean],
      remainingGrains: this.getRemainingBucketTotal(),
      totalGrains: this.level.totalGrains,
      magnetTimeLeft: this.magnetTimer,
      trayCount: this.beltGrains.length,
      trayCapacity: this.level.trayCapacity,
      overflowProgress: Math.min(1, this.overflowTimer / 0.95),
      canShuffle: totalBuckets > 4,
      hasAnyLoose,
    });
  }
}
