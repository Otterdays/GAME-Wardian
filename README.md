<div align="center">

<img src="./assets/hero-banner.jpg" alt="Wardian — Victorian Hogwarts glass conservatory and winter woodland sanctuary beneath misty alpine peaks" width="100%" />

# Wardian

**An interactive 3D WebGL botanical conservatory, TARDIS-inspired Wardian terrarium studio, and snow-dusted winter woodland sanctuary encircled by eerie procedural alpine peaks.**

[![Three.js](https://img.shields.io/badge/Three.js-0.187-10B981?style=for-the-badge&labelColor=0F172A&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![React](https://img.shields.io/badge/React-19-38BDF8?style=for-the-badge&labelColor=0F172A&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.x-6366F1?style=for-the-badge&labelColor=0F172A&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.x-F59E0B?style=for-the-badge&labelColor=0F172A&logo=vite&logoColor=white)](https://vite.dev/)
[![Stars](https://img.shields.io/github/stars/Otterdays/GAME-Wardian?style=for-the-badge&labelColor=0F172A&color=F59E0B&logo=github&logoColor=white)](https://github.com/Otterdays/GAME-Wardian/stargazers)
[![Last Commit](https://img.shields.io/github/last-commit/Otterdays/GAME-Wardian?style=for-the-badge&labelColor=0F172A&color=38BDF8)](https://github.com/Otterdays/GAME-Wardian/commits)

<p align="center">
  <a href="#highlights">Highlights</a> &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#quick-start">Quick Start</a> &nbsp;·&nbsp;
  <a href="#controls--camera">Controls &amp; Camera</a> &nbsp;·&nbsp;
  <a href="#project-structure">Structure</a> &nbsp;·&nbsp;
  <a href="#development">Development</a>
</p>

</div>

---

## Highlights

| Pillar | What It Delivers |
| :--- | :--- |
| **TARDIS Wardian Terrarium** | Interactive octagonal brass-and-glass vessel (`radius = 8.12m`) with optical condensation glass, spring pool caustics, and FOV expansion (`42° → 58°`) when zooming inside to plant, move, or inspect botanical specimens. |
| **12-Bay Hogwarts Conservatory** | Vaulted Victorian glasshouse (`radius = 22.8m`) with 72 floating subsurface-wax candles, 12 levitating brass lamps, a grand Yule spruce, heraldic banners, and detailed wizarding/botanical workbench relics. |
| **Expanded Stonework & Walkways** | Winding beveled Yorkstone North Avenue (`z = -24.5 → -120`) with continuous dressed granite kerbs, mossy cobbles, trail milestones, a 3-ring Crossroads Plaza with stone garden benches and frozen armillary fountain, a hexagonal copper-roofed Gazebo, an arched humpback footbridge, ancient stone ruin arches, and a Northern Standing-Stone Overlook. |
| **Multi-Biome Winter Ground & Shadows** | `160 × 76` non-linear terrain (`r = 22.4 → 285m`) blending forest loam, moss, slope-exposed slate scree, gravel walkway shoulders, and sastrugi snowdrifts with ice-crystal glints—lit by an expanded `±76m` (`2048×2048` PCFSoft) directional shadow frustum across buildings, stonework, and woodland trees. |
| **Eerie Procedural Alpine Range** | Two interlocking ridged-multifractal mountain rings (`r = 188 → 535m`, up to `132m` tall) with fractured-strata normal maps, a carved Northern Pass, cold moonlit ridge rim-lighting, and a drifting spectral valley mist collar in only 3 draw calls. |
| **100% Procedural PBR & GPU FX** | Zero external 3D models or texture packs—every normal, roughness, and albedo map is synthesized on HTML5 Canvas (`textures.ts`), paired with zero-CPU-loop GPU particles for snow (`1,150`), stars (`640`), fireflies, mist, and embers. |

---

## Architecture

```mermaid
flowchart LR
  UI["React UI (App + ControlDock)"] --> Engine["TerrariumEngine (Three.js Loop)"]
  Engine --> Tex["Procedural PBR Textures (textures.ts)"]
  Engine --> Atmo["Atmosphere & Lighting (atmosphere.ts)"]
  Engine --> Terrain["Inner Terrarium Basin (terrain.ts)"]
  Engine --> Specs["Interactive Specimens (specimens.ts)"]
  Engine --> Vessel["Conservatory & Outer Ground (vessel.ts)"]
  Vessel --> Yule["Yule Decor & Candles (yuleDecor.ts)"]
  Vessel --> HW["Workbench Relics (hogwartsAssets.ts)"]
  Vessel --> Trees["Instanced Woodland (outerTrees.ts)"]
  Vessel --> Sanctuary["Walkways & Stonework (outerSanctuary.ts)"]
  Sanctuary --> Mountains["Alpine Mountain Range (mountainRange.ts)"]
```

For full spatial coordinates, shader details, and material specifications, see [design.md](./design.md).

---

## Quick Start

```bash
git clone https://github.com/Otterdays/GAME-Wardian.git
cd GAME-Wardian
npm install --legacy-peer-deps
npm run dev
```

Open `http://localhost:3000` in a WebGL2-capable browser.

<details>
<summary><strong>Alternative: Run with Bun</strong></summary>

```bash
bun install
bun run dev
```

</details>

<details>
<summary><strong>Optional Environment Variables (.env.example)</strong></summary>

Copy `.env.example` to `.env.local` only if running inside an environment that injects Gemini / Cloud Run metadata:

| Variable | Required | Description |
| :--- | :---: | :--- |
| `APP_URL` | No | Hosted application URL for self-referential links or callbacks. |
| `GEMINI_API_KEY` | No | Optional Gemini API key if enabling AI-assisted endpoints. |

</details>

---

## Controls & Camera

Distance-adaptive `OrbitControls` span `0.25m` macro leaf inspection out to `175m` panoramic valley and mountain views (`1250m` camera far plane).

| Input / Preset | Action |
| :--- | :--- |
| **Left Drag** | Orbit camera around the current target (or drag a selected specimen inside the terrarium). |
| **Right Drag** / **`WASD`** / **Arrow Keys** | Pan across the workbench, conservatory floor, and exterior sanctuary grounds (`r ≤ 128m`). |
| **Scroll Wheel** / **`+`** / **`-`** | Logarithmic zoom from macro foliage to distant alpine vistas. |
| **Double-Click** | Smoothly focus on a terrarium specimen or soil point. |
| **Camera Presets** | Switch between `Showcase`, `Inside` (TARDIS FOV expansion), `Canopy`, `Macro`, `Side`, and `Grounds`. |
| **Atmosphere & Visual Dock** | Scrub time-of-day (`0–24h` twilight/midnight/day), mist, rain + procedural rain audio, snowfall density, star brightness, wind sway, glass visibility, and exposure. |

---

## Project Structure

```text
GAME-Wardian/
├── assets/
│   └── hero-banner.jpg           # Bespoke README hero illustration
├── public/
│   └── assets/aistudio/          # Reference concept artwork
├── src/
│   ├── components/
│   │   ├── ControlDock.tsx       # Studio HUD for specimens, lighting, camera & FX
│   │   └── MainMenu.tsx          # Title overlay & entry controls
│   ├── three/
│   │   ├── atmosphere.ts         # 840m sky dome, stars, fog, ±76m shadow sun & weather
│   │   ├── hogwartsAssets.ts     # Wizarding workbench curiosities & props
│   │   ├── mountainRange.ts      # Procedural 2-ring eerie alpine massif & valley mist
│   │   ├── outerSanctuary.ts     # Flagstone avenues, stonework, plaza, gazebo, bridge & tarn
│   │   ├── outerTrees.ts         # 480 instanced spruces, Scots pines & silver birches
│   │   ├── presets.ts            # Curated terrarium specimen layouts
│   │   ├── specimens.ts          # Procedural botanical specimens & physical leaf shaders
│   │   ├── terrain.ts            # Inner terrarium soil, slate path & spring pool
│   │   ├── TerrariumEngine.ts    # Core WebGL2 renderer, camera, raycasting & zero-GC loop
│   │   ├── textures.ts           # Procedural Canvas PBR albedo/normal/roughness maps
│   │   ├── vessel.ts             # Wardian vessel, 12-bay conservatory & 285m winter ground
│   │   └── yuleDecor.ts          # 72 floating candles, Yule spruce, garlands & fairy lights
│   ├── types/
│   │   └── terrarium.ts          # Shared TypeScript interfaces & default visual settings
│   ├── App.tsx                   # Top-level application state & engine lifecycle
│   ├── index.css                 # Tailwind CSS entry & custom HUD styling
│   └── main.tsx                  # React root entrypoint
├── design.md                     # Architectural & visual design specification
├── index.html                    # Vite HTML shell
├── package.json                  # Dependencies & npm scripts
├── tsconfig.json                 # TypeScript configuration
└── vite.config.ts                # Vite 8 + React + Tailwind v4 configuration
```

---

## Development

| Script | Command | Purpose |
| :--- | :--- | :--- |
| `dev` | `npm run dev` | Start Vite dev server on port `3000` (`0.0.0.0`). |
| `lint` | `npm run lint` | Run strict TypeScript type-checking (`tsc --noEmit`). |
| `build` | `npm run build` | Bundle production assets into `dist/`. |
| `preview` | `npm run preview` | Preview the production bundle locally. |
| `clean` | `npm run clean` | Remove build outputs (`dist/`). |

---

<p align="center">
  <a href="#wardian">Back to top ↑</a>
</p>
