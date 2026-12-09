import * as THREE from 'three';

export interface ProceduralTextureSet {
  soilAlbedo: THREE.CanvasTexture;
  soilBump: THREE.CanvasTexture;
  fernAlbedo: THREE.CanvasTexture;
  fernBump: THREE.CanvasTexture;
  mossAlbedo: THREE.CanvasTexture;
  mossBump: THREE.CanvasTexture;
  stoneAlbedo: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  tableAlbedo: THREE.CanvasTexture;
  tableRoughness: THREE.CanvasTexture;
  tableBump: THREE.CanvasTexture;
  glassCondensationNormal: THREE.CanvasTexture;
  glassCondensationRoughness: THREE.CanvasTexture;
  mistSprite: THREE.CanvasTexture;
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

/**
 * Generates a tangent-space normal map from a grayscale height canvas.
 */
function heightCanvasToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.2): HTMLCanvasElement {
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

  // 1. Soil / Forest Humus Albedo & Bump
  const [soilCanvas, soilCtx] = makeCanvas(512, 512);
  const [soilBumpCanvas, soilBumpCtx] = makeCanvas(512, 512);
  soilCtx.fillStyle = '#231a13';
  soilCtx.fillRect(0, 0, 512, 512);
  soilBumpCtx.fillStyle = '#606060';
  soilBumpCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 7200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 0.7 + rand() * 3.2;
    const v = rand();
    if (v < 0.48) {
      soilCtx.fillStyle = `rgba(${26 + Math.floor(rand() * 18)}, ${19 + Math.floor(rand() * 14)}, ${13 + Math.floor(rand() * 10)}, 0.72)`;
      soilBumpCtx.fillStyle = `rgba(${45 + Math.floor(rand() * 45)}, ${45 + Math.floor(rand() * 45)}, ${45 + Math.floor(rand() * 45)}, 0.65)`;
    } else if (v < 0.88) {
      soilCtx.fillStyle = `rgba(${56 + Math.floor(rand() * 26)}, ${42 + Math.floor(rand() * 18)}, ${28 + Math.floor(rand() * 14)}, 0.65)`;
      soilBumpCtx.fillStyle = `rgba(${148 + Math.floor(rand() * 65)}, ${148 + Math.floor(rand() * 65)}, ${148 + Math.floor(rand() * 65)}, 0.6)`;
    } else {
      soilCtx.fillStyle = `rgba(${106 + Math.floor(rand() * 35)}, ${92 + Math.floor(rand() * 28)}, ${72 + Math.floor(rand() * 24)}, 0.52)`;
      soilBumpCtx.fillStyle = '#e2e2e2';
    }
    soilCtx.beginPath();
    soilCtx.arc(x, y, r, 0, Math.PI * 2);
    soilCtx.fill();
    soilBumpCtx.beginPath();
    soilBumpCtx.arc(x, y, r, 0, Math.PI * 2);
    soilBumpCtx.fill();
  }

  // 2. Fern Frond Albedo & Vein Bump (neutral bright chlorophyll so vertex colors tint cleanly)
  const [fernCanvas, fernCtx] = makeCanvas(256, 256);
  const [fernBumpCanvas, fernBumpCtx] = makeCanvas(256, 256);
  const fernGrad = fernCtx.createLinearGradient(0, 0, 256, 0);
  fernGrad.addColorStop(0, '#96b98d');
  fernGrad.addColorStop(0.5, '#c4e0b8');
  fernGrad.addColorStop(1, '#dcf2d0');
  fernCtx.fillStyle = fernGrad;
  fernCtx.fillRect(0, 0, 256, 256);

  fernBumpCtx.fillStyle = '#7e7e7e';
  fernBumpCtx.fillRect(0, 0, 256, 256);

  fernCtx.strokeStyle = 'rgba(255, 255, 235, 0.32)';
  fernCtx.lineWidth = 2;
  fernBumpCtx.strokeStyle = '#d8d8d8';
  fernBumpCtx.lineWidth = 2.5;
  for (let y = 8; y < 256; y += 12) {
    fernCtx.beginPath();
    fernCtx.moveTo(0, y);
    fernCtx.quadraticCurveTo(128, y + 8, 256, y + 18);
    fernCtx.stroke();

    fernBumpCtx.beginPath();
    fernBumpCtx.moveTo(0, y);
    fernBumpCtx.quadraticCurveTo(128, y + 8, 256, y + 18);
    fernBumpCtx.stroke();
  }

  // 3. Moss Velvety Cushion Albedo & Bump
  const [mossCanvas, mossCtx] = makeCanvas(256, 256);
  const [mossBumpCanvas, mossBumpCtx] = makeCanvas(256, 256);
  mossCtx.fillStyle = '#97b887';
  mossCtx.fillRect(0, 0, 256, 256);
  mossBumpCtx.fillStyle = '#626262';
  mossBumpCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4800; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 0.7 + rand() * 2.1;
    const tone = rand();
    if (tone < 0.35) {
      mossCtx.fillStyle = 'rgba(110, 145, 95, 0.75)';
    } else if (tone < 0.78) {
      mossCtx.fillStyle = 'rgba(150, 192, 120, 0.72)';
    } else {
      mossCtx.fillStyle = 'rgba(205, 232, 148, 0.68)';
    }
    mossCtx.beginPath();
    mossCtx.arc(x, y, r, 0, Math.PI * 2);
    mossCtx.fill();

    const bVal = 85 + Math.floor(rand() * 165);
    mossBumpCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    mossBumpCtx.beginPath();
    mossBumpCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    mossBumpCtx.fill();
  }

  // 4. Stone Mineral Grain & Slate Veins
  const [stoneCanvas, stoneCtx] = makeCanvas(256, 256);
  const [stoneBumpCanvas, stoneBumpCtx] = makeCanvas(256, 256);
  stoneCtx.fillStyle = '#b4b8b5';
  stoneCtx.fillRect(0, 0, 256, 256);
  stoneBumpCtx.fillStyle = '#7e7e7e';
  stoneBumpCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2600; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 1 + rand() * 6;
    const h = 1 + rand() * 3;
    const g = 140 + Math.floor(rand() * 88);
    stoneCtx.fillStyle = `rgba(${g}, ${g + 2}, ${g}, 0.38)`;
    stoneCtx.fillRect(x, y, w, h);

    const b = 75 + Math.floor(rand() * 120);
    stoneBumpCtx.fillStyle = `rgba(${b}, ${b}, ${b}, 0.42)`;
    stoneBumpCtx.fillRect(x, y, w, h);
  }
  stoneCtx.strokeStyle = 'rgba(240, 244, 238, 0.28)';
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

  // 5. Driftwood Weathered Grain
  const [woodCanvas, woodCtx] = makeCanvas(256, 256);
  const [woodBumpCanvas, woodBumpCtx] = makeCanvas(256, 256);
  woodCtx.fillStyle = '#bca996';
  woodCtx.fillRect(0, 0, 256, 256);
  woodBumpCtx.fillStyle = '#808080';
  woodBumpCtx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    const shade = Math.sin(y * 0.17) * 18 + (rand() - 0.5) * 20;
    const r = Math.max(90, Math.min(235, 192 + shade));
    const g = Math.max(80, Math.min(220, 174 + shade * 0.88));
    const b = Math.max(70, Math.min(205, 152 + shade * 0.72));
    woodCtx.fillStyle = `rgb(${Math.floor(r)}, ${Math.floor(g)}, ${Math.floor(b)})`;
    woodCtx.fillRect(0, y, 256, 2);

    const bv = Math.max(25, Math.min(235, 128 + shade * 2.5));
    woodBumpCtx.fillStyle = `rgb(${Math.floor(bv)}, ${Math.floor(bv)}, ${Math.floor(bv)})`;
    woodBumpCtx.fillRect(0, y, 256, 2);
  }
  woodCtx.strokeStyle = 'rgba(70, 52, 36, 0.35)';
  woodBumpCtx.strokeStyle = '#242424';
  for (let i = 0; i < 45; i++) {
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

  // 6. Rich Oiled Walnut Workbench Texture
  const [tableCanvas, tableCtx] = makeCanvas(512, 512);
  const [tableRoughCanvas, tableRoughCtx] = makeCanvas(512, 512);
  const [tableBumpCanvas, tableBumpCtx] = makeCanvas(512, 512);
  tableCtx.fillStyle = '#312319';
  tableCtx.fillRect(0, 0, 512, 512);
  tableRoughCtx.fillStyle = '#929292';
  tableRoughCtx.fillRect(0, 0, 512, 512);
  tableBumpCtx.fillStyle = '#808080';
  tableBumpCtx.fillRect(0, 0, 512, 512);

  // Subtle plank seams + organic walnut grain
  for (let y = 0; y < 512; y += 2) {
    const plankIdx = Math.floor(y / 128);
    const plankBias = (plankIdx % 2 === 0 ? 4 : -4) + Math.sin(plankIdx * 2.1) * 3;
    const wave = Math.sin(y * 0.08 + plankIdx * 1.4) * 7 + Math.sin(y * 0.31) * 3 + (rand() - 0.5) * 5;
    const r = Math.max(22, Math.min(82, 52 + wave + plankBias));
    const g = Math.max(16, Math.min(62, 37 + wave * 0.72 + plankBias * 0.7));
    const b = Math.max(12, Math.min(48, 27 + wave * 0.55 + plankBias * 0.5));
    tableCtx.fillStyle = `rgb(${Math.floor(r)}, ${Math.floor(g)}, ${Math.floor(b)})`;
    tableCtx.fillRect(0, y, 512, 2);

    const rv = Math.max(95, Math.min(200, 142 - wave * 2.2));
    tableRoughCtx.fillStyle = `rgb(${Math.floor(rv)}, ${Math.floor(rv)}, ${Math.floor(rv)})`;
    tableRoughCtx.fillRect(0, y, 512, 2);

    const bv = Math.max(60, Math.min(200, 128 + wave * 2.0));
    tableBumpCtx.fillStyle = `rgb(${Math.floor(bv)}, ${Math.floor(bv)}, ${Math.floor(bv)})`;
    tableBumpCtx.fillRect(0, y, 512, 2);
  }
  // Plank grooves every 128px
  tableCtx.fillStyle = 'rgba(15, 10, 7, 0.55)';
  tableBumpCtx.fillStyle = '#202020';
  for (let py = 0; py < 512; py += 128) {
    tableCtx.fillRect(0, py, 512, 2);
    tableBumpCtx.fillRect(0, py, 512, 2);
  }

  // 7. Glass Condensation & Fine Droplet Bead Map (Normal + Roughness)
  const [condHeightCanvas, condHeightCtx] = makeCanvas(256, 256);
  const [condRoughCanvas, condRoughCtx] = makeCanvas(256, 256);
  // Subtle base glass mist gradient (stronger near lower glass rim, clearer toward top)
  const baseCondGrad = condRoughCtx.createLinearGradient(0, 0, 0, 256);
  baseCondGrad.addColorStop(0, '#0e0e0e');
  baseCondGrad.addColorStop(0.55, '#1e1e1e');
  baseCondGrad.addColorStop(1, '#585858');
  condRoughCtx.fillStyle = baseCondGrad;
  condRoughCtx.fillRect(0, 0, 256, 256);

  condHeightCtx.fillStyle = '#000000';
  condHeightCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 650; i++) {
    const x = rand() * 256;
    const y = Math.pow(rand(), 0.72) * 256; // more droplets toward bottom
    const r = 1.0 + rand() * 2.8;
    const g = condHeightCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.7, 'rgba(170,170,170,0.65)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    condHeightCtx.fillStyle = g;
    condHeightCtx.beginPath();
    condHeightCtx.arc(x, y, r, 0, Math.PI * 2);
    condHeightCtx.fill();

    condRoughCtx.fillStyle = 'rgba(210, 210, 210, 0.35)';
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
  shadowGrad.addColorStop(0, 'rgba(8, 10, 8, 0.65)');
  shadowGrad.addColorStop(0.55, 'rgba(8, 10, 8, 0.28)');
  shadowGrad.addColorStop(1, 'rgba(8, 10, 8, 0.0)');
  shadowCtx.fillStyle = shadowGrad;
  shadowCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  const soilAlbedo = configureTexture(soilCanvas, true, anisotropy, 3);
  const soilBump = configureTexture(soilBumpCanvas, false, anisotropy, 3);
  const fernAlbedo = configureTexture(fernCanvas, true, anisotropy, 1);
  const fernBump = configureTexture(fernBumpCanvas, false, anisotropy, 1);
  const mossAlbedo = configureTexture(mossCanvas, true, anisotropy, 2);
  const mossBump = configureTexture(mossBumpCanvas, false, anisotropy, 2);
  const stoneAlbedo = configureTexture(stoneCanvas, true, anisotropy, 2);
  const stoneBump = configureTexture(stoneBumpCanvas, false, anisotropy, 2);
  const woodAlbedo = configureTexture(woodCanvas, true, anisotropy, 2);
  const woodBump = configureTexture(woodBumpCanvas, false, anisotropy, 2);
  const tableAlbedo = configureTexture(tableCanvas, true, anisotropy, 3);
  const tableRoughness = configureTexture(tableRoughCanvas, false, anisotropy, 3);
  const tableBump = configureTexture(tableBumpCanvas, false, anisotropy, 3);
  const glassCondensationNormal = configureTexture(condNormalCanvas, false, anisotropy, 2, 1);
  const glassCondensationRoughness = configureTexture(condRoughCanvas, false, anisotropy, 2, 1);

  return {
    soilAlbedo,
    soilBump,
    fernAlbedo,
    fernBump,
    mossAlbedo,
    mossBump,
    stoneAlbedo,
    stoneBump,
    woodAlbedo,
    woodBump,
    tableAlbedo,
    tableRoughness,
    tableBump,
    glassCondensationNormal,
    glassCondensationRoughness,
    mistSprite,
    contactShadow,
    dispose: () => {
      soilAlbedo.dispose();
      soilBump.dispose();
      fernAlbedo.dispose();
      fernBump.dispose();
      mossAlbedo.dispose();
      mossBump.dispose();
      stoneAlbedo.dispose();
      stoneBump.dispose();
      woodAlbedo.dispose();
      woodBump.dispose();
      tableAlbedo.dispose();
      tableRoughness.dispose();
      tableBump.dispose();
      glassCondensationNormal.dispose();
      glassCondensationRoughness.dispose();
      mistSprite.dispose();
      contactShadow.dispose();
    },
  };
}
