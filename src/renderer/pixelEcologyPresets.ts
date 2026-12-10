import type {
  PixelEcologyPreset,
  PixelInteractionAction,
  PixelSpeciesConfig,
} from '../state/types';

export interface PixelEcologyPresetData {
  species: PixelSpeciesConfig[];
  matrix: PixelInteractionAction[][];
}

const DEFAULT_COLORS = [
  '#22e58b', // 0: Emerald Green
  '#ff4466', // 1: Crimson Red
  '#ffd426', // 2: Solar Yellow
  '#29b6ff', // 3: Electric Cyan
  '#c855ff', // 4: Neon Violet
  '#ff8c24', // 5: Ember Orange
];

const DEFAULT_NAMES = [
  'Emerald',
  'Crimson',
  'Solar',
  'Cyan',
  'Violet',
  'Ember',
];

function makeSpecies(overrides: Partial<PixelSpeciesConfig>[] = []): PixelSpeciesConfig[] {
  return Array.from({ length: 6 }, (_, i) => ({
    id: i,
    name: DEFAULT_NAMES[i],
    color: DEFAULT_COLORS[i],
    mobility: 0.65,
    lifespan: 0.25,
    emitRate: 0.5,
    enabled: true,
    ...(overrides[i] || {}),
  }));
}

function emptyMatrix(): PixelInteractionAction[][] {
  return Array.from({ length: 6 }, () =>
    Array.from({ length: 6 }, (): PixelInteractionAction => 'none')
  );
}

export const PIXEL_ECOLOGY_PRESETS: Record<PixelEcologyPreset, PixelEcologyPresetData> = {
  predator_prey: {
    species: makeSpecies([
      { mobility: 0.75, lifespan: 0.18, emitRate: 0.7 },
      { mobility: 0.65, lifespan: 0.28, emitRate: 0.55 },
      { mobility: 0.45, lifespan: 0.35, emitRate: 0.35 },
      { mobility: 0.85, lifespan: 0.22, emitRate: 0.5 },
      { mobility: 0.55, lifespan: 0.30, emitRate: 0.4 },
      { mobility: 0.70, lifespan: 0.25, emitRate: 0.45 },
    ]),
    matrix: (() => {
      const m = emptyMatrix();
      // Classic rock-paper-scissor-like trophic chain + user example:
      // Green (0) multiplies on Red (1), obliterated by Yellow (2)
      m[0][1] = 'multiply';
      m[0][2] = 'obliterate';
      m[1][3] = 'multiply';
      m[1][0] = 'obliterate';
      m[2][4] = 'convert';
      m[2][5] = 'obliterate';
      m[3][5] = 'multiply';
      m[3][1] = 'repel';
      m[4][0] = 'convert';
      m[4][2] = 'multiply';
      m[5][2] = 'multiply';
      m[5][4] = 'spawn_next';
      return m;
    })(),
  },

  crystal_acid: {
    species: makeSpecies([
      { name: 'Quartz', color: '#5cf2ff', mobility: 0.08, lifespan: 0.04, emitRate: 0.65 },
      { name: 'Acid', color: '#b4ff29', mobility: 0.92, lifespan: 0.35, emitRate: 0.6 },
      { name: 'Ruby', color: '#ff3377', mobility: 0.12, lifespan: 0.05, emitRate: 0.55 },
      { name: 'Catalyst', color: '#ffaa22', mobility: 0.85, lifespan: 0.42, emitRate: 0.4 },
      { name: 'Obsidian', color: '#8f66ff', mobility: 0.05, lifespan: 0.02, emitRate: 0.45 },
      { name: 'Spark', color: '#ffffff', mobility: 0.96, lifespan: 0.55, emitRate: 0.35 },
    ]),
    matrix: (() => {
      const m = emptyMatrix();
      m[0][3] = 'multiply';
      m[0][1] = 'obliterate';
      m[1][0] = 'convert';
      m[1][2] = 'obliterate';
      m[2][5] = 'multiply';
      m[2][4] = 'repel';
      m[3][4] = 'spawn_next';
      m[4][1] = 'multiply';
      m[5][0] = 'mutate';
      m[5][2] = 'multiply';
      return m;
    })(),
  },

  symbiotic_bloom: {
    species: makeSpecies([
      { mobility: 0.5, lifespan: 0.22, emitRate: 0.55 },
      { mobility: 0.5, lifespan: 0.22, emitRate: 0.55 },
      { mobility: 0.6, lifespan: 0.24, emitRate: 0.5 },
      { mobility: 0.6, lifespan: 0.24, emitRate: 0.5 },
      { mobility: 0.7, lifespan: 0.28, emitRate: 0.45 },
      { mobility: 0.7, lifespan: 0.28, emitRate: 0.45 },
    ]),
    matrix: (() => {
      const m = emptyMatrix();
      for (let i = 0; i < 6; i++) {
        m[i][(i + 1) % 6] = 'multiply';
        m[i][(i + 2) % 6] = 'spawn_next';
        m[i][(i + 4) % 6] = 'repel';
        m[i][(i + 5) % 6] = 'mutate';
      }
      return m;
    })(),
  },

  rps_waves: {
    species: makeSpecies([
      { mobility: 0.6, lifespan: 0.12, emitRate: 0.5 },
      { mobility: 0.6, lifespan: 0.12, emitRate: 0.5 },
      { mobility: 0.6, lifespan: 0.12, emitRate: 0.5 },
      { mobility: 0.6, lifespan: 0.12, emitRate: 0.5 },
      { mobility: 0.6, lifespan: 0.12, emitRate: 0.5 },
      { mobility: 0.6, lifespan: 0.12, emitRate: 0.5 },
    ]),
    matrix: (() => {
      const m = emptyMatrix();
      for (let i = 0; i < 6; i++) {
        m[i][(i + 1) % 6] = 'convert';
        m[i][(i + 5) % 6] = 'obliterate';
        m[i][(i + 3) % 6] = 'multiply';
      }
      return m;
    })(),
  },

  coral_reef: {
    species: makeSpecies([
      { color: '#ff6b8b', mobility: 0.15, lifespan: 0.08, emitRate: 0.45 },
      { color: '#ffb84d', mobility: 0.25, lifespan: 0.10, emitRate: 0.45 },
      { color: '#38e8c6', mobility: 0.85, lifespan: 0.30, emitRate: 0.6 },
      { color: '#4da6ff', mobility: 0.90, lifespan: 0.32, emitRate: 0.6 },
      { color: '#b366ff', mobility: 0.20, lifespan: 0.09, emitRate: 0.4 },
      { color: '#fff275', mobility: 0.78, lifespan: 0.38, emitRate: 0.5 },
    ]),
    matrix: (() => {
      const m = emptyMatrix();
      m[0][2] = 'multiply';
      m[1][3] = 'multiply';
      m[4][5] = 'multiply';
      m[2][4] = 'spawn_next';
      m[3][0] = 'repel';
      m[5][1] = 'mutate';
      m[2][3] = 'obliterate';
      m[3][2] = 'convert';
      return m;
    })(),
  },

  viral_contagion: {
    species: makeSpecies([
      { mobility: 0.82, lifespan: 0.2, emitRate: 0.6 },
      { mobility: 0.88, lifespan: 0.35, emitRate: 0.35 },
      { mobility: 0.45, lifespan: 0.15, emitRate: 0.65 },
      { mobility: 0.75, lifespan: 0.25, emitRate: 0.5 },
      { mobility: 0.92, lifespan: 0.40, emitRate: 0.3 },
      { mobility: 0.55, lifespan: 0.18, emitRate: 0.55 },
    ]),
    matrix: (() => {
      const m = emptyMatrix();
      m[1][0] = 'convert';
      m[1][2] = 'convert';
      m[3][1] = 'obliterate';
      m[3][4] = 'multiply';
      m[4][5] = 'mutate';
      m[0][3] = 'spawn_next';
      m[2][5] = 'multiply';
      m[5][1] = 'repel';
      return m;
    })(),
  },
};

export function getPixelEcologyPreset(preset: PixelEcologyPreset): PixelEcologyPresetData {
  const src = PIXEL_ECOLOGY_PRESETS[preset] || PIXEL_ECOLOGY_PRESETS.predator_prey;
  return {
    species: src.species.map(s => ({ ...s })),
    matrix: src.matrix.map(row => [...row]),
  };
}

export function randomizePixelEcologyMatrix(): PixelInteractionAction[][] {
  const actions: PixelInteractionAction[] = [
    'none',
    'none',
    'multiply',
    'obliterate',
    'convert',
    'mutate',
    'repel',
    'spawn_next',
  ];
  return Array.from({ length: 6 }, (_, r) =>
    Array.from({ length: 6 }, (_, c) => {
      if (r === c) return 'none';
      return actions[Math.floor(Math.random() * actions.length)];
    })
  );
}
