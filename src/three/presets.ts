import type { AtmosphereState, SpecimenData, TerrariumPresetId } from '../types/terrarium';

export const DEFAULT_ATMOSPHERE: AtmosphereState = {
  timeOfDay: 17.25, // Warm golden-hour twilight in the enchanted greenhouse
  mist: 0.42,
  rain: 0.24,
  soundEnabled: false,
  autoCycleTime: false,
};

export const STARTER_SPECIMENS: SpecimenData[] = [
  // Grand arching driftwood bridging the high mossy bluff toward the tarn
  {
    id: 'sp-drift-1',
    type: 'driftwood',
    variant: 0,
    x: -0.92,
    z: -0.68,
    rotationY: 0.55,
    scale: 1.55,
    seed: 1042,
  },
  // Secondary gnarled root bough on the northeast ridge
  {
    id: 'sp-drift-2',
    type: 'driftwood',
    variant: 1,
    x: 3.1,
    z: -1.68,
    rotationY: -1.15,
    scale: 1.35,
    seed: 2219,
  },
  // Weathered mossy stump anchoring the southwest glen
  {
    id: 'sp-drift-3',
    type: 'driftwood',
    variant: 2,
    x: -3.35,
    z: 1.62,
    rotationY: 0.9,
    scale: 1.28,
    seed: 2681,
  },
  // Far southeast sunken hollow root
  {
    id: 'sp-drift-4',
    type: 'driftwood',
    variant: 1,
    x: 4.35,
    z: 3.45,
    rotationY: 2.35,
    scale: 1.22,
    seed: 2945,
  },
  // Lush tiered ferns across bluff, hollow, and pond shoreline
  {
    id: 'sp-fern-1',
    type: 'fern',
    variant: 0,
    x: -2.85,
    z: -2.55,
    rotationY: 0.45,
    scale: 1.48,
    seed: 3107,
  },
  {
    id: 'sp-fern-2',
    type: 'fern',
    variant: 1,
    x: 4.05,
    z: 0.28,
    rotationY: 2.15,
    scale: 1.32,
    seed: 4412,
  },
  {
    id: 'sp-fern-3',
    type: 'fern',
    variant: 2,
    x: -3.72,
    z: 0.52,
    rotationY: 1.25,
    scale: 1.25,
    seed: 5189,
  },
  {
    id: 'sp-fern-4',
    type: 'fern',
    variant: 0,
    x: 0.48,
    z: -3.55,
    rotationY: -0.75,
    scale: 1.34,
    seed: 6021,
  },
  {
    id: 'sp-fern-5',
    type: 'fern',
    variant: 1,
    x: -1.62,
    z: 3.58,
    rotationY: 0.15,
    scale: 1.22,
    seed: 6419,
  },
  {
    id: 'sp-fern-6',
    type: 'fern',
    variant: 2,
    x: 1.85,
    z: -2.95,
    rotationY: -1.9,
    scale: 1.18,
    seed: 6891,
  },
  {
    id: 'sp-fern-7',
    type: 'fern',
    variant: 0,
    x: -4.85,
    z: -1.45,
    rotationY: 0.85,
    scale: 1.26,
    seed: 6973,
  },
  {
    id: 'sp-fern-8',
    type: 'fern',
    variant: 1,
    x: 4.95,
    z: -2.15,
    rotationY: -2.4,
    scale: 1.18,
    seed: 7049,
  },
  // Deep velvet moss cushions framing the tarn and bluff steps
  {
    id: 'sp-moss-1',
    type: 'moss',
    variant: 0,
    x: -1.45,
    z: 1.82,
    rotationY: 0.9,
    scale: 1.4,
    seed: 7114,
  },
  {
    id: 'sp-moss-2',
    type: 'moss',
    variant: 2,
    x: -0.35,
    z: 2.82,
    rotationY: 2.5,
    scale: 1.32,
    seed: 7805,
  },
  {
    id: 'sp-moss-3',
    type: 'moss',
    variant: 1,
    x: -3.82,
    z: -0.88,
    rotationY: 1.6,
    scale: 1.28,
    seed: 8301,
  },
  {
    id: 'sp-moss-4',
    type: 'moss',
    variant: 2,
    x: 1.05,
    z: -0.82,
    rotationY: 0.3,
    scale: 1.22,
    seed: 8612,
  },
  {
    id: 'sp-moss-5',
    type: 'moss',
    variant: 0,
    x: 4.15,
    z: 2.28,
    rotationY: -1.2,
    scale: 1.26,
    seed: 8933,
  },
  {
    id: 'sp-moss-6',
    type: 'moss',
    variant: 1,
    x: -2.65,
    z: 4.25,
    rotationY: 1.95,
    scale: 1.24,
    seed: 9017,
  },
  // River boulders & terraced slate outcrops
  {
    id: 'sp-stone-1',
    type: 'stone',
    variant: 2,
    x: 0.88,
    z: 0.32,
    rotationY: 0.5,
    scale: 1.42,
    seed: 9103,
  },
  {
    id: 'sp-stone-2',
    type: 'stone',
    variant: 1,
    x: -0.55,
    z: 3.92,
    rotationY: 2.2,
    scale: 1.26,
    seed: 9450,
  },
  {
    id: 'sp-stone-3',
    type: 'stone',
    variant: 0,
    x: 3.82,
    z: -0.6,
    rotationY: -0.7,
    scale: 1.22,
    seed: 9812,
  },
  {
    id: 'sp-stone-4',
    type: 'stone',
    variant: 1,
    x: -2.2,
    z: -1.12,
    rotationY: 1.1,
    scale: 1.3,
    seed: 9941,
  },
  {
    id: 'sp-stone-5',
    type: 'stone',
    variant: 2,
    x: 1.45,
    z: -4.55,
    rotationY: -1.45,
    scale: 1.2,
    seed: 9987,
  },
  // Quiet glints of wonder: glowing fungi by the stump and bluff, quartz on the eastern shelf
  { id: 'sp-mush-1', type: 'mushroom', variant: 0, x: -2.45, z: 2.55, rotationY: 0.7, scale: 1.2, seed: 10114 },
  { id: 'sp-mush-2', type: 'mushroom', variant: 1, x: -1.55, z: -2.15, rotationY: 2.4, scale: 1.18, seed: 10232 },
  { id: 'sp-crystal-1', type: 'crystal', variant: 0, x: 5.2, z: 0.95, rotationY: -0.9, scale: 1.16, seed: 10347 },
];

export const ZEN_MOSS_GARDEN: SpecimenData[] = [
  { id: 'zen-stone-1', type: 'stone', variant: 1, x: -1.15, z: -0.95, rotationY: 0.4, scale: 1.52, seed: 1201 },
  { id: 'zen-stone-2', type: 'stone', variant: 0, x: 2.3, z: -0.55, rotationY: 1.9, scale: 1.32, seed: 1304 },
  { id: 'zen-stone-3', type: 'stone', variant: 2, x: -2.95, z: 1.45, rotationY: -0.8, scale: 1.26, seed: 1409 },
  { id: 'zen-stone-4', type: 'stone', variant: 1, x: -0.38, z: 3.7, rotationY: 1.3, scale: 1.24, seed: 1522 },
  { id: 'zen-moss-1', type: 'moss', variant: 1, x: -0.45, z: 1.32, rotationY: 0.2, scale: 1.46, seed: 2101 },
  { id: 'zen-moss-2', type: 'moss', variant: 2, x: -2.05, z: -2.38, rotationY: 1.4, scale: 1.36, seed: 2205 },
  { id: 'zen-moss-3', type: 'moss', variant: 0, x: 2.8, z: -1.95, rotationY: 2.6, scale: 1.38, seed: 2309 },
  { id: 'zen-moss-4', type: 'moss', variant: 1, x: -1.32, z: 3.4, rotationY: 0.9, scale: 1.26, seed: 2412 },
  { id: 'zen-moss-5', type: 'moss', variant: 2, x: 3.95, z: 1.62, rotationY: -0.4, scale: 1.24, seed: 2518 },
  { id: 'zen-moss-6', type: 'moss', variant: 0, x: -4.25, z: -0.45, rotationY: 2.1, scale: 1.22, seed: 2619 },
  { id: 'zen-fern-1', type: 'fern', variant: 1, x: -3.38, z: -1.8, rotationY: 0.6, scale: 1.34, seed: 3102 },
  { id: 'zen-fern-2', type: 'fern', variant: 2, x: 1.38, z: -3.2, rotationY: -1.1, scale: 1.2, seed: 3208 },
  { id: 'zen-fern-3', type: 'fern', variant: 0, x: -3.55, z: 2.38, rotationY: 1.8, scale: 1.18, seed: 3315 },
  { id: 'zen-fern-4', type: 'fern', variant: 1, x: 3.65, z: -2.85, rotationY: -0.5, scale: 1.16, seed: 3421 },
];

export const MIDNIGHT_GROTTO: SpecimenData[] = [
  // Arching driftwood framing the dark hollow
  { id: 'mid-drift-1', type: 'driftwood', variant: 0, x: -1.4, z: -1.7, rotationY: 0.35, scale: 1.62, seed: 4101 },
  { id: 'mid-drift-2', type: 'driftwood', variant: 0, x: 3.2, z: -1.4, rotationY: 2.75, scale: 1.4, seed: 4177 },
  { id: 'mid-drift-3', type: 'driftwood', variant: 2, x: -3.7, z: 2.1, rotationY: 1.1, scale: 1.26, seed: 4239 },
  // Moonstone spires standing watch
  { id: 'mid-crystal-1', type: 'crystal', variant: 2, x: -3.0, z: -2.7, rotationY: 0.5, scale: 1.5, seed: 4312 },
  { id: 'mid-crystal-2', type: 'crystal', variant: 2, x: 4.6, z: 1.25, rotationY: -1.3, scale: 1.24, seed: 4388 },
  { id: 'mid-crystal-3', type: 'crystal', variant: 0, x: 1.2, z: -4.3, rotationY: 2.0, scale: 1.14, seed: 4455 },
  // Luminous mushroom colonies tracing the creek and tarn
  { id: 'mid-mush-1', type: 'mushroom', variant: 1, x: -0.5, z: 0.6, rotationY: 0.2, scale: 1.42, seed: 4521 },
  { id: 'mid-mush-2', type: 'mushroom', variant: 0, x: -2.1, z: 1.15, rotationY: 1.7, scale: 1.34, seed: 4607 },
  { id: 'mid-mush-3', type: 'mushroom', variant: 1, x: 0.1, z: 3.8, rotationY: -0.6, scale: 1.2, seed: 4689 },
  { id: 'mid-mush-4', type: 'mushroom', variant: 2, x: 1.7, z: -1.6, rotationY: -0.4, scale: 1.3, seed: 4733 },
  { id: 'mid-mush-5', type: 'mushroom', variant: 0, x: 4.4, z: -0.15, rotationY: 2.2, scale: 1.12, seed: 4811 },
  { id: 'mid-mush-6', type: 'mushroom', variant: 2, x: -4.5, z: -0.6, rotationY: 1.4, scale: 1.18, seed: 4890 },
  // Velvet moss mounds
  { id: 'mid-moss-1', type: 'moss', variant: 0, x: -1.2, z: 2.35, rotationY: 0.8, scale: 1.4, seed: 4952 },
  { id: 'mid-moss-2', type: 'moss', variant: 1, x: 0.7, z: -0.7, rotationY: 2.1, scale: 1.34, seed: 5023 },
  { id: 'mid-moss-3', type: 'moss', variant: 0, x: -3.2, z: -0.2, rotationY: -1.0, scale: 1.3, seed: 5097 },
  { id: 'mid-moss-4', type: 'moss', variant: 2, x: 4.3, z: 3.1, rotationY: 0.4, scale: 1.22, seed: 5144 },
  { id: 'mid-moss-5', type: 'moss', variant: 1, x: -1.8, z: 4.3, rotationY: 1.9, scale: 1.24, seed: 5218 },
  // Maidenhair ferns
  { id: 'mid-fern-1', type: 'fern', variant: 1, x: -4.4, z: -2.1, rotationY: 0.9, scale: 1.4, seed: 5301 },
  { id: 'mid-fern-2', type: 'fern', variant: 1, x: 0.1, z: -3.1, rotationY: -0.3, scale: 1.36, seed: 5376 },
  { id: 'mid-fern-3', type: 'fern', variant: 1, x: 3.1, z: -3.3, rotationY: -1.8, scale: 1.28, seed: 5442 },
  { id: 'mid-fern-4', type: 'fern', variant: 1, x: -2.9, z: 3.6, rotationY: 0.2, scale: 1.2, seed: 5519 },
];

export const CRYSTAL_SANCTUARY: SpecimenData[] = [
  // Emerald geodes at the heart and the high bluff
  { id: 'cry-geode-1', type: 'crystal', variant: 1, x: -0.4, z: 0.4, rotationY: 0.45, scale: 1.65, seed: 6101 },
  { id: 'cry-geode-2', type: 'crystal', variant: 1, x: -3.1, z: -2.3, rotationY: 0.9, scale: 1.4, seed: 6188 },
  { id: 'cry-geode-3', type: 'crystal', variant: 1, x: 0.0, z: 3.9, rotationY: -2.6, scale: 1.16, seed: 6243 },
  // Quartz clusters and a lone spire
  { id: 'cry-quartz-1', type: 'crystal', variant: 0, x: 2.9, z: -1.7, rotationY: 1.2, scale: 1.52, seed: 6317 },
  { id: 'cry-quartz-2', type: 'crystal', variant: 0, x: -3.5, z: 1.3, rotationY: -0.7, scale: 1.3, seed: 6392 },
  { id: 'cry-quartz-3', type: 'crystal', variant: 0, x: 4.6, z: 1.5, rotationY: 2.4, scale: 1.18, seed: 6458 },
  { id: 'cry-spire-1', type: 'crystal', variant: 2, x: 0.4, z: -2.5, rotationY: 0.3, scale: 1.46, seed: 6521 },
  // Layered slate terraces
  { id: 'cry-slate-1', type: 'stone', variant: 1, x: -1.7, z: -0.8, rotationY: 0.6, scale: 1.5, seed: 6604 },
  { id: 'cry-slate-2', type: 'stone', variant: 1, x: 1.4, z: -0.9, rotationY: 2.3, scale: 1.34, seed: 6677 },
  { id: 'cry-slate-3', type: 'stone', variant: 1, x: -1.3, z: 3.1, rotationY: -1.2, scale: 1.28, seed: 6739 },
  { id: 'cry-slate-4', type: 'stone', variant: 1, x: 3.9, z: -3.0, rotationY: 1.5, scale: 1.3, seed: 6812 },
  // Sword and hart's tongue ferns
  { id: 'cry-fern-1', type: 'fern', variant: 0, x: -4.6, z: -0.9, rotationY: 0.8, scale: 1.34, seed: 6901 },
  { id: 'cry-fern-2', type: 'fern', variant: 2, x: -1.5, z: -3.6, rotationY: -0.4, scale: 1.3, seed: 6988 },
  { id: 'cry-fern-3', type: 'fern', variant: 0, x: 1.9, z: -3.7, rotationY: -1.6, scale: 1.26, seed: 7043 },
  { id: 'cry-fern-4', type: 'fern', variant: 2, x: 4.7, z: -0.6, rotationY: 2.1, scale: 1.24, seed: 7129 },
  { id: 'cry-fern-5', type: 'fern', variant: 2, x: -3.2, z: 3.4, rotationY: 1.3, scale: 1.2, seed: 7196 },
  // Cushion moss softening the stonework
  { id: 'cry-moss-1', type: 'moss', variant: 0, x: -1.9, z: 1.7, rotationY: 0.5, scale: 1.38, seed: 7251 },
  { id: 'cry-moss-2', type: 'moss', variant: 0, x: 0.5, z: -0.5, rotationY: 1.8, scale: 1.2, seed: 7338 },
  { id: 'cry-moss-3', type: 'moss', variant: 0, x: -2.8, z: -0.9, rotationY: -0.9, scale: 1.28, seed: 7402 },
  { id: 'cry-moss-4', type: 'moss', variant: 0, x: 1.8, z: -2.4, rotationY: 2.7, scale: 1.24, seed: 7477 },
  { id: 'cry-moss-5', type: 'moss', variant: 0, x: 4.2, z: 3.2, rotationY: 0.1, scale: 1.22, seed: 7540 },
];

export function getPresetSpecimens(id: TerrariumPresetId): SpecimenData[] {
  switch (id) {
    case 'starter':
      return STARTER_SPECIMENS;
    case 'zen':
      return ZEN_MOSS_GARDEN;
    case 'midnight':
      return MIDNIGHT_GROTTO;
    case 'crystal':
      return CRYSTAL_SANCTUARY;
    case 'empty':
      return [];
  }
}
