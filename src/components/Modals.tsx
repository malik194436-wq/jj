import React from 'react';
import {
  Check,
  Coins,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
  ArrowRight,
  AlertTriangle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { BrushSize, REVIVE_COST, SavedProgress } from '../game/types';
import { getLevelMetaList } from '../game/levels';

interface LevelSelectModalProps {
  currentLevel: number;
  completedLevels: number[];
  onSelectLevel: (id: number) => void;
  onClose: () => void;
}

export const LevelSelectModal: React.FC<LevelSelectModalProps> = ({
  currentLevel,
  completedLevels,
  onSelectLevel,
  onClose,
}) => {
  const levels = getLevelMetaList();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-indigo-950/55 backdrop-blur-xs p-4">
      <div className="relative w-full max-w-sm rounded-[28px] bg-[#F6F5FF] border-[4px] border-white shadow-[0_14px_0_rgba(68,54,132,0.45),0_24px_48px_rgba(30,20,70,0.45)] p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-2xl font-bold text-[#3E327C]">Select Level</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close level selector"
            className="w-10 h-10 rounded-full bg-[#E3E0FA] hover:bg-[#D5D0F6] text-[#4B3C93] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5 stroke-[2.8]" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto pr-1">
          {levels.map((lvl) => {
            const isCurrent = lvl.id === currentLevel;
            const isDone = completedLevels.includes(lvl.id);
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => onSelectLevel(lvl.id)}
                className={`relative rounded-[18px] p-3 text-left transition-transform duration-150 active:scale-95 cursor-pointer border-2 ${
                  isCurrent
                    ? 'bg-gradient-to-b from-[#7C6CE0] to-[#5F4DC4] text-white border-[#C4B8FF] shadow-[0_4px_0_#3F3094]'
                    : 'bg-white hover:bg-[#ECEAFF] text-[#3B3070] border-[#DBD6F8] shadow-[0_3px_0_#CFC9F2]'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-display text-xs font-bold opacity-80">
                    Level {lvl.id}
                  </span>
                  {isDone && (
                    <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  )}
                </div>
                <div className="font-display font-bold text-sm leading-tight truncate">
                  {lvl.name}
                </div>
                <div className={`text-[11px] mt-0.5 truncate ${isCurrent ? 'text-white/80' : 'text-[#6D639F]'}`}>
                  {lvl.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface SettingsModalProps {
  progress: SavedProgress;
  onToggleSound: () => void;
  onChangeBrush: (size: BrushSize) => void;
  onRestartLevel: () => void;
  onResetProgress: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  progress,
  onToggleSound,
  onChangeBrush,
  onRestartLevel,
  onResetProgress,
  onClose,
}) => {
  const brushes: { id: BrushSize; label: string }[] = [
    { id: 'small', label: 'Fine' },
    { id: 'medium', label: 'Normal' },
    { id: 'large', label: 'Wide' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-indigo-950/55 backdrop-blur-xs p-4">
      <div className="relative w-full max-w-xs rounded-[28px] bg-[#F6F5FF] border-[4px] border-white shadow-[0_14px_0_rgba(68,54,132,0.45),0_24px_48px_rgba(30,20,70,0.45)] p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-2xl font-bold text-[#3E327C]">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-10 h-10 rounded-full bg-[#E3E0FA] hover:bg-[#D5D0F6] text-[#4B3C93] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5 stroke-[2.8]" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Sound Toggle */}
          <div className="flex items-center justify-between bg-white rounded-2xl p-3 border-2 border-[#E3DFF8]">
            <span className="font-display font-bold text-[#3E327C]">Sound Effects</span>
            <button
              type="button"
              onClick={onToggleSound}
              className={`px-4 py-2 rounded-xl font-display font-bold text-sm flex items-center gap-2 transition-colors cursor-pointer ${
                progress.soundEnabled
                  ? 'bg-emerald-500 text-white shadow-[0_3px_0_#15803D]'
                  : 'bg-slate-200 text-slate-600 shadow-[0_3px_0_#CBD5E1]'
              }`}
            >
              {progress.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span>{progress.soundEnabled ? 'On' : 'Off'}</span>
            </button>
          </div>

          {/* Brush Size Selector */}
          <div className="bg-white rounded-2xl p-3 border-2 border-[#E3DFF8]">
            <div className="font-display font-bold text-[#3E327C] mb-2">Sand Brush</div>
            <div className="grid grid-cols-3 gap-1.5 bg-[#ECE9FC] p-1 rounded-xl">
              {brushes.map((b) => {
                const active = progress.brushSize === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onChangeBrush(b.id)}
                    className={`py-2 rounded-lg font-display font-bold text-xs transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#6A57D1] text-white shadow-sm'
                        : 'text-[#5A4D9B] hover:text-[#3E327C]'
                    }`}
                  >
                    {b.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Restart Level */}
          <button
            type="button"
            onClick={onRestartLevel}
            className="w-full py-3 rounded-2xl bg-gradient-to-b from-[#6A57D1] to-[#523FBF] text-white font-display font-bold flex items-center justify-center gap-2 shadow-[0_4px_0_#3A2B92] active:translate-y-0.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 stroke-[2.8]" />
            <span>Restart Level</span>
          </button>

          {/* Reset Progress */}
          <button
            type="button"
            onClick={onResetProgress}
            className="w-full py-2.5 rounded-2xl bg-[#ECE9FC] hover:bg-[#FEE2E2] text-[#6B5FA8] hover:text-[#B91C1C] font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Reset Progress</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface WinModalProps {
  levelId: number;
  levelName: string;
  rewardCoins: number;
  hasNextLevel: boolean;
  onNext: () => void;
  onReplay: () => void;
}

export const WinModal: React.FC<WinModalProps> = ({
  levelId,
  levelName,
  rewardCoins,
  hasNextLevel,
  onNext,
  onReplay,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-indigo-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-xs rounded-[30px] bg-[#F7F5FF] border-[4px] border-white shadow-[0_14px_0_rgba(68,54,132,0.48),0_26px_54px_rgba(24,14,58,0.5)] p-6 text-center">
        <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-b from-[#FFE66D] to-[#F59E0B] border-4 border-white shadow-lg flex items-center justify-center mb-3">
          <Sparkles className="w-8 h-8 text-white" />
        </div>
        <div className="font-display text-xs font-bold text-[#7A6BC4] mb-0.5">
          Level {levelId} Clear
        </div>
        <h2 className="font-display text-3xl font-bold text-[#3D2F7A] mb-3">
          {levelName}
        </h2>
        <div className="inline-flex items-center gap-2 bg-[#FFF3C4] border-2 border-[#FCD34D] rounded-full px-4 py-1.5 mb-5">
          <Coins className="w-5 h-5 text-[#D97706]" />
          <span className="font-display text-lg font-bold text-[#92400E] tabular-nums">
            +{rewardCoins} Coins
          </span>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onNext}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-b from-[#5ADE4C] to-[#34A827] text-white font-display text-lg font-bold shadow-[0_5px_0_#207018] active:translate-y-0.5 flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{hasNextLevel ? 'Next Level' : 'Play Again'}</span>
            <ArrowRight className="w-5 h-5 stroke-[3]" />
          </button>
          <button
            type="button"
            onClick={onReplay}
            className="w-full py-2.5 rounded-2xl bg-[#E9E6FA] hover:bg-[#DDD8F6] text-[#4E3F99] font-display font-bold text-sm cursor-pointer"
          >
            Replay Level
          </button>
        </div>
      </div>
    </div>
  );
};

interface LoseModalProps {
  coins: number;
  onRevive: () => void;
  onRetry: () => void;
}

export const LoseModal: React.FC<LoseModalProps> = ({ coins, onRevive, onRetry }) => {
  const canRevive = coins >= REVIVE_COST;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-indigo-950/65 backdrop-blur-xs p-4">
      <div className="w-full max-w-xs rounded-[30px] bg-[#FFF5F5] border-[4px] border-white shadow-[0_14px_0_rgba(127,29,29,0.42),0_26px_54px_rgba(24,14,58,0.5)] p-6 text-center">
        <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-b from-[#FB7185] to-[#DC2626] border-4 border-white shadow-lg flex items-center justify-center mb-3">
          <AlertTriangle className="w-8 h-8 text-white stroke-[2.5]" />
        </div>
        <h2 className="font-display text-3xl font-bold text-[#7F1D1D] mb-1">
          Tray Overflow
        </h2>
        <p className="text-sm font-semibold text-[#9B4A4A] mb-5">
          The buffer tray filled to 100%. Clear some sand to continue.
        </p>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onRevive}
            disabled={!canRevive}
            className={`w-full py-3.5 rounded-2xl font-display text-base font-bold flex items-center justify-center gap-2 transition-transform ${
              canRevive
                ? 'bg-gradient-to-b from-[#FDE047] to-[#EA580C] text-white shadow-[0_5px_0_#9A3412] active:translate-y-0.5 cursor-pointer text-stroke-sm'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Coins className="w-5 h-5" />
            <span>Clear Tray ({REVIVE_COST})</span>
          </button>
          <button
            type="button"
            onClick={onRetry}
            className="w-full py-3 rounded-2xl bg-gradient-to-b from-[#6A57D1] to-[#523FBF] text-white font-display font-bold shadow-[0_4px_0_#3A2B92] active:translate-y-0.5 flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 stroke-[2.8]" />
            <span>Retry Level</span>
          </button>
        </div>
      </div>
    </div>
  );
};
