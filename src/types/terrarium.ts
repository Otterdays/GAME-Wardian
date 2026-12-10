export type SpecimenType = 'fern' | 'moss' | 'stone' | 'driftwood' | 'mushroom' | 'crystal';

export type ToolMode = 'inspect' | SpecimenType;

export type CameraPreset =
  | 'showcase'
  | 'inside'
  | 'canopy'
  | 'macro'
  | 'side'
  | 'grounds'
  | 'plaza'
  | 'tarn'
  | 'overlook'
  | 'tower';

export type TerrariumPresetId = 'starter' | 'zen' | 'midnight' | 'crystal' | 'empty';

export interface CameraTelemetry {
  region: string;
  headingDeg: number; // 0 = N, 90 = E, 180 = S, 270 = W
  distance: number;
  x: number;
  z: number;
}

export type RenderQuality = 'balanced' | 'auto' | 'crisp';

export interface VisualSettings {
  exposure: number;
  renderScale: RenderQuality;
  shadows: boolean;
  snowIntensity: number;
  starBrightness: number;
  fireflies: boolean;
  windSway: number;
  glassSheen: number;
  bloom: boolean;
  bloomStrength: number;
  aurora: boolean;
  wildlife: boolean;
  fogDensity: number;
}

export const DEFAULT_VISUAL_SETTINGS: VisualSettings = {
  exposure: 1.06,
  renderScale: 'auto',
  shadows: true,
  snowIntensity: 0.72,
  starBrightness: 1.0,
  fireflies: true,
  windSway: 1.0,
  glassSheen: 1.0,
  bloom: true,
  bloomStrength: 0.36,
  aurora: true,
  wildlife: true,
  fogDensity: 1.0,
};

export interface SpecimenData {
  id: string;
  type: SpecimenType;
  variant: number; // 0, 1, 2 for distinct botanical/geological silhouettes
  x: number;
  z: number;
  rotationY: number;
  scale: number;
  seed: number;
}

export interface AtmosphereState {
  timeOfDay: number; // 0 to 24 hours
  mist: number; // 0 to 1
  rain: number; // 0 to 1
  soundEnabled: boolean;
  autoCycleTime?: boolean;
}

export interface TerrariumPreset {
  id: string;
  name: string;
  specimens: SpecimenData[];
  atmosphere: Partial<AtmosphereState>;
}

export const SPECIMEN_LABELS: Record<SpecimenType, string> = {
  fern: 'Fern',
  moss: 'Moss',
  stone: 'Stone',
  driftwood: 'Driftwood',
  mushroom: 'Mushroom',
  crystal: 'Crystal',
};

export const VARIANT_NAMES: Record<SpecimenType, [string, string, string]> = {
  fern: ['Sword Fern', 'Maidenhair', 'Hart’s Tongue'],
  moss: ['Cushion Mound', 'Pillow Cluster', 'Spore Tufts'],
  stone: ['River Cobble', 'Layered Slate', 'Mossy Boulder'],
  driftwood: ['Arching Root', 'Twisted Bough', 'Weathered Stump'],
  mushroom: ['Luminous Chanterelle', 'Fairy Ring Caps', 'Amber Shelf Fungi'],
  crystal: ['Quartz Cluster', 'Emerald Geode', 'Moonstone Spire'],
};
