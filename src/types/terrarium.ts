export type SpecimenType = 'fern' | 'moss' | 'stone' | 'driftwood';

export type ToolMode = 'inspect' | SpecimenType;

export type CameraPreset = 'showcase' | 'canopy' | 'macro' | 'side';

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
};

export const VARIANT_NAMES: Record<SpecimenType, [string, string, string]> = {
  fern: ['Sword Fern', 'Maidenhair', 'Hart’s Tongue'],
  moss: ['Cushion Mound', 'Pillow Cluster', 'Spore Tufts'],
  stone: ['River Cobble', 'Layered Slate', 'Mossy Boulder'],
  driftwood: ['Arching Root', 'Twisted Bough', 'Weathered Stump'],
};
