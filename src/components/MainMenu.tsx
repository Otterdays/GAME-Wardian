import React from 'react';
import { ArrowRight, CloudRain, Gem, Moon, Sparkles, Sun, Trees, Volume2, VolumeX } from 'lucide-react';
import type { AtmosphereState, TerrariumPresetId } from '../types/terrarium';

interface MainMenuProps {
  hasSavedTerrarium: boolean;
  specimenCount: number;
  onContinue: () => void;
  onStartBiome: (biome: TerrariumPresetId) => void;
  atmosphere: AtmosphereState;
  onPreviewMood: (patch: Partial<AtmosphereState>) => void;
}

const WardianCrest: React.FC = () => (
  <svg
    viewBox="0 0 36 36"
    fill="none"
    aria-hidden="true"
    className="h-9 w-9 shrink-0 text-[#c9a867]"
  >
    <polygon
      points="18,2 30,9 32,25 18,34 4,25 6,9"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M18 2V34M6 9L18 14L30 9M4 25L18 29L32 25"
      stroke="currentColor"
      strokeOpacity="0.45"
      strokeWidth="1"
    />
    <path
      d="M18 27V15M18 22C14.5 21.5 13 18.5 13 16C15.5 16.5 17 18.5 18 21M18 19.5C21.2 19 23 16 23 13.5C20.4 14 19 16.2 18 18.5"
      stroke="#7ac595"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const BIOMES: {
  id: TerrariumPresetId;
  name: string;
  detail: string;
  icon: React.ComponentType<{ className?: string }>;
  tint: string;
}[] = [
  {
    id: 'starter',
    name: 'Woodland Ferns',
    detail: 'Driftwood arch, sword ferns & dew pool',
    icon: Trees,
    tint: 'text-[#72bc8b]',
  },
  {
    id: 'zen',
    name: 'Moss & Slate Garden',
    detail: 'Slate terraces & tufted moss mounds',
    icon: Sparkles,
    tint: 'text-[#d4b06b]',
  },
  {
    id: 'midnight',
    name: 'Midnight Grotto',
    detail: 'Luminous mushrooms, moonstone spires & driftwood',
    icon: Moon,
    tint: 'text-sky-300',
  },
  {
    id: 'crystal',
    name: 'Crystal Sanctuary',
    detail: 'Emerald geodes, quartz clusters & layered slate',
    icon: Gem,
    tint: 'text-violet-300',
  },
];

export const MainMenu: React.FC<MainMenuProps> = ({
  hasSavedTerrarium,
  specimenCount,
  onContinue,
  onStartBiome,
  atmosphere,
  onPreviewMood,
}) => {
  const isGolden = atmosphere.timeOfDay > 15 && atmosphere.timeOfDay < 19 && atmosphere.rain < 0.35;
  const isMorningMist = atmosphere.timeOfDay >= 6 && atmosphere.timeOfDay <= 13 && atmosphere.mist > 0.45;
  const isEerieMidnight =
    (atmosphere.timeOfDay >= 22 || atmosphere.timeOfDay <= 2) && atmosphere.mist >= 0.4 && atmosphere.rain >= 0.25;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-start bg-gradient-to-r from-[#080b09]/85 via-[#080b09]/40 to-transparent p-6 sm:p-10 lg:p-14">
      <div className="pointer-events-auto flex max-h-[calc(100vh-2.5rem)] w-full max-w-[440px] flex-col gap-4 overflow-y-auto studio-scroll rounded-2xl border border-[#b59457]/25 bg-[#0e1310]/94 p-6 shadow-2xl">
        {/* Editorial Title & Folio Crest */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-3">
            <WardianCrest />
            <div className="flex flex-col">
              <span className="font-display text-[13px] italic tracking-wide text-[#c9a867]">
                Botanical Glasshouse &amp; Specimen Atelier
              </span>
              <h1 className="font-display text-4xl font-semibold leading-none tracking-tight text-[#f4f2ea]">
                Wardian
              </h1>
            </div>
          </div>
          <p className="pt-1 text-sm leading-relaxed text-[#b2bdb1]">
            Compose a quiet glasshouse sanctuary of arching ferns, moss bluffs, river slate, driftwood, mushrooms, and crystal—with live sunlight, rising mist, and gentle showers.
          </p>
        </div>

        {/* Primary Action */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onContinue}
            className="group inline-flex w-full items-center justify-between rounded-xl border border-[#c5a25d]/40 bg-[#254935] px-4 py-3.5 text-sm font-semibold text-[#f5f3ec] transition-colors hover:border-[#d9b872]/65 hover:bg-[#2d5840] focus-visible:outline-2 focus-visible:outline-[#c5a25d]"
          >
            <span>{hasSavedTerrarium ? 'Continue Terrarium' : 'Enter Studio'}</span>
            <span className="inline-flex items-center gap-2 text-xs font-normal text-[#dce8dd]">
              <span className="font-mono-tabular">{specimenCount} specimens</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          </button>
        </div>

        {/* Starting Biomes */}
        <div className="flex flex-col gap-2 border-t border-[#b59457]/15 pt-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#a3a996]">
            <span>Start Fresh Biome</span>
            <span className="text-[11px] text-[#7c877c]">Preserves undo history</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {BIOMES.map(({ id, name, detail, icon: Icon, tint }) => (
              <button
                key={id}
                type="button"
                onClick={() => onStartBiome(id)}
                className="flex flex-col gap-1 rounded-xl border border-white/8 bg-[#151b17] px-3 py-2 text-left transition-colors hover:border-[#b59457]/40 hover:bg-[#1b231e] focus-visible:outline-2 focus-visible:outline-[#c5a25d]"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#efeede]">{name}</span>
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${tint}`} />
                </span>
                <span className="text-[11px] leading-snug text-[#8d9a8d]">{detail}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => onStartBiome('empty')}
              className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#151b17] px-3 py-2 text-left transition-colors hover:border-[#b59457]/40 hover:bg-[#1b231e] focus-visible:outline-2 focus-visible:outline-[#c5a25d] sm:col-span-2"
            >
              <span>
                <span className="block text-xs font-semibold text-[#efeede]">Blank Substrate</span>
                <span className="block text-[11px] text-[#8d9a8d]">Layered river pebbles, charcoal &amp; bare humus</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#889487]" />
            </button>
          </div>
        </div>

        {/* Live Showcase Mood Switcher */}
        <div className="flex flex-col gap-2.5 border-t border-[#b59457]/15 pt-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#a3a996]">
            <span>Preview Showcase Mood</span>
            <button
              type="button"
              onClick={() => onPreviewMood({ soundEnabled: !atmosphere.soundEnabled })}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] transition-colors whitespace-nowrap ${
                atmosphere.soundEnabled
                  ? 'bg-[#21382b] text-[#cce6d4]'
                  : 'text-[#899689] hover:text-[#efeede]'
              }`}
            >
              {atmosphere.soundEnabled ? (
                <Volume2 className="h-3 w-3" />
              ) : (
                <VolumeX className="h-3 w-3" />
              )}
              <span>{atmosphere.soundEnabled ? 'Rain Audio On' : 'Rain Audio'}</span>
            </button>
          </div>
          <div className="grid grid-cols-[1fr_1fr_1.45fr] gap-1.5">
            <button
              type="button"
              onClick={() => onPreviewMood({ timeOfDay: 17.1, mist: 0.3, rain: 0.15 })}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#c5a25d] ${
                isGolden
                  ? 'border-[#c5a25d]/55 bg-[#282217] text-[#f3e3be]'
                  : 'border-white/8 bg-[#151b17] text-[#a5b2a5] hover:text-white'
              }`}
            >
              <Sun className="h-3.5 w-3.5 text-[#dfba70]" />
              <span>Golden</span>
            </button>
            <button
              type="button"
              onClick={() => onPreviewMood({ timeOfDay: 8.5, mist: 0.72, rain: 0.1 })}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#c5a25d] ${
                isMorningMist
                  ? 'border-[#6db78b]/50 bg-[#1a2920] text-[#d6efe0]'
                  : 'border-white/8 bg-[#151b17] text-[#a5b2a5] hover:text-white'
              }`}
            >
              <CloudRain className="h-3.5 w-3.5 text-[#7cc497]" />
              <span>Misty</span>
            </button>
            <button
              type="button"
              onClick={() => onPreviewMood({ timeOfDay: 23.0, mist: 0.48, rain: 0.35 })}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#c5a25d] ${
                isEerieMidnight
                  ? 'border-sky-400/45 bg-[#18212d] text-sky-100'
                  : 'border-white/8 bg-[#151b17] text-[#a5b2a5] hover:text-white'
              }`}
            >
              <Moon className="h-3.5 w-3.5 text-sky-300" />
              <span>Eerie Midnight</span>
            </button>
          </div>
        </div>

        {/* Quiet Studio Legend */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-white/6 pt-3 text-[11px] text-[#7c887d]">
          <span>Drag to orbit</span>
          <span aria-hidden="true">·</span>
          <span>Scroll to zoom</span>
          <span aria-hidden="true">·</span>
          <span>V to step inside</span>
          <span aria-hidden="true">·</span>
          <span>Double-click plant to focus</span>
        </div>
      </div>
    </div>
  );
};
