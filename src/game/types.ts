export type GamePhase = 'INTRO' | 'PLAYING' | 'PAUSED' | 'WON' | 'LOST';

export type PowerUpType = 'magnet' | 'shuffle' | 'rocket';

export type BrushSize = 'small' | 'medium' | 'large';

export interface SandColorDef {
  id: number;
  name: string;
  rgb: [number, number, number];
  /** Primary bucket body color */
  hex: string;
  /** Lighter lip/top gradient */
  lightHex: string;
  /** Darker underside/side shadow */
  darkHex: string;
  /** Deep inner opening color */
  innerHex: string;
  /** Text color (white for rich tones, dark only if needed) */
  textHex: string;
}

export const SAND_COLORS: Record<number, SandColorDef> = {
  1: {
    id: 1,
    name: 'Orange',
    rgb: [253, 107, 0],
    hex: '#FD6B00',
    lightHex: '#FF9A33',
    darkHex: '#BF4A00',
    innerHex: '#802D00',
    textHex: '#FFFFFF',
  },
  2: {
    id: 2,
    name: 'Green',
    rgb: [2, 209, 3],
    hex: '#02D103',
    lightHex: '#4BF23D',
    darkHex: '#028F03',
    innerHex: '#015C01',
    textHex: '#FFFFFF',
  },
  3: {
    id: 3,
    name: 'Cream',
    rgb: [247, 236, 198],
    hex: '#F4E5B3',
    lightHex: '#FFF8DD',
    darkHex: '#CBB678',
    innerHex: '#9A864C',
    textHex: '#FFFFFF',
  },
  4: {
    id: 4,
    name: 'Purple',
    rgb: [178, 15, 252],
    hex: '#B20FFC',
    lightHex: '#D06BFF',
    darkHex: '#7A07B5',
    innerHex: '#4C0375',
    textHex: '#FFFFFF',
  },
  5: {
    id: 5,
    name: 'Yellow',
    rgb: [253, 177, 2],
    hex: '#FDB102',
    lightHex: '#FFDA47',
    darkHex: '#C27E00',
    innerHex: '#875400',
    textHex: '#FFFFFF',
  },
  6: {
    id: 6,
    name: 'Sky',
    rgb: [64, 162, 240],
    hex: '#389CF0',
    lightHex: '#6BC2FF',
    darkHex: '#1969B2',
    innerHex: '#0F4980',
    textHex: '#FFFFFF',
  },
  7: {
    id: 7,
    name: 'Coral',
    rgb: [239, 91, 128],
    hex: '#EF5B80',
    lightHex: '#FF86A6',
    darkHex: '#B62D52',
    innerHex: '#841937',
    textHex: '#FFFFFF',
  },
  8: {
    id: 8,
    name: 'Teal',
    rgb: [36, 184, 168],
    hex: '#22B5A5',
    lightHex: '#52DEC9',
    darkHex: '#0E7C70',
    innerHex: '#08564D',
    textHex: '#FFFFFF',
  },
};

export interface BucketItem {
  id: string;
  colorId: number;
  capacity: number;
  remaining: number;
  justPromoted?: number;
}

export interface LevelDefinition {
  id: number;
  name: string;
  subtitle: string;
  gridW: number;
  gridH: number;
  trayCapacity: number;
  colors: Uint8Array;
  shades: Int8Array;
  /** 4 columns, index 0 is active top bucket */
  initialColumns: BucketItem[][];
  totalGrains: number;
  rewardCoins: number;
}

export interface SavedProgress {
  coins: number;
  currentLevel: number;
  unlockedLevel: number;
  completedLevels: number[];
  powerUps: Record<PowerUpType, number>;
  soundEnabled: boolean;
  brushSize: BrushSize;
}

export const POWER_UP_COSTS: Record<PowerUpType, number> = {
  magnet: 80,
  shuffle: 60,
  rocket: 100,
};

export const REVIVE_COST = 75;

export const DEFAULT_PROGRESS: SavedProgress = {
  coins: 200,
  currentLevel: 1,
  unlockedLevel: 8,
  completedLevels: [],
  powerUps: {
    magnet: 2,
    shuffle: 2,
    rocket: 2,
  },
  soundEnabled: true,
  brushSize: 'medium',
};
