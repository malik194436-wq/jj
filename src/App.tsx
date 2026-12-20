import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Coins, Settings } from 'lucide-react';
import {
  BrushSize,
  DEFAULT_PROGRESS,
  POWER_UP_COSTS,
  PowerUpType,
  REVIVE_COST,
  SavedProgress,
} from './game/types';
import { createLevel, TOTAL_LEVELS } from './game/levels';
import { EngineSnapshot, SandGameEngine } from './game/sandEngine';
import { sound } from './game/sound';
import { Bucket3D } from './components/Bucket3D';
import { PowerUpBar } from './components/PowerUpBar';
import {
  LevelSelectModal,
  LoseModal,
  SettingsModal,
  WinModal,
} from './components/Modals';

const STORAGE_KEY = 'sand_flow_puzzle_v1';

function loadProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
      powerUps: {
        ...DEFAULT_PROGRESS.powerUps,
        ...(parsed.powerUps || {}),
      },
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export default function App() {
  const [progress, setProgress] = useState<SavedProgress>(loadProgress);
  const [showLevelSelect, setShowLevelSelect] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [hasSwipedOnce, setHasSwipedOnce] = useState(false);
  const [rewardGrantedForLevel, setRewardGrantedForLevel] = useState<string | null>(null);

  const levelRef = useRef(createLevel(progress.currentLevel));
  const engineRef = useRef<SandGameEngine | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const topCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const trayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bucketSlotRefs = useRef<(HTMLDivElement | null)[]>([null, null, null, null]);
  const levelRunTokenRef = useRef(0);

  const [snapshot, setSnapshot] = useState<EngineSnapshot>(() => ({
    phase: 'INTRO',
    fillPercent: 0,
    isDanger: false,
    columns: levelRef.current.initialColumns,
    receivingCols: [false, false, false, false],
    remainingGrains: levelRef.current.totalGrains,
    totalGrains: levelRef.current.totalGrains,
    magnetTimeLeft: 0,
    trayCount: 0,
    trayCapacity: levelRef.current.trayCapacity,
    overflowProgress: 0,
    canShuffle: true,
    hasAnyLoose: false,
  }));

  // Persist progress & sync sound/brush settings
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // ignore storage quota errors
    }
    sound.setEnabled(progress.soundEnabled);
    engineRef.current?.setBrushSize(progress.brushSize);
  }, [progress]);

  // Measure DOM coordinates so flying sand arcs line up with real elements
  const measureLayout = useCallback(() => {
    const board = boardRef.current;
    const top = topCanvasRef.current;
    const tray = trayCanvasRef.current;
    const engine = engineRef.current;
    if (!board || !top || !tray || !engine) return;

    const br = board.getBoundingClientRect();
    const tr = top.getBoundingClientRect();
    const yr = tray.getBoundingClientRect();
    const centers = bucketSlotRefs.current.map((el, idx) => {
      if (!el) {
        return { x: br.width * ((idx + 0.5) / 4), y: yr.bottom - br.top + 38 };
      }
      const r = el.getBoundingClientRect();
      return {
        x: r.left - br.left + r.width * 0.5,
        y: r.top - br.top + r.height * 0.28,
      };
    });

    engine.setLayout({
      width: br.width,
      height: br.height,
      topRect: {
        x: tr.left - br.left,
        y: tr.top - br.top,
        w: tr.width,
        h: tr.height,
      },
      trayRect: {
        x: yr.left - br.left,
        y: yr.top - br.top,
        w: yr.width,
        h: yr.height,
      },
      bucketCenters: centers,
    });
  }, []);

  // Create engine & start main RAF loop
  useEffect(() => {
    const engine = new SandGameEngine(levelRef.current, (snap) => {
      setSnapshot(snap);
    });
    engine.setBrushSize(progress.brushSize);
    engineRef.current = engine;
    engine.attachCanvases(topCanvasRef.current, trayCanvasRef.current, overlayCanvasRef.current);

    measureLayout();
    const rafIdHolder = { id: 0 };
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      engine.step(dt);
      rafIdHolder.id = requestAnimationFrame(loop);
    };
    rafIdHolder.id = requestAnimationFrame(loop);

    const onResize = () => measureLayout();
    window.addEventListener('resize', onResize);
    const resizeTimer = window.setTimeout(measureLayout, 120);

    return () => {
      cancelAnimationFrame(rafIdHolder.id);
      window.removeEventListener('resize', onResize);
      window.clearTimeout(resizeTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measureLayout]);

  // Grant coin reward once per level victory
  useEffect(() => {
    const token = `${levelRef.current.id}-${levelRunTokenRef.current}`;
    if (snapshot.phase === 'WON' && rewardGrantedForLevel !== token) {
      setRewardGrantedForLevel(token);
      const reward = levelRef.current.rewardCoins;
      setProgress((prev) => ({
        ...prev,
        coins: prev.coins + reward,
        completedLevels: prev.completedLevels.includes(levelRef.current.id)
          ? prev.completedLevels
          : [...prev.completedLevels, levelRef.current.id],
      }));
    }
  }, [snapshot.phase, rewardGrantedForLevel]);

  // Pause simulation while modals are open
  useEffect(() => {
    const anyModal = showLevelSelect || showSettings;
    engineRef.current?.setPaused(anyModal);
  }, [showLevelSelect, showSettings]);

  const startLevel = useCallback(
    (levelId: number) => {
      const safeId = Math.max(1, Math.min(TOTAL_LEVELS, levelId));
      const lvl = createLevel(safeId);
      levelRef.current = lvl;
      levelRunTokenRef.current += 1;
      setRewardGrantedForLevel(null);
      setHasSwipedOnce(false);
      setShowLevelSelect(false);
      setShowSettings(false);
      engineRef.current?.loadLevel(lvl);
      setProgress((prev) => ({ ...prev, currentLevel: safeId }));
      setTimeout(measureLayout, 60);
    },
    [measureLayout]
  );

  // Pointer handlers for swiping the sand artwork
  const handleCanvasPointer = (
    e: React.PointerEvent<HTMLCanvasElement>,
    kind: 'down' | 'move'
  ) => {
    const canvas = topCanvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) return;
    const rect = canvas.getBoundingClientRect();
    const normX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const normY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    if (kind === 'down') {
      canvas.setPointerCapture(e.pointerId);
      setHasSwipedOnce(true);
      engine.onPointerDown(normX, normY);
    } else {
      engine.onPointerMove(normX, normY);
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = topCanvasRef.current;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    engineRef.current?.onPointerUp();
  };

  const handleUsePowerUp = (type: PowerUpType) => {
    sound.unlock();
    const engine = engineRef.current;
    if (!engine || snapshot.phase !== 'PLAYING') return;

    const currentStock = progress.powerUps[type];
    const cost = POWER_UP_COSTS[type];
    if (currentStock <= 0 && progress.coins < cost) return;

    let applied = false;
    if (type === 'magnet') applied = engine.activateMagnet();
    if (type === 'shuffle') applied = engine.activateShuffle();
    if (type === 'rocket') applied = engine.activateRocket();

    if (!applied) return;

    setProgress((prev) => {
      if (prev.powerUps[type] > 0) {
        return {
          ...prev,
          powerUps: { ...prev.powerUps, [type]: prev.powerUps[type] - 1 },
        };
      }
      return { ...prev, coins: Math.max(0, prev.coins - cost) };
    });
  };

  const handleRevive = () => {
    if (progress.coins < REVIVE_COST) return;
    sound.unlock();
    setProgress((prev) => ({ ...prev, coins: Math.max(0, prev.coins - REVIVE_COST) }));
    engineRef.current?.reviveFromOverflow();
  };

  const handleResetProgress = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setProgress(DEFAULT_PROGRESS);
    startLevel(1);
  };

  const handleToggleSound = () => {
    setProgress((prev) => {
      const next = !prev.soundEnabled;
      sound.setEnabled(next);
      if (next) sound.playClick();
      return { ...prev, soundEnabled: next };
    });
  };

  const handleBrushChange = (brushSize: BrushSize) => {
    sound.playClick();
    setProgress((prev) => ({ ...prev, brushSize }));
  };

  const levelMeta = levelRef.current;
  const fillPercent = snapshot.fillPercent;
  const isDanger = snapshot.isDanger;
  const hasNextLevel = levelMeta.id < TOTAL_LEVELS;

  return (
    <div className="relative h-dvh w-full flex flex-col items-center justify-center overflow-hidden">
      {/* Subtle decorative soft shapes on wide desktop screens */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden hidden md:block">
        <div
          className="absolute -left-24 top-20 w-72 h-72 rounded-full opacity-25 animate-float-slow"
          style={{ background: 'radial-gradient(circle, #FFFFFF 0%, transparent 70%)' }}
        />
        <div
          className="absolute -right-20 bottom-16 w-80 h-80 rounded-full opacity-25 animate-float-slow"
          style={{
            background: 'radial-gradient(circle, #E0DCFF 0%, transparent 70%)',
            animationDelay: '2.5s',
          }}
        />
      </div>

      {/* Main Game Shell (centered portrait column matching real 9:20 mobile screen proportions) */}
      <div
        ref={boardRef}
        className="relative flex flex-col w-full max-w-[430px] h-full max-h-[960px] px-2 justify-between overflow-hidden"
        style={{
          paddingTop: 'max(14px, env(safe-area-inset-top))',
          paddingBottom: 'max(8px, env(safe-area-inset-bottom))',
        }}
      >
        {/* Flying sand stream & confetti overlay canvas spanning the entire board */}
        <canvas
          ref={overlayCanvasRef}
          className="pointer-events-none absolute inset-0 w-full h-full z-30"
        />

        {/* Top HUD: Coins | Level | Settings */}
        <header className="relative z-20 flex items-center justify-between gap-2 pb-2 shrink-0">
          {/* Coin Counter */}
          <div
            className="flex items-center gap-1.5 rounded-full pl-1.5 pr-3.5 py-1 border-2 border-white/90 shrink-0"
            style={{
              background: 'linear-gradient(180deg, #6A57B8 0%, #4E3E94 100%)',
              boxShadow: '0 4px 0 rgba(52, 39, 108, 0.5), inset 0 2px 2px rgba(255,255,255,0.2)',
            }}
          >
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center border-2 border-[#FFF2A8]"
              style={{ background: 'linear-gradient(180deg, #FFE65C 0%, #F59E0B 100%)' }}
            >
              <Coins className="w-4 h-4 text-[#78350F] stroke-[2.5]" />
            </div>
            <span className="font-display font-bold text-[17px] text-white tabular-nums leading-none text-stroke-sm">
              {progress.coins}
            </span>
          </div>

          {/* Clickable Level Pill */}
          <button
            type="button"
            onClick={() => {
              sound.unlock();
              sound.playClick();
              setShowLevelSelect(true);
            }}
            className="px-6 py-1.5 rounded-full border-2 border-white/90 cursor-pointer active:scale-95 transition-transform whitespace-nowrap shrink-0"
            style={{
              background: 'linear-gradient(180deg, #6A57B8 0%, #4E3E94 100%)',
              boxShadow: '0 4px 0 rgba(52, 39, 108, 0.5), inset 0 2px 2px rgba(255,255,255,0.2)',
            }}
          >
            <span className="font-display font-bold text-[19px] text-white leading-none text-stroke-sm">
              Level {levelMeta.id}
            </span>
          </button>

          {/* Settings Gear Button */}
          <button
            type="button"
            onClick={() => {
              sound.unlock();
              sound.playClick();
              setShowSettings(true);
            }}
            aria-label="Open settings"
            className="w-11 h-11 rounded-full flex items-center justify-center border-2 border-white/90 cursor-pointer active:scale-92 transition-transform shrink-0"
            style={{
              background: 'linear-gradient(180deg, #9F8BFF 0%, #735CE0 100%)',
              boxShadow: '0 4px 0 rgba(58, 43, 128, 0.52), inset 0 2px 2px rgba(255,255,255,0.35)',
            }}
          >
            <Settings className="w-5 h-5 text-white stroke-[2.6]" />
          </button>
        </header>

        {/* Connected Hourglass Hopper + Buffer Tray Assembly */}
        <div className="relative z-10 flex-1 min-h-0 w-full flex flex-col items-center justify-center overflow-hidden">
          {/* USER'S EXACT GLASS HOPPER + CONVEYOR FRAME (true transparent cutout over live game layers!) */}
          <div className="relative w-full max-w-[410px] flex-1 min-h-0 flex items-center justify-center py-0.5 overflow-hidden">
            <div
              className="relative h-full max-h-[610px] w-auto max-w-full mx-auto"
              style={{
                aspectRatio: '877 / 1439',
                filter: isDanger
                  ? 'drop-shadow(0 0 12px rgba(239, 68, 68, 0.65))'
                  : 'drop-shadow(0 8px 16px rgba(48, 34, 108, 0.28))',
              }}
            >
              {/* Layer 1: Live solid empty lavender funnel backdrop connecting upper chamber straight through the open neck */}
              <div
                className="pointer-events-none absolute z-0"
                style={{
                  left: '3.65%',
                  width: '92.82%',
                  top: '2.02%',
                  height: '77.8%',
                  background: '#7F60DC',
                  clipPath:
                    'polygon(0% 0%, 100% 0%, 100% 86.2%, 55% 96.5%, 55% 100%, 45% 100%, 45% 96.5%, 0% 86.2%)',
                }}
              />

              {/* Layer 2: Upper Sand Artwork + Empty Funnel Chamber Canvas (clipped inside user's exact bevel walls) */}
              <div
                className="absolute z-10 overflow-hidden"
                style={{
                  left: '3.65%',
                  width: '92.82%',
                  top: '2.02%',
                  height: '77.14%',
                  clipPath:
                    'polygon(0% 0%, 100% 0%, 100% 86.2%, 54.5% 96.5%, 54.5% 100%, 45.5% 100%, 45.5% 96.5%, 0% 86.2%)',
                }}
              >
                <canvas
                  ref={topCanvasRef}
                  onPointerDown={(e) => handleCanvasPointer(e, 'down')}
                  onPointerMove={(e) => handleCanvasPointer(e, 'move')}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerCancel={handleCanvasPointerUp}
                  onPointerLeave={handleCanvasPointerUp}
                  className="w-full h-full block cursor-crosshair touch-none"
                  style={{ imageRendering: 'auto' }}
                />

                {/* Subtle swipe hint hovering cleanly above the empty lavender chamber */}
                {snapshot.phase === 'PLAYING' && !hasSwipedOnce && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-[28%] flex justify-center z-20">
                    <div className="relative flex items-center gap-2 bg-indigo-950/60 text-white px-3.5 py-1.5 rounded-full border border-white/55 shadow-md animate-bounce">
                      <span className="w-2.5 h-2.5 rounded-full bg-white" />
                      <span className="font-display font-bold text-xs whitespace-nowrap">
                        Swipe sand to pour
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Layer 3: Live Moving Conveyor Belt Stadium Canvas tucked EXACTLY behind frame_hopper.png */}
              <div
                className={`absolute z-10 ${isDanger ? 'animate-danger-shake' : ''}`}
                style={{
                  left: '3.65%',
                  width: '92.82%',
                  top: '79.22%',
                  height: '17.72%',
                }}
              >
                <div className="relative w-full h-full rounded-full overflow-hidden">
                  <canvas
                    ref={trayCanvasRef}
                    className="w-full h-full block"
                  />
                </div>
              </div>

              {/* Layer 4: Live Glossy Golden-Orange % Progress Bar tucked EXACTLY inside the user's white inner capsule ring */}
              <div
                className={`pointer-events-none absolute z-10 rounded-full overflow-hidden bg-[#371074] ${
                  isDanger ? 'animate-danger-pulse' : ''
                }`}
                style={{
                  left: '16.19%',
                  width: '67.62%',
                  top: '86.10%',
                  height: '4.66%',
                  boxShadow: 'inset 0 2px 4px rgba(18, 8, 48, 0.72)',
                }}
              >
                <div
                  className="h-full transition-all duration-100 ease-out"
                  style={{
                    width: `${fillPercent}%`,
                    borderRadius: fillPercent >= 96 ? '9999px' : '9999px 4px 4px 9999px',
                    background: isDanger
                      ? 'linear-gradient(180deg, #FF7B7B 0%, #EF3434 52%, #B81414 100%)'
                      : 'linear-gradient(180deg, #FFD019 0%, #FF9500 48%, #E65C00 100%)',
                    boxShadow: isDanger
                      ? 'inset 0 2px 2px rgba(255,235,235,0.65), inset 0 -2px 3px rgba(120,10,10,0.55)'
                      : 'inset 0 2px 2px rgba(255,248,196,0.72), inset 0 -2px 3px rgba(154,52,0,0.52)',
                  }}
                />
                {/* Crisp subtle vertical divider ticks */}
                <div className="pointer-events-none absolute inset-0 flex justify-evenly opacity-15">
                  <span className="w-[1px] h-full bg-white" />
                  <span className="w-[1px] h-full bg-white" />
                  <span className="w-[1px] h-full bg-white" />
                </div>
                {/* Centered bold percentage */}
                <div className="absolute inset-0 flex items-center justify-center gap-1">
                  <span className="font-display font-bold text-[13px] text-white tabular-nums leading-none text-stroke-sm">
                    {fillPercent}%
                  </span>
                  {isDanger && (
                    <AlertTriangle className="w-3.5 h-3.5 text-yellow-200 stroke-[3] drop-shadow" />
                  )}
                </div>
              </div>

              {/* Layer 5: USER'S EXACT 3D GLASS FRAME PNG ON TOP — 100% pixel-faithful! */}
              <img
                src="/assets/frame_hopper.png"
                alt=""
                draggable={false}
                aria-hidden="true"
                className="pointer-events-none select-none absolute inset-0 w-full h-full z-20"
              />
            </div>
          </div>

          {/* 4 Active Buckets + 2 Tightly Stacked Queued Rows Underneath (matching real mobile framing!) */}
          <div className="relative z-10 w-full max-w-[392px] grid grid-cols-4 gap-2 px-2 pt-2.5 pb-0 shrink-0">
            {[0, 1, 2, 3].map((colIdx) => {
              const col = snapshot.columns[colIdx] || [];
              const active = col[0];
              const nextOne = col[1];
              const thirdOne = col[2];
              const isReceiving = snapshot.receivingCols[colIdx];

              return (
                <div
                  key={colIdx}
                  className="flex flex-col items-center gap-1"
                >
                  {/* Active Top Bucket */}
                  <div
                    ref={(el) => {
                      bucketSlotRefs.current[colIdx] = el;
                    }}
                    className="w-full"
                  >
                    {active ? (
                      <Bucket3D
                        key={active.id}
                        bucket={active}
                        isActive={true}
                        isReceiving={isReceiving}
                      />
                    ) : (
                      <div className="w-full h-[64px] rounded-[14px] border-2 border-dashed border-white/35 bg-white/10" />
                    )}
                  </div>

                  {/* 2nd Queued Bucket */}
                  <div className="w-full px-0.5 -mt-0.5">
                    {nextOne ? (
                      <Bucket3D
                        key={nextOne.id}
                        bucket={nextOne}
                        isActive={false}
                        isReceiving={false}
                        compact={true}
                      />
                    ) : (
                      <div className="w-full h-[46px]" />
                    )}
                  </div>

                  {/* 3rd Peeking Bucket Row behind curved bottom dock */}
                  <div className="w-full px-1 -mt-1.5 opacity-95 overflow-hidden h-[36px] pointer-events-none">
                    {thirdOne ? (
                      <Bucket3D
                        key={thirdOne.id}
                        bucket={thirdOne}
                        isActive={false}
                        isReceiving={false}
                        compact={true}
                      />
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Curved Violet Dock with 3 Glossy Circular Power-Up Buttons half-popped above its rim */}
        <div className="relative z-20 shrink-0 -mt-[46px] -mx-2 pt-2 pb-1">
          {/* Curved purple dock shelf sitting behind the lower half of the circular buttons */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] rounded-t-[28px] border-t-2 border-[#C7B8FF]/70"
            style={{
              background: 'linear-gradient(180deg, #9874EE 0%, #835CE2 100%)',
              boxShadow: 'inset 0 2px 4px rgba(255,255,255,0.28), 0 -4px 14px rgba(48, 28, 112, 0.28)',
            }}
          />
          <PowerUpBar
            counts={progress.powerUps}
            coins={progress.coins}
            magnetTimeLeft={snapshot.magnetTimeLeft}
            disabled={snapshot.phase !== 'PLAYING'}
            onUsePowerUp={handleUsePowerUp}
          />
        </div>
      </div>

      {/* Modals */}
      {showLevelSelect && (
        <LevelSelectModal
          currentLevel={levelMeta.id}
          completedLevels={progress.completedLevels}
          onSelectLevel={startLevel}
          onClose={() => setShowLevelSelect(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          progress={progress}
          onToggleSound={handleToggleSound}
          onChangeBrush={handleBrushChange}
          onRestartLevel={() => startLevel(levelMeta.id)}
          onResetProgress={handleResetProgress}
          onClose={() => setShowSettings(false)}
        />
      )}

      {snapshot.phase === 'WON' && (
        <WinModal
          levelId={levelMeta.id}
          levelName={levelMeta.name}
          rewardCoins={levelMeta.rewardCoins}
          hasNextLevel={hasNextLevel}
          onNext={() => startLevel(hasNextLevel ? levelMeta.id + 1 : 1)}
          onReplay={() => startLevel(levelMeta.id)}
        />
      )}

      {snapshot.phase === 'LOST' && (
        <LoseModal
          coins={progress.coins}
          onRevive={handleRevive}
          onRetry={() => startLevel(levelMeta.id)}
        />
      )}
    </div>
  );
}
