import * as THREE from 'three';

export interface ProceduralTextureSet {
  soilAlbedo: THREE.CanvasTexture;
  soilBump: THREE.CanvasTexture;
  soilNormal: THREE.CanvasTexture;
  soilRoughness: THREE.CanvasTexture;
  fernAlbedo: THREE.CanvasTexture;
  fernBump: THREE.CanvasTexture;
  fernNormal: THREE.CanvasTexture;
  mossAlbedo: THREE.CanvasTexture;
  mossBump: THREE.CanvasTexture;
  mossNormal: THREE.CanvasTexture;
  stoneAlbedo: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  stoneNormal: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
  tableAlbedo: THREE.CanvasTexture;
  tableRoughness: THREE.CanvasTexture;
  tableBump: THREE.CanvasTexture;
  tableNormal: THREE.CanvasTexture;
  glassCondensationNormal: THREE.CanvasTexture;
  glassCondensationRoughness: THREE.CanvasTexture;
  conservatoryStoneAlbedo: THREE.CanvasTexture;
  conservatoryStoneBump: THREE.CanvasTexture;
  conservatoryStoneNormal: THREE.CanvasTexture;
  conservatoryFloorAlbedo: THREE.CanvasTexture;
  conservatoryFloorBump: THREE.CanvasTexture;
  conservatoryFloorNormal: THREE.CanvasTexture;
  conservatoryFloorRoughness: THREE.CanvasTexture;
  outerPavingAlbedo: THREE.CanvasTexture;
  outerPavingNormal: THREE.CanvasTexture;
  outerPavingRoughness: THREE.CanvasTexture;
  mountainRockNormal: THREE.CanvasTexture;
  metalRoughness: THREE.CanvasTexture;
  metalNormal: THREE.CanvasTexture;
  blotterAlbedo: THREE.CanvasTexture;
  blotterNormal: THREE.CanvasTexture;
  journalOpenAlbedo: THREE.CanvasTexture;
  leadedGlassAlbedo: THREE.CanvasTexture;
  parchmentAlbedo: THREE.CanvasTexture;
  marauderMapAlbedo: THREE.CanvasTexture;
  chocolateFrogAlbedo: THREE.CanvasTexture;
  bertieBeansAlbedo: THREE.CanvasTexture;
  candleGlowSprite: THREE.CanvasTexture;
  mistSprite: THREE.CanvasTexture;
  snowSprite: THREE.CanvasTexture;
  starSprite: THREE.CanvasTexture;
  birchBarkAlbedo: THREE.CanvasTexture;
  birchBarkBump: THREE.CanvasTexture;
  birchBarkNormal: THREE.CanvasTexture;
  pineBarkAlbedo: THREE.CanvasTexture;
  pineBarkBump: THREE.CanvasTexture;
  pineBarkNormal: THREE.CanvasTexture;
  spruceNeedlesBump: THREE.CanvasTexture;
  spruceNeedlesNormal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function createPrng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D canvas context');
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = repeatX,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function heightCanvasToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.4): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;
  const [outCanvas, outCtx] = makeCanvas(w, h);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const anisotropy = Math.min(maxAnisotropy || 1, 8);
  const rand = createPrng(40921);

  // 1. Rich Dark Forest Humus Albedo, High-Relief Bump & Normal Map (seamlessly tiled)
  const [soilCanvas, soilCtx] = makeCanvas(512, 512);
  const [soilBumpCanvas, soilBumpCtx] = makeCanvas(512, 512);
  soilCtx.fillStyle = '#3b2c1e';
  soilCtx.fillRect(0, 0, 512, 512);
  soilBumpCtx.fillStyle = '#686868';
  soilBumpCtx.fillRect(0, 0, 512, 512);

  const drawWrappedCircle = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
  ) => {
    for (let ox = -512; ox <= 512; ox += 512) {
      if (ox === -512 && x + r < 512) continue;
      if (ox === 512 && x - r > 0) continue;
      for (let oy = -512; oy <= 512; oy += 512) {
        if (oy === -512 && y + r < 512) continue;
        if (oy === 512 && y - r > 0) continue;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  // Broad organic loam patches for natural macro variation
  for (let i = 0; i < 240; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 14 + rand() * 28;
    const v = rand();
    if (v < 0.45) {
      soilCtx.fillStyle = 'rgba(38, 28, 19, 0.34)';
      soilBumpCtx.fillStyle = 'rgba(72, 72, 72, 0.35)';
    } else if (v < 0.85) {
      soilCtx.fillStyle = 'rgba(84, 63, 43, 0.32)';
      soilBumpCtx.fillStyle = 'rgba(138, 138, 138, 0.35)';
    } else {
      soilCtx.fillStyle = 'rgba(56, 68, 38, 0.25)';
      soilBumpCtx.fillStyle = 'rgba(150, 150, 150, 0.3)';
    }
    drawWrappedCircle(soilCtx, x, y, r);
    drawWrappedCircle(soilBumpCtx, x, y, r);
  }

  // Fine soil granules, peat crumbs, and mineral specks
  for (let i = 0; i < 11000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 0.9 + rand() * 3.8;
    const v = rand();
    if (v < 0.42) {
      soilCtx.fillStyle = `rgba(${34 + Math.floor(rand() * 18)}, ${24 + Math.floor(rand() * 14)}, ${16 + Math.floor(rand() * 10)}, 0.82)`;
      soilBumpCtx.fillStyle = `rgba(${35 + Math.floor(rand() * 45)}, ${35 + Math.floor(rand() * 45)}, ${35 + Math.floor(rand() * 45)}, 0.78)`;
    } else if (v < 0.86) {
      soilCtx.fillStyle = `rgba(${78 + Math.floor(rand() * 34)}, ${58 + Math.floor(rand() * 24)}, ${37 + Math.floor(rand() * 16)}, 0.78)`;
      soilBumpCtx.fillStyle = `rgba(${150 + Math.floor(rand() * 80)}, ${150 + Math.floor(rand() * 80)}, ${150 + Math.floor(rand() * 80)}, 0.72)`;
    } else if (v < 0.95) {
      soilCtx.fillStyle = `rgba(${64 + Math.floor(rand() * 22)}, ${74 + Math.floor(rand() * 22)}, ${42 + Math.floor(rand() * 14)}, 0.65)`;
      soilBumpCtx.fillStyle = '#cfcfcf';
    } else {
      // Fine mineral sand & dried sphagnum fleck
      soilCtx.fillStyle = `rgba(${132 + Math.floor(rand() * 34)}, ${114 + Math.floor(rand() * 28)}, ${84 + Math.floor(rand() * 24)}, 0.62)`;
      soilBumpCtx.fillStyle = '#f2f2f2';
    }
    drawWrappedCircle(soilCtx, x, y, r);
    drawWrappedCircle(soilBumpCtx, x, y, r);
  }
  const soilNormalCanvas = heightCanvasToNormalCanvas(soilBumpCanvas, 3.1);
  // Damp soil crevices are subtly satin-moist (150..185) while dry quartz & peat flecks remain matte (225..248)
  const [soilRoughCanvas, soilRoughCtx] = makeCanvas(512, 512);
  const soilBumpImg = soilBumpCtx.getImageData(0, 0, 512, 512).data;
  const soilRoughImg = soilRoughCtx.createImageData(512, 512);
  for (let i = 0; i < soilBumpImg.length; i += 4) {
    const h = soilBumpImg[i] / 255;
    const rVal = Math.round(156 + h * 94);
    soilRoughImg.data[i] = rVal;
    soilRoughImg.data[i + 1] = rVal;
    soilRoughImg.data[i + 2] = rVal;
    soilRoughImg.data[i + 3] = 255;
  }
  soilRoughCtx.putImageData(soilRoughImg, 0, 0);

  // 2. Fern Frond Albedo & Crisp Vein Bump (rich midtone chlorophyll)
  const [fernCanvas, fernCtx] = makeCanvas(256, 256);
  const [fernBumpCanvas, fernBumpCtx] = makeCanvas(256, 256);
  const fernGrad = fernCtx.createLinearGradient(0, 0, 256, 0);
  fernGrad.addColorStop(0, '#5d8a55');
  fernGrad.addColorStop(0.5, '#8ab77a');
  fernGrad.addColorStop(1, '#aad192');
  fernCtx.fillStyle = fernGrad;
  fernCtx.fillRect(0, 0, 256, 256);

  fernBumpCtx.fillStyle = '#787878';
  fernBumpCtx.fillRect(0, 0, 256, 256);

  fernCtx.strokeStyle = 'rgba(215, 240, 185, 0.32)';
  fernCtx.lineWidth = 2;
  fernBumpCtx.strokeStyle = '#dfdfdf';
  fernBumpCtx.lineWidth = 2.6;
  for (let y = 8; y < 256; y += 11) {
    fernCtx.beginPath();
    fernCtx.moveTo(0, y);
    fernCtx.quadraticCurveTo(128, y + 8, 256, y + 18);
    fernCtx.stroke();

    fernBumpCtx.beginPath();
    fernBumpCtx.moveTo(0, y);
    fernBumpCtx.quadraticCurveTo(128, y + 8, 256, y + 18);
    fernBumpCtx.stroke();
  }

  // 3. Moss Velvety Cushion Albedo & Bump (deep lush moss tones)
  const [mossCanvas, mossCtx] = makeCanvas(256, 256);
  const [mossBumpCanvas, mossBumpCtx] = makeCanvas(256, 256);
  mossCtx.fillStyle = '#5c824c';
  mossCtx.fillRect(0, 0, 256, 256);
  mossBumpCtx.fillStyle = '#505050';
  mossBumpCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 5400; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 0.7 + rand() * 2.2;
    const tone = rand();
    if (tone < 0.38) {
      mossCtx.fillStyle = 'rgba(58, 92, 46, 0.8)';
    } else if (tone < 0.82) {
      mossCtx.fillStyle = 'rgba(98, 142, 68, 0.76)';
    } else {
      mossCtx.fillStyle = 'rgba(148, 182, 92, 0.65)';
    }
    mossCtx.beginPath();
    mossCtx.arc(x, y, r, 0, Math.PI * 2);
    mossCtx.fill();

    const bVal = 70 + Math.floor(rand() * 180);
    mossBumpCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    mossBumpCtx.beginPath();
    mossBumpCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    mossBumpCtx.fill();
  }

  // 4. Stone Mineral Grain & Quartz Veins
  const [stoneCanvas, stoneCtx] = makeCanvas(256, 256);
  const [stoneBumpCanvas, stoneBumpCtx] = makeCanvas(256, 256);
  stoneCtx.fillStyle = '#8b908d';
  stoneCtx.fillRect(0, 0, 256, 256);
  stoneBumpCtx.fillStyle = '#7a7a7a';
  stoneBumpCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3000; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 1 + rand() * 6;
    const h = 1 + rand() * 3;
    const g = 95 + Math.floor(rand() * 95);
    stoneCtx.fillStyle = `rgba(${g}, ${g + 3}, ${g}, 0.42)`;
    stoneCtx.fillRect(x, y, w, h);

    const b = 65 + Math.floor(rand() * 135);
    stoneBumpCtx.fillStyle = `rgba(${b}, ${b}, ${b}, 0.46)`;
    stoneBumpCtx.fillRect(x, y, w, h);
  }
  stoneCtx.strokeStyle = 'rgba(220, 226, 218, 0.25)';
  stoneCtx.lineWidth = 1.4;
  for (let i = 0; i < 12; i++) {
    const y0 = rand() * 256;
    stoneCtx.beginPath();
    stoneCtx.moveTo(0, y0);
    stoneCtx.bezierCurveTo(
      85,
      y0 + (rand() - 0.5) * 32,
      170,
      y0 + (rand() - 0.5) * 32,
      256,
      y0 + (rand() - 0.5) * 24,
    );
    stoneCtx.stroke();
  }
  const fernNormalCanvas = heightCanvasToNormalCanvas(fernBumpCanvas, 2.2);
  const mossNormalCanvas = heightCanvasToNormalCanvas(mossBumpCanvas, 2.4);
  const stoneNormalCanvas = heightCanvasToNormalCanvas(stoneBumpCanvas, 2.6);

  // 5. Driftwood Weathered Grain
  const [woodCanvas, woodCtx] = makeCanvas(256, 256);
  const [woodBumpCanvas, woodBumpCtx] = makeCanvas(256, 256);
  woodCtx.fillStyle = '#9c8672';
  woodCtx.fillRect(0, 0, 256, 256);
  woodBumpCtx.fillStyle = '#787878';
  woodBumpCtx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    const shade = Math.sin(y * 0.17) * 20 + (rand() - 0.5) * 22;
    const r = Math.max(70, Math.min(210, 158 + shade));
    const g = Math.max(60, Math.min(195, 138 + shade * 0.88));
    const b = Math.max(50, Math.min(180, 118 + shade * 0.72));
    woodCtx.fillStyle = `rgb(${Math.floor(r)}, ${Math.floor(g)}, ${Math.floor(b)})`;
    woodCtx.fillRect(0, y, 256, 2);

    const bv = Math.max(20, Math.min(240, 128 + shade * 2.8));
    woodBumpCtx.fillStyle = `rgb(${Math.floor(bv)}, ${Math.floor(bv)}, ${Math.floor(bv)})`;
    woodBumpCtx.fillRect(0, y, 256, 2);
  }
  woodCtx.strokeStyle = 'rgba(42, 30, 20, 0.45)';
  woodBumpCtx.strokeStyle = '#1e1e1e';
  for (let i = 0; i < 48; i++) {
    const y = rand() * 256;
    const x = rand() * 200;
    const len = 20 + rand() * 60;
    woodCtx.beginPath();
    woodCtx.moveTo(x, y);
    woodCtx.lineTo(x + len, y + (rand() - 0.5) * 4);
    woodCtx.stroke();

    woodBumpCtx.beginPath();
    woodBumpCtx.moveTo(x, y);
    woodBumpCtx.lineTo(x + len, y + (rand() - 0.5) * 4);
    woodBumpCtx.stroke();
  }
  const woodNormalCanvas = heightCanvasToNormalCanvas(woodBumpCanvas, 2.5);

  // 6. Matte Hand-Rubbed Weathered Botanical Oak & Walnut Workbench Texture
  const [tableCanvas, tableCtx] = makeCanvas(512, 512);
  const [tableRoughCanvas, tableRoughCtx] = makeCanvas(512, 512);
  const [tableBumpCanvas, tableBumpCtx] = makeCanvas(512, 512);
  tableCtx.fillStyle = '#332419';
  tableCtx.fillRect(0, 0, 512, 512);
  // High matte roughness values (220..248) so the workbench never looks glossy or plastic
  tableRoughCtx.fillStyle = '#e4e4e4';
  tableRoughCtx.fillRect(0, 0, 512, 512);
  tableBumpCtx.fillStyle = '#848484';
  tableBumpCtx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y++) {
    const plankIdx = Math.floor(y / 128);
    const localY = y % 128;
    const plankBias = ((plankIdx * 37) % 11) - 5;
    const wave =
      Math.sin(y * 0.065 + plankIdx * 1.7) * 5.0 +
      Math.sin(y * 0.24 + plankIdx) * 2.5 +
      (rand() - 0.5) * 4.5;
    const edgeShade = localY < 4 || localY > 124 ? -12 : 0;

    const r = Math.max(24, Math.min(82, 52 + wave + plankBias + edgeShade));
    const g = Math.max(16, Math.min(60, 36 + wave * 0.72 + plankBias * 0.7 + edgeShade * 0.75));
    const b = Math.max(11, Math.min(44, 24 + wave * 0.52 + plankBias * 0.5 + edgeShade * 0.55));
    tableCtx.fillStyle = `rgb(${Math.floor(r)}, ${Math.floor(g)}, ${Math.floor(b)})`;
    tableCtx.fillRect(0, y, 512, 1);

    const rv = Math.max(218, Math.min(249, 234 - wave * 0.9));
    tableRoughCtx.fillStyle = `rgb(${Math.floor(rv)}, ${Math.floor(rv)}, ${Math.floor(rv)})`;
    tableRoughCtx.fillRect(0, y, 512, 1);

    const bv = Math.max(70, Math.min(185, 130 + wave * 1.6 + edgeShade * 2.5));
    tableBumpCtx.fillStyle = `rgb(${Math.floor(bv)}, ${Math.floor(bv)}, ${Math.floor(bv)})`;
    tableBumpCtx.fillRect(0, y, 512, 1);
  }

  // Fine longitudinal wood grain fibers & pores
  for (let i = 0; i < 650; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const len = 18 + rand() * 75;
    tableCtx.strokeStyle = rand() < 0.65 ? 'rgba(22, 14, 9, 0.28)' : 'rgba(92, 68, 46, 0.16)';
    tableCtx.lineWidth = 0.8 + rand() * 1.1;
    tableCtx.beginPath();
    tableCtx.moveTo(x, y);
    tableCtx.lineTo(x + len, y + (rand() - 0.5) * 2.5);
    tableCtx.stroke();

    tableBumpCtx.strokeStyle = 'rgba(72, 72, 72, 0.32)';
    tableBumpCtx.lineWidth = 1;
    tableBumpCtx.beginPath();
    tableBumpCtx.moveTo(x, y);
    tableBumpCtx.lineTo(x + len, y + (rand() - 0.5) * 2.5);
    tableBumpCtx.stroke();
  }

  // Natural wood knots & subtle potting wear scuffs
  for (let k = 0; k < 7; k++) {
    const kx = 48 + rand() * 416;
    const ky = Math.floor(rand() * 4) * 128 + 26 + rand() * 76;
    const kr = 5 + rand() * 7;
    for (let ring = 3; ring >= 1; ring--) {
      tableCtx.strokeStyle = `rgba(26, 17, 11, ${0.35 / ring})`;
      tableCtx.lineWidth = 1.6;
      tableCtx.beginPath();
      tableCtx.ellipse(kx, ky, kr * ring * 1.5, kr * ring * 0.6, 0, 0, Math.PI * 2);
      tableCtx.stroke();
    }
    tableCtx.fillStyle = 'rgba(24, 15, 10, 0.58)';
    tableCtx.beginPath();
    tableCtx.ellipse(kx, ky, kr * 0.85, kr * 0.45, 0, 0, Math.PI * 2);
    tableCtx.fill();
  }

  // Crisp plank seams & staggered end-butt joints
  tableCtx.fillStyle = 'rgba(12, 8, 5, 0.78)';
  tableBumpCtx.fillStyle = '#181818';
  tableRoughCtx.fillStyle = '#f8f8f8';
  for (let py = 0; py < 512; py += 128) {
    tableCtx.fillRect(0, py, 512, 3);
    tableBumpCtx.fillRect(0, py, 512, 3);
    tableRoughCtx.fillRect(0, py, 512, 3);

    const buttX = ((py * 19 + 140) % 420) + 40;
    tableCtx.fillRect(buttX, py, 2, 128);
    tableBumpCtx.fillRect(buttX, py, 2, 128);
    tableRoughCtx.fillRect(buttX, py, 2, 128);
  }
  const tableNormalCanvas = heightCanvasToNormalCanvas(tableBumpCanvas, 2.2);

  // 7. Glass Condensation & Fine Droplet Bead Map
  const [condHeightCanvas, condHeightCtx] = makeCanvas(256, 256);
  const [condRoughCanvas, condRoughCtx] = makeCanvas(256, 256);
  const baseCondGrad = condRoughCtx.createLinearGradient(0, 0, 0, 256);
  baseCondGrad.addColorStop(0, '#0a0a0a');
  baseCondGrad.addColorStop(0.6, '#141414');
  baseCondGrad.addColorStop(1, '#444444');
  condRoughCtx.fillStyle = baseCondGrad;
  condRoughCtx.fillRect(0, 0, 256, 256);

  condHeightCtx.fillStyle = '#000000';
  condHeightCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 650; i++) {
    const x = rand() * 256;
    const y = Math.pow(rand(), 0.72) * 256;
    const r = 1.0 + rand() * 2.6;
    const g = condHeightCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.7, 'rgba(170,170,170,0.65)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    condHeightCtx.fillStyle = g;
    condHeightCtx.beginPath();
    condHeightCtx.arc(x, y, r, 0, Math.PI * 2);
    condHeightCtx.fill();

    condRoughCtx.fillStyle = 'rgba(205, 205, 205, 0.32)';
    condRoughCtx.beginPath();
    condRoughCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    condRoughCtx.fill();
  }
  const condNormalCanvas = heightCanvasToNormalCanvas(condHeightCanvas, 1.8);

  // 8. Soft Mist Particle Sprite
  const [mistCanvas, mistCtx] = makeCanvas(128, 128);
  const mistGrad = mistCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  mistGrad.addColorStop(0, 'rgba(236, 246, 241, 0.55)');
  mistGrad.addColorStop(0.45, 'rgba(220, 234, 228, 0.24)');
  mistGrad.addColorStop(1, 'rgba(210, 225, 220, 0.0)');
  mistCtx.fillStyle = mistGrad;
  mistCtx.fillRect(0, 0, 128, 128);
  const mistSprite = new THREE.CanvasTexture(mistCanvas);
  mistSprite.colorSpace = THREE.SRGBColorSpace;
  mistSprite.needsUpdate = true;

  // 9. Soft Radial Contact Shadow
  const [shadowCanvas, shadowCtx] = makeCanvas(128, 128);
  const shadowGrad = shadowCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  shadowGrad.addColorStop(0, 'rgba(8, 10, 8, 0.68)');
  shadowGrad.addColorStop(0.55, 'rgba(8, 10, 8, 0.3)');
  shadowGrad.addColorStop(1, 'rgba(8, 10, 8, 0.0)');
  shadowCtx.fillStyle = shadowGrad;
  shadowCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  // 10. Aged Mossy Ashlar Stonework for Hogwarts Greenhouse Walls & Pillars
  const [archStoneCanvas, archStoneCtx] = makeCanvas(512, 512);
  const [archStoneBumpCanvas, archStoneBumpCtx] = makeCanvas(512, 512);
  archStoneCtx.fillStyle = '#2b2d29';
  archStoneCtx.fillRect(0, 0, 512, 512);
  archStoneBumpCtx.fillStyle = '#383838';
  archStoneBumpCtx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = 512 / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset + 3;
      const by = r * rowH + 3;
      const bw = colW - 6;
      const bh = rowH - 6;
      const shade = 62 + Math.floor(rand() * 28);
      const warm = Math.floor(rand() * 10);
      archStoneCtx.fillStyle = `rgb(${shade + warm}, ${shade + 4}, ${shade - 4})`;
      archStoneCtx.fillRect(bx, by, bw, bh);
      const bv = 135 + Math.floor(rand() * 70);
      archStoneBumpCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      archStoneBumpCtx.fillRect(bx, by, bw, bh);

      // Subtle moss creep near mortar joints
      if (rand() < 0.45) {
        archStoneCtx.fillStyle = 'rgba(54, 78, 42, 0.35)';
        archStoneCtx.fillRect(bx, by + bh - 8, bw * (0.4 + rand() * 0.5), 8);
      }
    }
  }
  for (let i = 0; i < 3200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 40 + Math.floor(rand() * 80);
    archStoneCtx.fillStyle = `rgba(${v}, ${v}, ${v - 4}, 0.25)`;
    archStoneCtx.fillRect(x, y, 2 + rand() * 4, 2 + rand() * 3);
    const bv = 90 + Math.floor(rand() * 80);
    archStoneBumpCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.22)`;
    archStoneBumpCtx.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 3);
  }
  const archStoneNormalCanvas = heightCanvasToNormalCanvas(archStoneBumpCanvas, 2.8);

  // 11. Herbology Parchment Botanical Scroll Texture
  const [parchCanvas, parchCtx] = makeCanvas(256, 256);
  parchCtx.fillStyle = '#d6c39a';
  parchCtx.fillRect(0, 0, 256, 256);
  const pGrad = parchCtx.createRadialGradient(128, 128, 25, 128, 128, 170);
  pGrad.addColorStop(0, 'rgba(235, 220, 185, 0.3)');
  pGrad.addColorStop(1, 'rgba(120, 92, 56, 0.45)');
  parchCtx.fillStyle = pGrad;
  parchCtx.fillRect(0, 0, 256, 256);
  parchCtx.strokeStyle = 'rgba(58, 42, 26, 0.72)';
  parchCtx.lineWidth = 2;
  // Sketch of fern frond + Latin notes
  parchCtx.beginPath();
  parchCtx.moveTo(76, 210);
  parchCtx.quadraticCurveTo(85, 128, 118, 48);
  parchCtx.stroke();
  for (let f = 0; f < 9; f++) {
    const fy = 185 - f * 15;
    const fx = 80 + f * 3.8;
    parchCtx.beginPath();
    parchCtx.moveTo(fx, fy);
    parchCtx.lineTo(fx - 26 + f * 1.4, fy - 9);
    parchCtx.moveTo(fx, fy);
    parchCtx.lineTo(fx + 26 - f * 1.4, fy - 9);
    parchCtx.stroke();
  }
  parchCtx.fillStyle = 'rgba(64, 45, 28, 0.55)';
  for (let l = 0; l < 8; l++) {
    parchCtx.fillRect(148, 60 + l * 18, 72 - (l % 3) * 14, 3);
  }

  // 12. Warm Enchanted Candle Flame Halo Sprite (Crisp hot core + rich amber-gold corona)
  const [candleCanvas, candleCtx] = makeCanvas(128, 128);
  const cGrad = candleCtx.createRadialGradient(64, 68, 1, 64, 64, 60);
  cGrad.addColorStop(0, 'rgba(255, 254, 240, 1.0)');
  cGrad.addColorStop(0.16, 'rgba(255, 224, 138, 0.94)');
  cGrad.addColorStop(0.4, 'rgba(255, 162, 62, 0.48)');
  cGrad.addColorStop(0.72, 'rgba(235, 108, 28, 0.14)');
  cGrad.addColorStop(1, 'rgba(220, 90, 15, 0.0)');
  candleCtx.fillStyle = cGrad;
  candleCtx.fillRect(0, 0, 128, 128);
  const candleGlowSprite = new THREE.CanvasTexture(candleCanvas);
  candleGlowSprite.colorSpace = THREE.SRGBColorSpace;
  candleGlowSprite.needsUpdate = true;

  // 12b. Soft Delicate Snowflake Sprite
  const [snowCanvas, snowCtx] = makeCanvas(64, 64);
  const sGrad = snowCtx.createRadialGradient(32, 32, 1, 32, 32, 30);
  sGrad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
  sGrad.addColorStop(0.32, 'rgba(235, 245, 255, 0.72)');
  sGrad.addColorStop(0.7, 'rgba(215, 232, 248, 0.2)');
  sGrad.addColorStop(1, 'rgba(215, 232, 248, 0.0)');
  snowCtx.fillStyle = sGrad;
  snowCtx.fillRect(0, 0, 64, 64);
  const snowSprite = new THREE.CanvasTexture(snowCanvas);
  snowSprite.colorSpace = THREE.SRGBColorSpace;
  snowSprite.needsUpdate = true;

  // 12c. Crisp Celestial Starlight Sprite with Delicate Diffraction Cross
  const [starCanvas, starCtx] = makeCanvas(64, 64);
  const stGrad = starCtx.createRadialGradient(32, 32, 0.5, 32, 32, 28);
  stGrad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  stGrad.addColorStop(0.18, 'rgba(235, 244, 255, 0.82)');
  stGrad.addColorStop(0.45, 'rgba(185, 212, 255, 0.22)');
  stGrad.addColorStop(1, 'rgba(185, 212, 255, 0.0)');
  starCtx.fillStyle = stGrad;
  starCtx.fillRect(0, 0, 64, 64);
  // Subtle diffraction flare
  const hFlare = starCtx.createLinearGradient(6, 32, 58, 32);
  hFlare.addColorStop(0, 'rgba(255,255,255,0)');
  hFlare.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  hFlare.addColorStop(1, 'rgba(255,255,255,0)');
  starCtx.fillStyle = hFlare;
  starCtx.fillRect(6, 31, 52, 2);
  const vFlare = starCtx.createLinearGradient(32, 6, 32, 58);
  vFlare.addColorStop(0, 'rgba(255,255,255,0)');
  vFlare.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  vFlare.addColorStop(1, 'rgba(255,255,255,0)');
  starCtx.fillStyle = vFlare;
  starCtx.fillRect(31, 6, 2, 52);
  const starSprite = new THREE.CanvasTexture(starCanvas);
  starSprite.colorSpace = THREE.SRGBColorSpace;
  starSprite.needsUpdate = true;

  // 13. Conservatory Dressed Octagonal Slate & Limestone Opus Flagstone Floor
  const [floorCanvas, floorCtx] = makeCanvas(512, 512);
  const [floorBumpCanvas, floorBumpCtx] = makeCanvas(512, 512);
  floorCtx.fillStyle = '#1b1e1a';
  floorCtx.fillRect(0, 0, 512, 512);
  floorBumpCtx.fillStyle = '#242424';
  floorBumpCtx.fillRect(0, 0, 512, 512);

  const drawBeveledFlag = (
    ctxA: CanvasRenderingContext2D,
    ctxB: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    ch: number,
    rCol: number,
    gCol: number,
    bCol: number,
    bumpH: number,
  ) => {
    const drawPoly = (c: CanvasRenderingContext2D, pad: number) => {
      const px = x + pad;
      const py = y + pad;
      const pw = w - pad * 2;
      const ph = h - pad * 2;
      const k = Math.max(0, ch - pad * 0.4);
      c.beginPath();
      c.moveTo(px + k, py);
      c.lineTo(px + pw - k, py);
      c.lineTo(px + pw, py + k);
      c.lineTo(px + pw, py + ph - k);
      c.lineTo(px + pw - k, py + ph);
      c.lineTo(px + k, py + ph);
      c.lineTo(px, py + ph - k);
      c.lineTo(px, py + k);
      c.closePath();
    };
    drawPoly(ctxA, 2.5);
    ctxA.fillStyle = `rgb(${rCol}, ${gCol}, ${bCol})`;
    ctxA.fill();
    ctxA.strokeStyle = 'rgba(155, 162, 146, 0.22)';
    ctxA.lineWidth = 2;
    ctxA.stroke();

    drawPoly(ctxB, 2.5);
    ctxB.fillStyle = `rgb(${Math.round(bumpH * 0.78)}, ${Math.round(bumpH * 0.78)}, ${Math.round(bumpH * 0.78)})`;
    ctxB.fill();
    drawPoly(ctxB, 6);
    ctxB.fillStyle = `rgb(${bumpH}, ${bumpH}, ${bumpH})`;
    ctxB.fill();
  };

  const tileCount = 4;
  const tileSize = 512 / tileCount;
  for (let ty = 0; ty < tileCount; ty++) {
    for (let tx = 0; tx < tileCount; tx++) {
      const px = tx * tileSize;
      const py = ty * tileSize;
      const isAlt = (tx + ty) % 2 === 0;
      const base = isAlt ? 54 : 74;
      const r = base + Math.floor((rand() - 0.5) * 12);
      const g = base + 4 + Math.floor((rand() - 0.5) * 10);
      const b = base - 1 + Math.floor((rand() - 0.5) * 9);
      const bv = isAlt ? 166 : 196;
      drawBeveledFlag(floorCtx, floorBumpCtx, px, py, tileSize, tileSize, 18, r, g, b, bv);

      // Subtle stone cleavage streaks inside each slab
      floorCtx.strokeStyle = isAlt ? 'rgba(92, 98, 92, 0.16)' : 'rgba(42, 46, 40, 0.16)';
      floorCtx.lineWidth = 1.4;
      floorCtx.beginPath();
      floorCtx.moveTo(px + 18 + rand() * 20, py + 24 + rand() * 30);
      floorCtx.quadraticCurveTo(
        px + tileSize * 0.5,
        py + tileSize * (0.35 + rand() * 0.3),
        px + tileSize - 18 - rand() * 18,
        py + tileSize - 24 - rand() * 26,
      );
      floorCtx.stroke();

      // Corner diamond cabochon stone inlays at tile intersections (wrapped seamlessly)
      const cx = px;
      const cy = py;
      for (const ox of cx === 0 ? [0, 512] : [cx]) {
        for (const oy of cy === 0 ? [0, 512] : [cy]) {
          floorCtx.save();
          floorCtx.translate(ox, oy);
          floorCtx.rotate(Math.PI / 4);
          floorCtx.fillStyle = (tx + ty) % 2 === 0 ? '#78684c' : '#353e38';
          floorCtx.fillRect(-12, -12, 24, 24);
          floorCtx.strokeStyle = 'rgba(20, 22, 18, 0.65)';
          floorCtx.lineWidth = 2;
          floorCtx.strokeRect(-12, -12, 24, 24);
          floorCtx.restore();

          floorBumpCtx.save();
          floorBumpCtx.translate(ox, oy);
          floorBumpCtx.rotate(Math.PI / 4);
          floorBumpCtx.fillStyle = '#c8c8c8';
          floorBumpCtx.fillRect(-11, -11, 22, 22);
          floorBumpCtx.restore();
        }
      }

      // Moss & mineral dampness along mortar joints
      if (rand() < 0.72) {
        floorCtx.fillStyle = 'rgba(44, 68, 36, 0.52)';
        floorCtx.fillRect(px + rand() * 34, py - 2, 26 + rand() * 48, 5);
      }
    }
  }
  for (let i = 0; i < 3200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 34 + Math.floor(rand() * 72);
    floorCtx.fillStyle = `rgba(${v}, ${v + 3}, ${v - 1}, 0.24)`;
    floorCtx.fillRect(x, y, 2 + rand() * 5, 2 + rand() * 4);
    const fb = 112 + Math.floor(rand() * 82);
    floorBumpCtx.fillStyle = `rgba(${fb}, ${fb}, ${fb}, 0.22)`;
    floorBumpCtx.fillRect(x, y, 2 + rand() * 4, 2 + rand() * 3);
  }
  const floorNormalCanvas = heightCanvasToNormalCanvas(floorBumpCanvas, 2.9);
  const [floorRoughCanvas, floorRoughCtx] = makeCanvas(512, 512);
  const floorBumpData = floorBumpCtx.getImageData(0, 0, 512, 512).data;
  const floorRoughImg = floorRoughCtx.createImageData(512, 512);
  for (let i = 0; i < floorBumpData.length; i += 4) {
    const h = floorBumpData[i] / 255;
    const rv = Math.round(246 - h * 92);
    floorRoughImg.data[i] = rv;
    floorRoughImg.data[i + 1] = rv;
    floorRoughImg.data[i + 2] = rv;
    floorRoughImg.data[i + 3] = 255;
  }
  floorRoughCtx.putImageData(floorRoughImg, 0, 0);

  // 13b. Weathered Outdoor Yorkstone & Granite Cobble Paving Texture Set
  const [outPaveCanvas, outPaveCtx] = makeCanvas(512, 512);
  const [outPaveBumpCanvas, outPaveBumpCtx] = makeCanvas(512, 512);
  outPaveCtx.fillStyle = '#252925';
  outPaveCtx.fillRect(0, 0, 512, 512);
  outPaveBumpCtx.fillStyle = '#202020';
  outPaveBumpCtx.fillRect(0, 0, 512, 512);

  const paveRows = 6;
  const paveRowH = 512 / paveRows;
  for (let r = 0; r < paveRows; r++) {
    const cols = 4 + (r % 2);
    const colW = 512 / cols;
    const stagger = (r % 2) * (colW * 0.48);
    for (let c = -1; c <= cols; c++) {
      const sx = c * colW + stagger;
      const sy = r * paveRowH;
      const tone = 92 + Math.floor((rand() - 0.5) * 32);
      const warm = Math.floor((rand() - 0.35) * 14);
      const sr = Math.min(144, Math.max(58, tone + warm));
      const sg = Math.min(144, Math.max(60, tone + 3));
      const sb = Math.min(146, Math.max(58, tone - Math.floor(warm * 0.35)));
      const bh = 172 + Math.floor(rand() * 58);

      outPaveCtx.fillStyle = `rgb(${sr}, ${sg}, ${sb})`;
      outPaveCtx.fillRect(sx + 3.5, sy + 3.5, colW - 7, paveRowH - 7);
      outPaveCtx.strokeStyle = 'rgba(182, 194, 200, 0.22)';
      outPaveCtx.lineWidth = 2;
      outPaveCtx.strokeRect(sx + 5.5, sy + 5.5, colW - 11, paveRowH - 11);

      outPaveBumpCtx.fillStyle = `rgb(${Math.round(bh * 0.72)}, ${Math.round(bh * 0.72)}, ${Math.round(bh * 0.72)})`;
      outPaveBumpCtx.fillRect(sx + 3.5, sy + 3.5, colW - 7, paveRowH - 7);
      outPaveBumpCtx.fillStyle = `rgb(${bh}, ${bh}, ${bh})`;
      outPaveBumpCtx.fillRect(sx + 8, sy + 8, colW - 16, paveRowH - 16);

      // Subtle lichen & frost-rimmed seam flecks
      if (rand() < 0.55) {
        outPaveCtx.fillStyle = 'rgba(168, 188, 198, 0.28)';
        outPaveCtx.fillRect(sx + 6 + rand() * 20, sy + 2, 18 + rand() * 28, 4);
      }
      if (rand() < 0.45) {
        outPaveCtx.fillStyle = 'rgba(64, 86, 52, 0.42)';
        outPaveCtx.beginPath();
        outPaveCtx.arc(sx + 16 + rand() * (colW - 32), sy + 14 + rand() * (paveRowH - 28), 5 + rand() * 9, 0, Math.PI * 2);
        outPaveCtx.fill();
      }
    }
  }
  for (let i = 0; i < 3600; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 50 + Math.floor(rand() * 95);
    outPaveCtx.fillStyle = `rgba(${v}, ${v + 2}, ${v + 4}, 0.22)`;
    outPaveCtx.fillRect(x, y, 2 + rand() * 4, 2 + rand() * 4);
    const bv = 110 + Math.floor(rand() * 90);
    outPaveBumpCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.22)`;
    outPaveBumpCtx.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 3);
  }
  const outPaveNormalCanvas = heightCanvasToNormalCanvas(outPaveBumpCanvas, 3.1);
  const [outPaveRoughCanvas, outPaveRoughCtx] = makeCanvas(512, 512);
  const outPaveBumpData = outPaveBumpCtx.getImageData(0, 0, 512, 512).data;
  const outPaveRoughImg = outPaveRoughCtx.createImageData(512, 512);
  for (let i = 0; i < outPaveBumpData.length; i += 4) {
    const h = outPaveBumpData[i] / 255;
    const rv = Math.round(244 - h * 95);
    outPaveRoughImg.data[i] = rv;
    outPaveRoughImg.data[i + 1] = rv;
    outPaveRoughImg.data[i + 2] = rv;
    outPaveRoughImg.data[i + 3] = 255;
  }
  outPaveRoughCtx.putImageData(outPaveRoughImg, 0, 0);

  // 14. Matte Forest-Green Bridle Leather Botanist Desk Blotter with Brass-Leaf Border
  const [blotterCanvas, blotterCtx] = makeCanvas(512, 512);
  const [blotterBumpCanvas, blotterBumpCtx] = makeCanvas(512, 512);
  blotterCtx.fillStyle = '#1b2b22';
  blotterCtx.fillRect(0, 0, 512, 512);
  blotterBumpCtx.fillStyle = '#808080';
  blotterBumpCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 0.8 + rand() * 2.1;
    blotterCtx.fillStyle = rand() < 0.5 ? 'rgba(18, 30, 23, 0.35)' : 'rgba(42, 64, 50, 0.25)';
    blotterCtx.beginPath();
    blotterCtx.arc(x, y, r, 0, Math.PI * 2);
    blotterCtx.fill();

    const bv = 105 + Math.floor(rand() * 50);
    blotterBumpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    blotterBumpCtx.fillRect(x, y, 2, 2);
  }
  // Gold/brass tooled perimeter border
  blotterCtx.strokeStyle = 'rgba(176, 140, 74, 0.65)';
  blotterCtx.lineWidth = 4;
  blotterCtx.strokeRect(18, 18, 476, 476);
  blotterCtx.lineWidth = 1.5;
  blotterCtx.strokeRect(27, 27, 458, 458);
  const blotterNormalCanvas = heightCanvasToNormalCanvas(blotterBumpCanvas, 1.5);

  // 15. Open Botanical Field Journal Double-Page Spread
  const [journalCanvas, journalCtx] = makeCanvas(512, 256);
  journalCtx.fillStyle = '#dfd0ad';
  journalCtx.fillRect(0, 0, 512, 256);
  // Spine crease shadow
  const spineGrad = journalCtx.createLinearGradient(232, 0, 280, 0);
  spineGrad.addColorStop(0, 'rgba(90, 70, 44, 0.0)');
  spineGrad.addColorStop(0.5, 'rgba(65, 48, 28, 0.42)');
  spineGrad.addColorStop(1, 'rgba(90, 70, 44, 0.0)');
  journalCtx.fillStyle = spineGrad;
  journalCtx.fillRect(232, 0, 48, 256);

  // Left page: watercolor fern specimen plate
  journalCtx.strokeStyle = 'rgba(72, 95, 58, 0.8)';
  journalCtx.lineWidth = 2.4;
  journalCtx.beginPath();
  journalCtx.moveTo(96, 212);
  journalCtx.quadraticCurveTo(110, 128, 146, 42);
  journalCtx.stroke();
  journalCtx.fillStyle = 'rgba(96, 134, 78, 0.62)';
  for (let f = 0; f < 11; f++) {
    const fy = 190 - f * 13;
    const fx = 100 + f * 3.8;
    const span = 28 - f * 1.6;
    journalCtx.beginPath();
    journalCtx.ellipse(fx - span * 0.5, fy - 4, span * 0.55, 4.5, -0.35, 0, Math.PI * 2);
    journalCtx.fill();
    journalCtx.beginPath();
    journalCtx.ellipse(fx + span * 0.5, fy - 4, span * 0.55, 4.5, 0.35, 0, Math.PI * 2);
    journalCtx.fill();
  }
  // Right page: handwritten Latin botanical notes & mushroom sketch
  journalCtx.fillStyle = 'rgba(54, 40, 25, 0.65)';
  for (let row = 0; row < 10; row++) {
    journalCtx.fillRect(286, 36 + row * 17, 175 - (row % 4) * 26, 3);
  }
  journalCtx.strokeStyle = 'rgba(84, 58, 36, 0.72)';
  journalCtx.strokeRect(284, 24, 192, 208);
  journalCtx.strokeRect(32, 24, 192, 208);

  // 16. Leaded Stained Conservatory Upper Transom Glass (3 sub-bays across 256px -> 12x1 repeat aligns 1:1 with muntins)
  const [leadedCanvas, leadedCtx] = makeCanvas(256, 256);
  const glassBg = leadedCtx.createLinearGradient(0, 0, 0, 256);
  glassBg.addColorStop(0, '#1e3533');
  glassBg.addColorStop(0.5, '#335246');
  glassBg.addColorStop(1, '#233b37');
  leadedCtx.fillStyle = glassBg;
  leadedCtx.fillRect(0, 0, 256, 256);

  const subW = 256 / 3;
  for (let col = 0; col < 3; col++) {
    const cx = col * subW + subW * 0.5;
    // Jewel-toned amber center lancet, forest-jade flanking lancets
    leadedCtx.fillStyle = col === 1 ? 'rgba(235, 178, 86, 0.34)' : 'rgba(84, 172, 134, 0.24)';
    leadedCtx.beginPath();
    leadedCtx.arc(cx, 92, 24, 0, Math.PI * 2);
    leadedCtx.fill();

    leadedCtx.fillStyle = col === 1 ? 'rgba(116, 188, 144, 0.22)' : 'rgba(218, 162, 78, 0.22)';
    leadedCtx.fillRect(col * subW + 10, 140, subW - 20, 96);

    // Subtle diamond lead lines inside each lancet
    leadedCtx.strokeStyle = 'rgba(20, 24, 22, 0.72)';
    leadedCtx.lineWidth = 2;
    leadedCtx.beginPath();
    leadedCtx.moveTo(cx, 140);
    leadedCtx.lineTo(col * subW + subW - 6, 188);
    leadedCtx.lineTo(cx, 236);
    leadedCtx.lineTo(col * subW + 6, 188);
    leadedCtx.closePath();
    leadedCtx.stroke();
  }

  leadedCtx.strokeStyle = '#151918';
  leadedCtx.lineWidth = 5;
  for (let col = 0; col <= 3; col++) {
    const lx = col * subW;
    leadedCtx.beginPath();
    leadedCtx.moveTo(lx, 0);
    leadedCtx.lineTo(lx, 256);
    leadedCtx.stroke();
  }
  [4, 132, 252].forEach((ly) => {
    leadedCtx.beginPath();
    leadedCtx.moveTo(0, ly);
    leadedCtx.lineTo(256, ly);
    leadedCtx.stroke();
  });

  // 17. Papery Silver-White Birch Bark with Horizontal Charcoal Lenticels
  const [birchCanvas, birchCtx] = makeCanvas(256, 256);
  const [birchBumpCanvas, birchBumpCtx] = makeCanvas(256, 256);
  birchCtx.fillStyle = '#c4c0b6';
  birchCtx.fillRect(0, 0, 256, 256);
  birchBumpCtx.fillStyle = '#888888';
  birchBumpCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const shade = 178 + Math.floor((rand() - 0.5) * 28);
    birchCtx.fillStyle = `rgb(${shade + 4}, ${shade + 2}, ${shade - 5})`;
    birchCtx.fillRect(0, y, 256, 2);
  }
  // Authentic horizontal dark lenticel bands & knots
  for (let i = 0; i < 160; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 6 + rand() * 34;
    const h = 1.2 + rand() * 2.8;
    birchCtx.fillStyle = rand() < 0.72 ? 'rgba(38, 34, 30, 0.78)' : 'rgba(72, 65, 56, 0.52)';
    birchCtx.fillRect(x, y, w, h);
    birchBumpCtx.fillStyle = '#363636';
    birchBumpCtx.fillRect(x, y, w, h);
  }

  // 18. Plated Conifer Pine Bark Albedo & Deep Fissure Bump
  const [pineCanvas, pineCtx] = makeCanvas(256, 256);
  const [pineBumpCanvas, pineBumpCtx] = makeCanvas(256, 256);
  pineCtx.fillStyle = '#2f2017';
  pineCtx.fillRect(0, 0, 256, 256);
  pineBumpCtx.fillStyle = '#3c3c3c';
  pineBumpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 220; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 6 + rand() * 16;
    const h = 18 + rand() * 44;
    const r = 46 + Math.floor(rand() * 32);
    const g = 30 + Math.floor(rand() * 20);
    const b = 20 + Math.floor(rand() * 14);
    pineCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    pineCtx.fillRect(x, y, w, h);
    const bv = 110 + Math.floor(rand() * 105);
    pineBumpCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
    pineBumpCtx.fillRect(x, y, w - 2, h - 3);
  }

  // 19. Fine Evergreen Spruce Needle Fan Bump Texture
  const [spruceBumpCanvas, spruceBumpCtx] = makeCanvas(256, 256);
  spruceBumpCtx.fillStyle = '#484848';
  spruceBumpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const ang = (rand() - 0.5) * 0.75 + Math.PI * 0.5;
    const len = 8 + rand() * 14;
    const v = 135 + Math.floor(rand() * 115);
    spruceBumpCtx.strokeStyle = `rgb(${v},${v},${v})`;
    spruceBumpCtx.lineWidth = 1.6;
    spruceBumpCtx.beginPath();
    spruceBumpCtx.moveTo(x, y);
    spruceBumpCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    spruceBumpCtx.stroke();
  }
  const birchNormalCanvas = heightCanvasToNormalCanvas(birchBumpCanvas, 2.1);
  const pineNormalCanvas = heightCanvasToNormalCanvas(pineBumpCanvas, 3.0);
  const spruceNormalCanvas = heightCanvasToNormalCanvas(spruceBumpCanvas, 2.4);

  // 20. Brushed Antique Brass & Oxidized Bronze Patina Roughness + Micro-Normal Map
  const [metalRoughCanvas, metalRoughCtx] = makeCanvas(256, 256);
  const [metalHeightCanvas, metalHeightCtx] = makeCanvas(256, 256);
  metalRoughCtx.fillStyle = '#5c5c5c';
  metalRoughCtx.fillRect(0, 0, 256, 256);
  metalHeightCtx.fillStyle = '#808080';
  metalHeightCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const streak = 72 + Math.floor((rand() - 0.5) * 44);
    metalRoughCtx.fillStyle = `rgba(${streak}, ${streak}, ${streak}, 0.55)`;
    metalRoughCtx.fillRect(0, y, 256, 1);
    const hv = 114 + Math.floor((rand() - 0.5) * 32);
    metalHeightCtx.fillStyle = `rgb(${hv}, ${hv}, ${hv})`;
    metalHeightCtx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 160; i++) {
    const px = rand() * 256;
    const py = rand() * 256;
    const pr = 4 + rand() * 14;
    const pv = rand() < 0.6 ? 132 + Math.floor(rand() * 55) : 52 + Math.floor(rand() * 24);
    metalRoughCtx.fillStyle = `rgba(${pv}, ${pv}, ${pv}, 0.24)`;
    metalRoughCtx.beginPath();
    metalRoughCtx.arc(px, py, pr, 0, Math.PI * 2);
    metalRoughCtx.fill();
  }
  const metalNormalCanvas = heightCanvasToNormalCanvas(metalHeightCanvas, 1.35);

  // 21. Enchanted Marauder-Style Folded Hogwarts Architectural Map Parchment
  const [mapCanvas, mapCtx] = makeCanvas(512, 512);
  mapCtx.fillStyle = '#decb9e';
  mapCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2400; i++) {
    const mx = rand() * 512;
    const my = rand() * 512;
    mapCtx.fillStyle = rand() < 0.5 ? 'rgba(130, 96, 54, 0.08)' : 'rgba(255, 248, 224, 0.08)';
    mapCtx.fillRect(mx, my, 2 + rand() * 6, 2 + rand() * 4);
  }
  // Vertical panel fold crease shading (left/center/right panels)
  [170, 342].forEach((fx) => {
    const fg = mapCtx.createLinearGradient(fx - 14, 0, fx + 14, 0);
    fg.addColorStop(0, 'rgba(72, 46, 24, 0.0)');
    fg.addColorStop(0.5, 'rgba(72, 46, 24, 0.34)');
    fg.addColorStop(1, 'rgba(72, 46, 24, 0.0)');
    mapCtx.fillStyle = fg;
    mapCtx.fillRect(fx - 14, 0, 28, 512);
  });
  // Double crimson/sepia border & corridor chambers
  mapCtx.strokeStyle = 'rgba(104, 34, 24, 0.85)';
  mapCtx.lineWidth = 3;
  mapCtx.strokeRect(18, 18, 476, 476);
  mapCtx.lineWidth = 1.2;
  mapCtx.strokeRect(26, 26, 460, 460);

  mapCtx.strokeStyle = 'rgba(78, 42, 24, 0.78)';
  mapCtx.lineWidth = 2;
  const mapBoxes: [number, number, number, number][] = [
    [52, 62, 92, 118],
    [192, 54, 128, 86],
    [358, 68, 102, 112],
    [48, 212, 104, 134],
    [186, 178, 140, 156],
    [362, 216, 98, 124],
    [56, 376, 96, 86],
    [194, 366, 124, 96],
    [356, 372, 104, 88],
  ];
  mapBoxes.forEach(([bx, by, bw, bh]) => {
    mapCtx.strokeRect(bx, by, bw, bh);
    mapCtx.strokeRect(bx + 10, by + 10, bw - 20, bh - 20);
  });
  // Secret corridor paths & inked compass rose
  mapCtx.beginPath();
  mapCtx.moveTo(144, 120);
  mapCtx.lineTo(192, 120);
  mapCtx.moveTo(320, 100);
  mapCtx.lineTo(358, 100);
  mapCtx.moveTo(256, 140);
  mapCtx.lineTo(256, 178);
  mapCtx.moveTo(152, 275);
  mapCtx.lineTo(186, 275);
  mapCtx.moveTo(326, 275);
  mapCtx.lineTo(362, 275);
  mapCtx.stroke();
  // Banner scroll cartouche & tiny inked footsteps
  mapCtx.fillStyle = '#cfaf74';
  mapCtx.fillRect(188, 238, 136, 34);
  mapCtx.strokeRect(188, 238, 136, 34);
  mapCtx.fillStyle = 'rgba(92, 22, 18, 0.85)';
  for (let step = 0; step < 9; step++) {
    const sx = 92 + step * 16;
    const sy = 200 + (step % 2 === 0 ? -4 : 4);
    mapCtx.beginPath();
    mapCtx.ellipse(sx, sy, 3.2, 1.8, 0.25, 0, Math.PI * 2);
    mapCtx.fill();
  }

  // 22. Royal Indigo & Gold Foil Chocolate Frog Pentagon Lid Texture
  const [frogCanvas, frogCtx] = makeCanvas(256, 256);
  frogCtx.fillStyle = '#251a4e';
  frogCtx.fillRect(0, 0, 256, 256);
  frogCtx.strokeStyle = '#dfb556';
  frogCtx.lineWidth = 5;
  frogCtx.strokeRect(14, 14, 228, 228);
  frogCtx.lineWidth = 2;
  frogCtx.strokeRect(24, 24, 208, 208);
  frogCtx.beginPath();
  frogCtx.arc(128, 128, 66, 0, Math.PI * 2);
  frogCtx.stroke();
  frogCtx.fillStyle = '#dfb556';
  for (let s = 0; s < 12; s++) {
    const a = (s / 12) * Math.PI * 2;
    frogCtx.beginPath();
    frogCtx.arc(128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86, 3.5, 0, Math.PI * 2);
    frogCtx.fill();
  }

  // 23. Bertie Bott's Every Flavour Beans Crimson & Cream Candy Stripe Texture
  const [beansCanvas, beansCtx] = makeCanvas(256, 256);
  beansCtx.fillStyle = '#f2e6ca';
  beansCtx.fillRect(0, 0, 256, 256);
  beansCtx.fillStyle = '#8b1b22';
  for (let x = 0; x < 256; x += 32) {
    beansCtx.fillRect(x, 0, 16, 256);
  }
  beansCtx.fillStyle = '#f2e6ca';
  beansCtx.fillRect(36, 72, 184, 112);
  beansCtx.strokeStyle = '#c89b3c';
  beansCtx.lineWidth = 5;
  beansCtx.strokeRect(36, 72, 184, 112);

  const soilAlbedo = configureTexture(soilCanvas, true, anisotropy, 4.5);
  const soilBump = configureTexture(soilBumpCanvas, false, anisotropy, 4.5);
  const soilNormal = configureTexture(soilNormalCanvas, false, anisotropy, 4.5);
  const soilRoughness = configureTexture(soilRoughCanvas, false, anisotropy, 4.5);
  const fernAlbedo = configureTexture(fernCanvas, true, anisotropy, 1);
  const fernBump = configureTexture(fernBumpCanvas, false, anisotropy, 1);
  const fernNormal = configureTexture(fernNormalCanvas, false, anisotropy, 1);
  const mossAlbedo = configureTexture(mossCanvas, true, anisotropy, 2);
  const mossBump = configureTexture(mossBumpCanvas, false, anisotropy, 2);
  const mossNormal = configureTexture(mossNormalCanvas, false, anisotropy, 2);
  const stoneAlbedo = configureTexture(stoneCanvas, true, anisotropy, 2);
  const stoneBump = configureTexture(stoneBumpCanvas, false, anisotropy, 2);
  const stoneNormal = configureTexture(stoneNormalCanvas, false, anisotropy, 2);
  const woodAlbedo = configureTexture(woodCanvas, true, anisotropy, 2);
  const woodBump = configureTexture(woodBumpCanvas, false, anisotropy, 2);
  const woodNormal = configureTexture(woodNormalCanvas, false, anisotropy, 2);
  const tableAlbedo = configureTexture(tableCanvas, true, anisotropy, 3.0, 2.2);
  const tableRoughness = configureTexture(tableRoughCanvas, false, anisotropy, 3.0, 2.2);
  const tableBump = configureTexture(tableBumpCanvas, false, anisotropy, 3.0, 2.2);
  const tableNormal = configureTexture(tableNormalCanvas, false, anisotropy, 3.0, 2.2);
  const glassCondensationNormal = configureTexture(condNormalCanvas, false, anisotropy, 2, 1);
  const glassCondensationRoughness = configureTexture(condRoughCanvas, false, anisotropy, 2, 1);
  const conservatoryStoneAlbedo = configureTexture(archStoneCanvas, true, anisotropy, 4, 2);
  const conservatoryStoneBump = configureTexture(archStoneBumpCanvas, false, anisotropy, 4, 2);
  const conservatoryStoneNormal = configureTexture(archStoneNormalCanvas, false, anisotropy, 4, 2);
  const conservatoryFloorAlbedo = configureTexture(floorCanvas, true, anisotropy, 8, 8);
  const conservatoryFloorBump = configureTexture(floorBumpCanvas, false, anisotropy, 8, 8);
  const conservatoryFloorNormal = configureTexture(floorNormalCanvas, false, anisotropy, 8, 8);
  const conservatoryFloorRoughness = configureTexture(floorRoughCanvas, false, anisotropy, 8, 8);
  const outerPavingAlbedo = configureTexture(outPaveCanvas, true, anisotropy, 1, 1);
  const outerPavingNormal = configureTexture(outPaveNormalCanvas, false, anisotropy, 1, 1);
  const outerPavingRoughness = configureTexture(outPaveRoughCanvas, false, anisotropy, 1, 1);
  const metalRoughness = configureTexture(metalRoughCanvas, false, anisotropy, 3, 3);
  const metalNormal = configureTexture(metalNormalCanvas, false, anisotropy, 3, 3);
  const blotterAlbedo = configureTexture(blotterCanvas, true, anisotropy, 1, 1);
  const blotterNormal = configureTexture(blotterNormalCanvas, false, anisotropy, 1, 1);
  const journalOpenAlbedo = configureTexture(journalCanvas, true, anisotropy, 1, 1);
  const leadedGlassAlbedo = configureTexture(leadedCanvas, true, anisotropy, 12, 1);
  const parchmentAlbedo = configureTexture(parchCanvas, true, anisotropy, 1, 1);
  const marauderMapAlbedo = configureTexture(mapCanvas, true, anisotropy, 1, 1);
  const chocolateFrogAlbedo = configureTexture(frogCanvas, true, anisotropy, 1, 1);
  const bertieBeansAlbedo = configureTexture(beansCanvas, true, anisotropy, 1, 1);
  const birchBarkAlbedo = configureTexture(birchCanvas, true, anisotropy, 1, 3);
  const birchBarkBump = configureTexture(birchBumpCanvas, false, anisotropy, 1, 3);
  const birchBarkNormal = configureTexture(birchNormalCanvas, false, anisotropy, 1, 3);
  const pineBarkAlbedo = configureTexture(pineCanvas, true, anisotropy, 1, 3);
  const pineBarkBump = configureTexture(pineBumpCanvas, false, anisotropy, 1, 3);
  const pineBarkNormal = configureTexture(pineNormalCanvas, false, anisotropy, 1, 3);
  const spruceNeedlesBump = configureTexture(spruceBumpCanvas, false, anisotropy, 2, 2);
  const spruceNeedlesNormal = configureTexture(spruceNormalCanvas, false, anisotropy, 2, 2);

  // 19. Alpine Cliff Strata & Fractured Slate Normal Map for Distant Mountain Range
  const [mtnBumpCanvas, mtnBumpCtx] = makeCanvas(512, 512);
  mtnBumpCtx.fillStyle = '#7c7c7c';
  mtnBumpCtx.fillRect(0, 0, 512, 512);
  // Broad angled geological strata bands
  for (let y = 0; y < 512; y += 2) {
    const strata =
      Math.sin(y * 0.095) * 28 +
      Math.sin(y * 0.27 + 1.1) * 16 +
      Math.cos(y * 0.045) * 20;
    const v = Math.max(30, Math.min(228, Math.round(126 + strata)));
    mtnBumpCtx.fillStyle = `rgb(${v},${v},${v})`;
    mtnBumpCtx.fillRect(0, y, 512, 2);
  }
  // Jagged vertical rock fissures & glacial couloir gullies
  for (let i = 0; i < 180; i++) {
    const fx = rand() * 512;
    const fy = rand() * 512;
    const len = 36 + rand() * 110;
    const slope = (rand() - 0.5) * 44;
    const isCrevasse = rand() < 0.55;
    mtnBumpCtx.strokeStyle = isCrevasse
      ? `rgba(${18 + Math.floor(rand() * 35)}, ${18 + Math.floor(rand() * 35)}, ${18 + Math.floor(rand() * 35)}, 0.52)`
      : `rgba(${190 + Math.floor(rand() * 55)}, ${190 + Math.floor(rand() * 55)}, ${190 + Math.floor(rand() * 55)}, 0.42)`;
    mtnBumpCtx.lineWidth = 1.4 + rand() * 3.8;
    mtnBumpCtx.beginPath();
    mtnBumpCtx.moveTo(fx, fy);
    mtnBumpCtx.lineTo(fx + slope * 0.5 + (rand() - 0.5) * 14, fy + len * 0.5);
    mtnBumpCtx.lineTo(fx + slope, fy + len);
    mtnBumpCtx.stroke();
  }
  // Granular scree & crag micro-facets
  for (let i = 0; i < 4800; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 50 + Math.floor(rand() * 165);
    mtnBumpCtx.fillStyle = `rgba(${v},${v},${v},0.28)`;
    mtnBumpCtx.fillRect(x, y, 2 + rand() * 7, 1 + rand() * 4);
  }
  const mtnNormalCanvas = heightCanvasToNormalCanvas(mtnBumpCanvas, 3.6);
  const mountainRockNormal = configureTexture(mtnNormalCanvas, false, anisotropy, 1, 1);

  return {
    soilAlbedo,
    soilBump,
    soilNormal,
    soilRoughness,
    fernAlbedo,
    fernBump,
    fernNormal,
    mossAlbedo,
    mossBump,
    mossNormal,
    stoneAlbedo,
    stoneBump,
    stoneNormal,
    woodAlbedo,
    woodBump,
    woodNormal,
    tableAlbedo,
    tableRoughness,
    tableBump,
    tableNormal,
    glassCondensationNormal,
    glassCondensationRoughness,
    conservatoryStoneAlbedo,
    conservatoryStoneBump,
    conservatoryStoneNormal,
    conservatoryFloorAlbedo,
    conservatoryFloorBump,
    conservatoryFloorNormal,
    conservatoryFloorRoughness,
    outerPavingAlbedo,
    outerPavingNormal,
    outerPavingRoughness,
    mountainRockNormal,
    metalRoughness,
    metalNormal,
    blotterAlbedo,
    blotterNormal,
    journalOpenAlbedo,
    leadedGlassAlbedo,
    parchmentAlbedo,
    marauderMapAlbedo,
    chocolateFrogAlbedo,
    bertieBeansAlbedo,
    candleGlowSprite,
    mistSprite,
    snowSprite,
    starSprite,
    birchBarkAlbedo,
    birchBarkBump,
    birchBarkNormal,
    pineBarkAlbedo,
    pineBarkBump,
    pineBarkNormal,
    spruceNeedlesBump,
    spruceNeedlesNormal,
    contactShadow,
    dispose: () => {
      soilAlbedo.dispose();
      soilBump.dispose();
      soilNormal.dispose();
      soilRoughness.dispose();
      fernAlbedo.dispose();
      fernBump.dispose();
      fernNormal.dispose();
      mossAlbedo.dispose();
      mossBump.dispose();
      mossNormal.dispose();
      stoneAlbedo.dispose();
      stoneBump.dispose();
      stoneNormal.dispose();
      woodAlbedo.dispose();
      woodBump.dispose();
      woodNormal.dispose();
      tableAlbedo.dispose();
      tableRoughness.dispose();
      tableBump.dispose();
      tableNormal.dispose();
      glassCondensationNormal.dispose();
      glassCondensationRoughness.dispose();
      conservatoryStoneAlbedo.dispose();
      conservatoryStoneBump.dispose();
      conservatoryStoneNormal.dispose();
      conservatoryFloorAlbedo.dispose();
      conservatoryFloorBump.dispose();
      conservatoryFloorNormal.dispose();
      conservatoryFloorRoughness.dispose();
      outerPavingAlbedo.dispose();
      outerPavingNormal.dispose();
      outerPavingRoughness.dispose();
      mountainRockNormal.dispose();
      metalRoughness.dispose();
      metalNormal.dispose();
      blotterAlbedo.dispose();
      blotterNormal.dispose();
      journalOpenAlbedo.dispose();
      leadedGlassAlbedo.dispose();
      parchmentAlbedo.dispose();
      marauderMapAlbedo.dispose();
      chocolateFrogAlbedo.dispose();
      bertieBeansAlbedo.dispose();
      candleGlowSprite.dispose();
      mistSprite.dispose();
      snowSprite.dispose();
      starSprite.dispose();
      birchBarkAlbedo.dispose();
      birchBarkBump.dispose();
      birchBarkNormal.dispose();
      pineBarkAlbedo.dispose();
      pineBarkBump.dispose();
      pineBarkNormal.dispose();
      spruceNeedlesBump.dispose();
      spruceNeedlesNormal.dispose();
      contactShadow.dispose();
    },
  };
}
