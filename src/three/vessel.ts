import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildOuterWoodlandTrees } from './outerTrees';
import { BASIN_FLOOR_Y, VESSEL_OUTER_RADIUS } from './terrain';
import type { ProceduralTextureSet } from './textures';

export interface VesselAssembly {
  root: THREE.Group;
  glassDomeGroup: THREE.Group;
  glassMaterial: THREE.MeshPhysicalMaterial;
  setGlassCondensation: (mist: number, rain: number) => void;
  setGlassSheen: (sheen: number) => void;
  setInsideView: (inside: boolean) => void;
  setPixelRatio: (pixelRatio: number) => void;
  updateConservatory: (elapsed: number, windPhase: number, windSway: number, nightFactor: number) => void;
}

function normalizeForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (g !== geo) geo.dispose();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  }
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
      g.deleteAttribute(attr);
    }
  }
  return g;
}

function safeMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  if (geos.length === 1) return geos[0];
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return merged;
}

function attachPropShadow(
  parent: THREE.Group,
  textures: ProceduralTextureSet,
  x: number,
  z: number,
  radius: number,
  opacity = 0.45,
) {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, 0.005, z);
  m.renderOrder = 1;
  parent.add(m);
}

export function buildWardianVessel(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): VesselAssembly {
  const root = new THREE.Group();
  root.name = 'WardianWorld';

  // 1. Grand Oiled Walnut & Aged Oak Herbology Workbench + Flagstone Floor
  const benchW = 15.6;
  const benchD = 10.8;
  const benchH = 0.28;

  const walnutMat = new THREE.MeshStandardMaterial({
    map: textures.tableAlbedo,
    roughnessMap: textures.tableRoughness,
    normalMap: textures.tableNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });

  const benchGeo = new THREE.BoxGeometry(benchW, benchH, benchD);
  const bench = new THREE.Mesh(benchGeo, walnutMat);
  bench.position.set(0, -benchH * 0.5, 0);
  bench.receiveShadow = true;
  bench.castShadow = true;
  bench.name = 'WalnutWorkbench';
  root.add(bench);

  const ironMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1a1e1d'),
    roughness: 0.64,
    metalness: 0.58,
    envMapIntensity: 0.45,
  });

  const darkTrimWoodMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#271c13'),
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });

  // Recessed chamfered oak edge molding & heavy iron corner braces on workbench
  const trimGeos: THREE.BufferGeometry[] = [];
  const frontBackRail = new THREE.BoxGeometry(benchW + 0.14, 0.09, 0.11);
  [benchD * 0.5 + 0.02, -benchD * 0.5 - 0.02].forEach((zPos) => {
    const rail = frontBackRail.clone();
    rail.translate(0, -0.055, zPos);
    trimGeos.push(normalizeForMerge(rail));
  });
  frontBackRail.dispose();
  const sideRail = new THREE.BoxGeometry(0.11, 0.09, benchD + 0.14);
  [benchW * 0.5 + 0.02, -benchW * 0.5 - 0.02].forEach((xPos) => {
    const rail = sideRail.clone();
    rail.translate(xPos, -0.055, 0);
    trimGeos.push(normalizeForMerge(rail));
  });
  sideRail.dispose();
  const mergedBenchTrim = safeMerge(trimGeos);
  if (mergedBenchTrim) {
    const trimMesh = new THREE.Mesh(mergedBenchTrim, darkTrimWoodMat);
    trimMesh.receiveShadow = true;
    root.add(trimMesh);
  }

  const benchFrameGeos: THREE.BufferGeometry[] = [];
  const apron = new THREE.BoxGeometry(benchW - 0.5, 0.24, benchD - 0.5);
  apron.translate(0, -benchH - 0.12, 0);
  benchFrameGeos.push(normalizeForMerge(apron));

  // Corner iron brackets, stretchers & sturdy legs
  const legOffsets = [
    [-benchW * 0.44, -benchD * 0.42],
    [benchW * 0.44, -benchD * 0.42],
    [-benchW * 0.44, benchD * 0.42],
    [benchW * 0.44, benchD * 0.42],
  ];
  legOffsets.forEach(([lx, lz]) => {
    const leg = new THREE.BoxGeometry(0.24, 1.92, 0.24);
    leg.translate(lx, -benchH - 0.96, lz);
    benchFrameGeos.push(normalizeForMerge(leg));

    const footPad = new THREE.BoxGeometry(0.36, 0.1, 0.36);
    footPad.translate(lx, -2.15, lz);
    benchFrameGeos.push(normalizeForMerge(footPad));
  });
  // Lower H-stretcher tie beams
  const longStretcher = new THREE.BoxGeometry(benchW * 0.88, 0.12, 0.12);
  longStretcher.translate(0, -1.65, 0);
  benchFrameGeos.push(normalizeForMerge(longStretcher));
  [-benchW * 0.44, benchW * 0.44].forEach((lx) => {
    const sideStretcher = new THREE.BoxGeometry(0.12, 0.12, benchD * 0.84);
    sideStretcher.translate(lx, -1.65, 0);
    benchFrameGeos.push(normalizeForMerge(sideStretcher));
  });
  const mergedBenchFrame = safeMerge(benchFrameGeos);
  if (mergedBenchFrame) root.add(new THREE.Mesh(mergedBenchFrame, ironMat));

  // Greenhouse Flagstone Floor + Outer Moorland Skirt
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.conservatoryFloorAlbedo,
    bumpMap: textures.conservatoryFloorBump,
    bumpScale: 0.028,
    color: new THREE.Color('#8e9489'),
    roughness: 0.9,
    metalness: 0.04,
    envMapIntensity: 0.22,
  });
  const studioFloorGeo = new THREE.CircleGeometry(11.6, 24);
  studioFloorGeo.rotateX(-Math.PI / 2);
  const studioFloor = new THREE.Mesh(studioFloorGeo, floorMat);
  studioFloor.position.y = -2.2;
  studioFloor.receiveShadow = true;
  root.add(studioFloor);

  // Undulating Twilight Moorland / Woodland Ground with Light Frost & Snow Drifts extending to far horizon
  const outerGroundGeo = new THREE.RingGeometry(11.3, 74.0, 56, 16);
  outerGroundGeo.rotateX(-Math.PI / 2);
  const ogPos = outerGroundGeo.attributes.position as THREE.BufferAttribute;
  const ogColors = new Float32Array(ogPos.count * 3);
  const _ogColA = new THREE.Color('#18211a');
  const _ogColMoss = new THREE.Color('#232e23');
  const _ogColSnow = new THREE.Color('#9fb3be');
  const _ogTmp = new THREE.Color();

  for (let i = 0; i < ogPos.count; i++) {
    const ox = ogPos.getX(i);
    const oz = ogPos.getZ(i);
    const dist = Math.hypot(ox, oz);
    const hillWave = 0.65 + 0.55 * Math.sin(ox * 0.21) * Math.cos(oz * 0.19);
    const ridgeWave = Math.sin(ox * 0.12 + oz * 0.08) * 0.5 + 0.5;
    const hill = Math.min(
      5.2,
      Math.max(0, (dist - 12.6) * 0.12) * hillWave + Math.max(0, dist - 22) * 0.055 * ridgeWave,
    );
    ogPos.setY(i, -2.25 + hill);

    // Subtle patchy frost and light snow dusting across hollows and outer hills
    const patchNoise =
      Math.sin(ox * 0.48 + 1.1) * Math.cos(oz * 0.44 - 0.7) * 0.5 +
      Math.sin((ox + oz) * 0.25) * 0.5;
    const snowMix = THREE.MathUtils.clamp((patchNoise * 0.45 + 0.28) * THREE.MathUtils.smoothstep(dist, 11.4, 17.5), 0.08, 0.72);
    _ogTmp.copy(_ogColA).lerp(_ogColMoss, 0.4 + 0.4 * Math.sin(ox * 0.35)).lerp(_ogColSnow, snowMix);
    ogColors[i * 3] = _ogTmp.r;
    ogColors[i * 3 + 1] = _ogTmp.g;
    ogColors[i * 3 + 2] = _ogTmp.b;
  }
  outerGroundGeo.setAttribute('color', new THREE.BufferAttribute(ogColors, 3));
  outerGroundGeo.computeVertexNormals();
  const outerGroundMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });
  root.add(new THREE.Mesh(outerGroundGeo, outerGroundMat));

  // Inlaid Slate & Brass Conservatory Floor Medallion Ring around workbench
  const floorRingGeo = new THREE.RingGeometry(5.6, 5.95, 12);
  floorRingGeo.rotateX(-Math.PI / 2);
  const floorRingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6a5534'),
    roughness: 0.45,
    metalness: 0.72,
    envMapIntensity: 0.6,
  });
  const floorRing = new THREE.Mesh(floorRingGeo, floorRingMat);
  floorRing.position.y = -2.185;
  root.add(floorRing);

  attachPropShadow(root, textures, 0, 0, VESSEL_OUTER_RADIUS + 1.05, 0.62);

  // 2. Grand Octagonal Pedestal Plinth + Aged Antique Brass & Bronze Wardian Frame (5x Expanded)
  const plinthMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1d211f'),
    roughness: 0.78,
    metalness: 0.1,
    envMapIntensity: 0.4,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#866c3f'),
    roughness: 0.3,
    metalness: 0.86,
    envMapIntensity: 1.45,
  });
  const darkBronzeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#25211c'),
    roughness: 0.38,
    metalness: 0.8,
    envMapIntensity: 1.15,
  });

  const plinthGeo = new THREE.CylinderGeometry(VESSEL_OUTER_RADIUS + 0.1, VESSEL_OUTER_RADIUS + 0.19, 0.18, 8);
  plinthGeo.rotateY(Math.PI / 8);
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = 0.09;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  root.add(plinth);

  const collarGeo = new THREE.CylinderGeometry(VESSEL_OUTER_RADIUS + 0.02, VESSEL_OUTER_RADIUS + 0.06, 0.05, 8);
  collarGeo.rotateY(Math.PI / 8);
  const collar = new THREE.Mesh(collarGeo, brassMat);
  collar.position.y = 0.195;
  collar.castShadow = true;
  collar.receiveShadow = true;
  root.add(collar);

  const basinFloorGeo = new THREE.CylinderGeometry(VESSEL_OUTER_RADIUS - 0.03, VESSEL_OUTER_RADIUS - 0.03, 0.025, 8);
  basinFloorGeo.rotateY(Math.PI / 8);
  const basinFloor = new THREE.Mesh(basinFloorGeo, darkBronzeMat);
  basinFloor.position.y = BASIN_FLOOR_Y + 0.008;
  basinFloor.receiveShadow = true;
  root.add(basinFloor);

  // 3. Crystal-Clear Optical Architectural Glass (Camera-Aware Inside/Outside Fresnel)
  const glassUniforms = {
    uMoisture: { value: 0.3 },
    uInsideFade: { value: 0.0 },
    uSheen: { value: 1.0 },
  };
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e2f2eb'),
    metalness: 0.04,
    roughness: 0.03,
    transparent: true,
    opacity: isSoftwareGl ? 0.14 : 0.09,
    ior: 1.52,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.025,
    specularIntensity: 1.0,
    specularColor: new THREE.Color('#ffffff'),
    envMapIntensity: 2.6,
    bumpMap: textures.glassCondensationNormal,
    bumpScale: 0.0012,
    roughnessMap: textures.glassCondensationRoughness,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  glassMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uMoisture = glassUniforms.uMoisture;
    shader.uniforms.uInsideFade = glassUniforms.uInsideFade;
    shader.uniforms.uSheen = glassUniforms.uSheen;
    shader.vertexShader =
      `varying vec3 vGlassNormal;\nvarying vec3 vGlassViewPos;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vGlassNormal = normalize(normalMatrix * normal);
         vGlassViewPos = (modelViewMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader =
      `uniform float uMoisture;\nuniform float uInsideFade;\nuniform float uSheen;\nvarying vec3 vGlassNormal;\nvarying vec3 vGlassViewPos;\n` +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `vec3 gViewDir = normalize(-vGlassViewPos);
         float gFresnel = pow(1.0 - abs(dot(normalize(vGlassNormal), gViewDir)), 3.0);
         vec3 sodaLimeRim = vec3(0.55, 0.82, 0.70);
         gl_FragColor.rgb = mix(gl_FragColor.rgb, sodaLimeRim, gFresnel * 0.42 * uSheen);
         float baseAlpha = clamp(gl_FragColor.a + gFresnel * 0.34 * uSheen + uMoisture * 0.065, 0.04, 0.56);
         gl_FragColor.a = mix(baseAlpha, baseAlpha * 0.42, uInsideFade);
         #include <dithering_fragment>`,
      );
  };

  // 4. Grand Wardian Enclosure, Gothic Arch Tracery & Spire Finial
  const wallBottom = 0.22;
  const wallTop = 2.24;
  const wallHeight = wallTop - wallBottom;
  const sideCount = 8;
  const wallRadius = VESSEL_OUTER_RADIUS;
  const roofTopRadius = 0.62;
  const roofTopY = 4.18;

  const glassDomeGroup = new THREE.Group();
  glassDomeGroup.name = 'WardianGlassCanopy';
  root.add(glassDomeGroup);

  const lowerWallGeo = new THREE.CylinderGeometry(wallRadius, wallRadius, wallHeight, sideCount, 1, true);
  lowerWallGeo.rotateY(Math.PI / 8);
  lowerWallGeo.translate(0, wallBottom + wallHeight * 0.5, 0);

  const roofHeight = roofTopY - wallTop;
  const roofGlassGeo = new THREE.CylinderGeometry(roofTopRadius, wallRadius, roofHeight, sideCount, 1, true);
  roofGlassGeo.rotateY(Math.PI / 8);
  roofGlassGeo.translate(0, wallTop + roofHeight * 0.5, 0);

  const capGlassGeo = new THREE.CylinderGeometry(roofTopRadius * 0.96, roofTopRadius * 0.96, 0.018, sideCount);
  capGlassGeo.rotateY(Math.PI / 8);
  capGlassGeo.translate(0, roofTopY + 0.01, 0);

  const mergedGlass = safeMerge([
    normalizeForMerge(lowerWallGeo),
    normalizeForMerge(roofGlassGeo),
    normalizeForMerge(capGlassGeo),
  ]);
  if (mergedGlass) {
    const glassMesh = new THREE.Mesh(mergedGlass, glassMaterial);
    glassMesh.renderOrder = 10;
    glassDomeGroup.add(glassMesh);
  }

  const bronzeGeos: THREE.BufferGeometry[] = [];
  const brassGeos: THREE.BufferGeometry[] = [];
  const cornerVerts: THREE.Vector3[] = [];
  const topCornerVerts: THREE.Vector3[] = [];
  const midSlopeVerts: THREE.Vector3[] = [];

  for (let i = 0; i < sideCount; i++) {
    const angle = (i / sideCount) * Math.PI * 2 + Math.PI / 8;
    const vx = Math.cos(angle) * wallRadius;
    const vz = Math.sin(angle) * wallRadius;
    const tx = Math.cos(angle) * roofTopRadius;
    const tz = Math.sin(angle) * roofTopRadius;
    const eavePt = new THREE.Vector3(vx, wallTop, vz);
    const crownPt = new THREE.Vector3(tx, roofTopY, tz);
    cornerVerts.push(eavePt);
    topCornerVerts.push(crownPt);
    midSlopeVerts.push(new THREE.Vector3().lerpVectors(eavePt, crownPt, 0.48));

    // Flush corner post seated directly into brass collar (y = 0.205..wallTop)
    const postH = wallTop - (wallBottom - 0.015);
    const postGeo = new THREE.CylinderGeometry(0.024, 0.025, postH, 8);
    postGeo.translate(vx, wallBottom - 0.015 + postH * 0.5, vz);
    bronzeGeos.push(normalizeForMerge(postGeo));

    // Brass eaves collar & tiny Victorian ball finial on every corner joint
    const eaveCollar = new THREE.CylinderGeometry(0.036, 0.036, 0.048, 8);
    eaveCollar.translate(vx, wallTop, vz);
    brassGeos.push(normalizeForMerge(eaveCollar));

    const eaveBall = new THREE.SphereGeometry(0.032, 8, 6);
    eaveBall.translate(vx, wallTop + 0.042, vz);
    brassGeos.push(normalizeForMerge(eaveBall));

    const ribCurve = new THREE.LineCurve3(eavePt, crownPt);
    bronzeGeos.push(normalizeForMerge(new THREE.TubeGeometry(ribCurve, 1, 0.022, 6, false)));

    const crownKnob = new THREE.SphereGeometry(0.028, 8, 6);
    crownKnob.translate(tx, roofTopY + 0.028, tz);
    brassGeos.push(normalizeForMerge(crownKnob));
  }

  for (let i = 0; i < sideCount; i++) {
    const a = cornerVerts[i];
    const b = cornerVerts[(i + 1) % sideCount];
    brassGeos.push(normalizeForMerge(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, 0.023, 6, false)));

    // Gothic pointed-arch botanical tracery across upper face of each vertical glass panel
    const midXZ = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(a.x, wallTop - 0.42, a.z),
      new THREE.Vector3(THREE.MathUtils.lerp(a.x, midXZ.x, 0.45), wallTop - 0.1, THREE.MathUtils.lerp(a.z, midXZ.z, 0.45)),
      new THREE.Vector3(midXZ.x, wallTop - 0.025, midXZ.z),
      new THREE.Vector3(THREE.MathUtils.lerp(b.x, midXZ.x, 0.45), wallTop - 0.1, THREE.MathUtils.lerp(b.z, midXZ.z, 0.45)),
      new THREE.Vector3(b.x, wallTop - 0.42, b.z),
    ]);
    bronzeGeos.push(normalizeForMerge(new THREE.TubeGeometry(archCurve, 10, 0.009, 5, false)));

    // Mid-slope roof purlin collar bar & central slanted pane glazing muntin (100% flush with trapezoidal pane)
    const ma = midSlopeVerts[i];
    const mb = midSlopeVerts[(i + 1) % sideCount];
    bronzeGeos.push(normalizeForMerge(new THREE.TubeGeometry(new THREE.LineCurve3(ma, mb), 1, 0.011, 5, false)));

    const ta = topCornerVerts[i];
    const tb = topCornerVerts[(i + 1) % sideCount];
    const roofTopMid = new THREE.Vector3().addVectors(ta, tb).multiplyScalar(0.5);
    bronzeGeos.push(normalizeForMerge(new THREE.TubeGeometry(new THREE.LineCurve3(midXZ, roofTopMid), 1, 0.009, 5, false)));

    brassGeos.push(normalizeForMerge(new THREE.TubeGeometry(new THREE.LineCurve3(ta, tb), 1, 0.021, 6, false)));
  }

  const finialPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.16, 0.0),
    new THREE.Vector2(0.125, 0.045),
    new THREE.Vector2(0.05, 0.095),
    new THREE.Vector2(0.08, 0.165),
    new THREE.Vector2(0.032, 0.25),
    new THREE.Vector2(0.0, 0.34),
  ];
  const finialGeo = new THREE.LatheGeometry(finialPts, 16);
  finialGeo.translate(0, roofTopY + 0.018, 0);
  brassGeos.push(normalizeForMerge(finialGeo));

  const mergedBronze = safeMerge(bronzeGeos);
  if (mergedBronze) {
    const bronzeMesh = new THREE.Mesh(mergedBronze, darkBronzeMat);
    bronzeMesh.castShadow = true;
    glassDomeGroup.add(bronzeMesh);
  }

  const mergedBrass = safeMerge(brassGeos);
  if (mergedBrass) {
    const brassMesh = new THREE.Mesh(mergedBrass, brassMat);
    brassMesh.castShadow = true;
    glassDomeGroup.add(brassMesh);
  }

  // 5. Mystical Victorian / Hogwarts Botanical Conservatory (Precision-Aligned Bars & Bays)
  const stoneWallMat = new THREE.MeshStandardMaterial({
    map: textures.conservatoryStoneAlbedo,
    bumpMap: textures.conservatoryStoneBump,
    bumpScale: 0.032,
    color: new THREE.Color('#7f8479'),
    roughness: 0.92,
    metalness: 0.04,
    envMapIntensity: 0.28,
  });

  const stoneGeos: THREE.BufferGeometry[] = [];
  const ghRadius = 11.4;
  const ghSides = 12;
  const ghHalfBay = Math.PI / ghSides; // Rotate by half a bay so bay 8 sits centered cleanly at z = -R for the North Doors
  const ghApothem = ghRadius * Math.cos(ghHalfBay);

  // Shared canonical conservatory roof profile so ribs, purlin chords, muntins & glass panes match to the millimeter
  const ghRoofProfile = new THREE.CatmullRomCurve3([
    new THREE.Vector3(ghRadius - 0.04, 4.05, 0),
    new THREE.Vector3(ghRadius * 0.87, 5.55, 0),
    new THREE.Vector3(ghRadius * 0.62, 7.45, 0),
    new THREE.Vector3(ghRadius * 0.18, 9.1, 0),
  ]);
  const roofCurvePts = ghRoofProfile.getPoints(8);

  // Low ashlar stone conservatory parapet wall around perimeter (skip North Door opening via sculpted bay segments)
  const ghIronGeos: THREE.BufferGeometry[] = [];
  const lanternAmberGeos: THREE.BufferGeometry[] = [];
  const lanternBrassGeos: THREE.BufferGeometry[] = [];
  const haloPointsData: { pos: [number, number, number]; size: number; phase: number }[] = [];

  for (let i = 0; i < ghSides; i++) {
    const ang = (i / ghSides) * Math.PI * 2 + ghHalfBay;
    const nextAng = ((i + 1) / ghSides) * Math.PI * 2 + ghHalfBay;
    const midAng = (ang + nextAng) * 0.5;
    const isNorthDoorBay = i === 8; // Centered at 270 deg = -Z

    const px = Math.cos(ang) * ghRadius;
    const pz = Math.sin(ang) * ghRadius;
    const nx = Math.cos(nextAng) * ghRadius;
    const nz = Math.sin(nextAng) * ghRadius;
    const midX = (px + nx) * 0.5;
    const midZ = (pz + nz) * 0.5;
    const spanLen = Math.hypot(nx - px, nz - pz);
    const bayYaw = Math.atan2(nx - px, nz - pz);

    if (!isNorthDoorBay) {
      // Solid ashlar parapet wall segment + molded stone coping sill along each non-door bay
      const wallSeg = new THREE.BoxGeometry(0.42, 2.42, spanLen + 0.08);
      wallSeg.rotateY(bayYaw);
      wallSeg.translate(midX, -0.99, midZ);
      stoneGeos.push(normalizeForMerge(wallSeg));

      const coping = new THREE.BoxGeometry(0.5, 0.16, spanLen + 0.18);
      coping.rotateY(bayYaw);
      coping.translate(midX, 0.24, midZ);
      stoneGeos.push(normalizeForMerge(coping));
    }

    // Stepped ashlar stone buttress piers + base plinth + capital at each bay corner
    const pier = new THREE.BoxGeometry(0.68, 3.2, 0.68);
    pier.rotateY(-ang);
    pier.translate(px, -0.6, pz);
    stoneGeos.push(normalizeForMerge(pier));

    const pierBase = new THREE.BoxGeometry(0.92, 0.45, 0.92);
    pierBase.rotateY(-ang);
    pierBase.translate(px, -1.98, pz);
    stoneGeos.push(normalizeForMerge(pierBase));

    const pierCap = new THREE.BoxGeometry(0.86, 0.22, 0.86);
    pierCap.rotateY(-ang);
    pierCap.translate(px, 0.95, pz);
    stoneGeos.push(normalizeForMerge(pierCap));

    // Vertical main corner iron post (y = 0.28..4.05) + curved Gothic conservatory vault rib (y = 4.05..9.10)
    const wallRib = new THREE.LineCurve3(
      new THREE.Vector3(Math.cos(ang) * (ghRadius - 0.04), 0.28, Math.sin(ang) * (ghRadius - 0.04)),
      new THREE.Vector3(Math.cos(ang) * (ghRadius - 0.04), 4.05, Math.sin(ang) * (ghRadius - 0.04)),
    );
    ghIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(wallRib, 1, 0.105, 6, false)));

    const ribPts3D = roofCurvePts.map((pt) => new THREE.Vector3(Math.cos(ang) * pt.x, pt.y, Math.sin(ang) * pt.x));
    const ribCurve = new THREE.CatmullRomCurve3(ribPts3D);
    ghIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(ribCurve, 12, 0.105, 6, false)));

    // Precision flat-chord wall muntin bars (ending cleanly at y = 4.05 eaves ring, never poking into open air!)
    for (let m = 1; m <= 2; m++) {
      const mx = THREE.MathUtils.lerp(px, nx, m / 3) * 0.994;
      const mz = THREE.MathUtils.lerp(pz, nz, m / 3) * 0.994;
      const mBottom = isNorthDoorBay ? 2.75 : 0.31;
      const mH = 4.05 - mBottom;
      const muntin = new THREE.CylinderGeometry(0.028, 0.028, mH, 6);
      muntin.translate(mx, mBottom + mH * 0.5, mz);
      ghIronGeos.push(normalizeForMerge(muntin));
    }

    // Center glazing rib rising cleanly along each flat sloped roof facet (y = 4.05..9.10)
    const midRoofPts3D = roofCurvePts.map((pt) => {
      const ax = Math.cos(ang) * pt.x;
      const az = Math.sin(ang) * pt.x;
      const bx = Math.cos(nextAng) * pt.x;
      const bz = Math.sin(nextAng) * pt.x;
      return new THREE.Vector3((ax + bx) * 0.5, pt.y, (az + bz) * 0.5);
    });
    ghIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(midRoofPts3D), 10, 0.032, 5, false)));

    // Decorative wrought-iron oculus ring seated cleanly inside the stained-glass upper frieze chord (y = 3.40)
    const oculusTorus = new THREE.TorusGeometry(0.46, 0.034, 6, 16);
    oculusTorus.rotateY(Math.PI / 2 - midAng);
    oculusTorus.translate(midX * 0.992, 3.4, midZ * 0.992);
    ghIronGeos.push(normalizeForMerge(oculusTorus));

    // Straight flat-chord horizontal purlin bars matching flat glass wall & flat sloped roof facets with zero gaps
    [0.32, 1.5, 2.75, 4.05].forEach((py) => {
      if (isNorthDoorBay && py < 2.74) return;
      const rChord = ghRadius - 0.04;
      const bar = new THREE.LineCurve3(
        new THREE.Vector3(Math.cos(ang) * rChord, py, Math.sin(ang) * rChord),
        new THREE.Vector3(Math.cos(nextAng) * rChord, py, Math.sin(nextAng) * rChord),
      );
      ghIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(bar, 1, 0.056, 5, false)));
    });

    [0.32, 0.66, 1.0].forEach((rt) => {
      const rp = ghRoofProfile.getPoint(rt);
      const bar = new THREE.LineCurve3(
        new THREE.Vector3(Math.cos(ang) * rp.x, rp.y, Math.sin(ang) * rp.x),
        new THREE.Vector3(Math.cos(nextAng) * rp.x, rp.y, Math.sin(nextAng) * rp.x),
      );
      ghIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(bar, 1, 0.054, 5, false)));
    });

    const cupolaR = ghRadius * 0.18;
    const cupolaRingBar = new THREE.LineCurve3(
      new THREE.Vector3(Math.cos(ang) * cupolaR, 9.85, Math.sin(ang) * cupolaR),
      new THREE.Vector3(Math.cos(nextAng) * cupolaR, 9.85, Math.sin(nextAng) * cupolaR),
    );
    ghIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(cupolaRingBar, 1, 0.05, 5, false)));
  }

  // Grand Arched Oak & Iron Conservatory Double Doors in centered North Bay (z = -ghApothem)
  const doorZ = -ghApothem;
  const doorArch = new THREE.TorusGeometry(1.75, 0.24, 7, 18, Math.PI);
  doorArch.translate(0, 0.95, doorZ);
  stoneGeos.push(normalizeForMerge(doorArch));

  [-1.75, 1.75].forEach((dx) => {
    const jamb = new THREE.BoxGeometry(0.46, 3.2, 0.55);
    jamb.translate(dx, -0.6, doorZ);
    stoneGeos.push(normalizeForMerge(jamb));
  });

  const doorLeavesGeo = new THREE.BoxGeometry(3.08, 3.15, 0.18);
  doorLeavesGeo.translate(0, -0.62, doorZ + 0.04);
  const doorHeadGeo = new THREE.CylinderGeometry(1.62, 1.62, 0.18, 16, 1, false, -Math.PI / 2, Math.PI);
  doorHeadGeo.rotateX(-Math.PI / 2);
  doorHeadGeo.translate(0, 0.95, doorZ + 0.04);
  const mergedDoors = safeMerge([normalizeForMerge(doorLeavesGeo), normalizeForMerge(doorHeadGeo)]);
  if (mergedDoors) {
    const doorMesh = new THREE.Mesh(mergedDoors, darkTrimWoodMat);
    doorMesh.receiveShadow = true;
    root.add(doorMesh);
  }

  // Brass door handles, center astragal & flanking sconce lanterns
  const centerAstragal = new THREE.BoxGeometry(0.1, 3.12, 0.24);
  centerAstragal.translate(0, -0.62, doorZ + 0.06);
  ghIronGeos.push(normalizeForMerge(centerAstragal));
  [-0.22, 0.22].forEach((hx) => {
    const ringHandle = new THREE.TorusGeometry(0.11, 0.02, 6, 12);
    ringHandle.translate(hx, -0.75, doorZ + 0.18);
    lanternBrassGeos.push(normalizeForMerge(ringHandle));
  });
  [-2.25, 2.25].forEach((sx, sIdx) => {
    const bracket = new THREE.BoxGeometry(0.1, 0.1, 0.42);
    bracket.translate(sx, 0.55, doorZ + 0.28);
    ghIronGeos.push(normalizeForMerge(bracket));
    const sconceCore = new THREE.CylinderGeometry(0.14, 0.11, 0.32, 6);
    sconceCore.translate(sx, 0.76, doorZ + 0.44);
    lanternAmberGeos.push(normalizeForMerge(sconceCore));
    const sconceCap = new THREE.ConeGeometry(0.22, 0.18, 6);
    sconceCap.translate(sx, 0.99, doorZ + 0.44);
    lanternBrassGeos.push(normalizeForMerge(sconceCap));
    haloPointsData.push({ pos: [sx, 0.76, doorZ + 0.44], size: 1.55, phase: 1.2 + sIdx * 1.9 });
  });

  // Raised Cupola Lantern Apex Struts & Crown Ribs (y = 9.1..10.65)
  for (let i = 0; i < ghSides; i++) {
    const a = (i / ghSides) * Math.PI * 2 + ghHalfBay;
    const rOuter = ghRadius * 0.18;
    const strut = new THREE.CylinderGeometry(0.032, 0.032, 0.78, 5);
    strut.translate(Math.cos(a) * rOuter, 9.48, Math.sin(a) * rOuter);
    ghIronGeos.push(normalizeForMerge(strut));

    const crownRib = new THREE.LineCurve3(
      new THREE.Vector3(Math.cos(a) * rOuter, 9.85, Math.sin(a) * rOuter),
      new THREE.Vector3(0, 10.65, 0),
    );
    ghIronGeos.push(normalizeForMerge(new THREE.TubeGeometry(crownRib, 1, 0.04, 5, false)));
  }

  // 4 Hanging Wrought-Iron & Brass Greenhouse Lanterns suspended above workbench
  const lanternCoords: [number, number, number][] = [
    [-5.2, 5.1, -3.6],
    [5.2, 5.1, -3.6],
    [-5.4, 5.1, 3.8],
    [5.4, 5.1, 3.8],
  ];
  lanternCoords.forEach(([lx, ly, lz], idx) => {
    const chain = new THREE.CylinderGeometry(0.02, 0.02, 2.2, 5);
    chain.translate(lx, ly + 1.4, lz);
    ghIronGeos.push(normalizeForMerge(chain));

    const cap = new THREE.ConeGeometry(0.34, 0.28, 6);
    cap.translate(lx, ly + 0.34, lz);
    lanternBrassGeos.push(normalizeForMerge(cap));

    const base = new THREE.CylinderGeometry(0.24, 0.18, 0.1, 6);
    base.translate(lx, ly - 0.28, lz);
    lanternBrassGeos.push(normalizeForMerge(base));

    const core = new THREE.CylinderGeometry(0.2, 0.16, 0.44, 6);
    core.translate(lx, ly - 0.02, lz);
    lanternAmberGeos.push(normalizeForMerge(core));
    haloPointsData.push({ pos: [lx, ly - 0.02, lz], size: 2.35, phase: idx * 1.47 });
  });

  // 4 Floor-Standing Vintage Cast-Iron Conservatory Gas Lamps (y = -2.2..2.55)
  const floorLampAngles = [0.46, 2.68, 3.68, 5.74];
  floorLampAngles.forEach((a, idx) => {
    const lx = Math.cos(a) * 8.45;
    const lz = Math.sin(a) * 8.45;
    const ped = new THREE.CylinderGeometry(0.16, 0.26, 0.55, 8);
    ped.translate(lx, -1.92, lz);
    ghIronGeos.push(normalizeForMerge(ped));

    const post = new THREE.CylinderGeometry(0.055, 0.085, 4.2, 8);
    post.translate(lx, 0.35, lz);
    ghIronGeos.push(normalizeForMerge(post));

    const collarRing = new THREE.TorusGeometry(0.14, 0.025, 6, 12);
    collarRing.rotateX(Math.PI / 2);
    collarRing.translate(lx, 2.42, lz);
    lanternBrassGeos.push(normalizeForMerge(collarRing));

    const lampGlobe = new THREE.CylinderGeometry(0.2, 0.15, 0.44, 6);
    lampGlobe.translate(lx, 2.66, lz);
    lanternAmberGeos.push(normalizeForMerge(lampGlobe));

    const lampCap = new THREE.ConeGeometry(0.28, 0.24, 6);
    lampCap.translate(lx, 2.98, lz);
    lanternBrassGeos.push(normalizeForMerge(lampCap));
    haloPointsData.push({ pos: [lx, 2.66, lz], size: 2.25, phase: 2.8 + idx * 1.31 });
  });

  const mergedStone = safeMerge(stoneGeos);
  if (mergedStone) {
    const stoneWallMesh = new THREE.Mesh(mergedStone, stoneWallMat);
    stoneWallMesh.receiveShadow = true;
    root.add(stoneWallMesh);
  }

  const mergedGhIron = safeMerge(ghIronGeos);
  if (mergedGhIron) {
    root.add(new THREE.Mesh(mergedGhIron, ironMat));
  }

  const mergedLanternBrass = safeMerge(lanternBrassGeos);
  if (mergedLanternBrass) {
    root.add(new THREE.Mesh(mergedLanternBrass, brassMat));
  }

  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffd88e'),
    emissive: new THREE.Color('#ff9d38'),
    emissiveIntensity: 1.85,
    roughness: 0.2,
  });
  const mergedLanternGlow = safeMerge(lanternAmberGeos);
  if (mergedLanternGlow) {
    root.add(new THREE.Mesh(mergedLanternGlow, lanternGlowMat));
  }

  // Translucent Conservatory Glass Walls, Vaulted Roof Dome & Glowing Stained-Glass Upper Frieze
  const ghPaneGeo = new THREE.CylinderGeometry(ghRadius - 0.05, ghRadius - 0.05, 3.74, ghSides, 1, true);
  ghPaneGeo.rotateY(ghHalfBay);
  ghPaneGeo.translate(0, 2.18, 0);
  const ghPaneMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#2c443d'),
    roughness: 0.22,
    metalness: 0.05,
    envMapIntensity: 1.25,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  root.add(new THREE.Mesh(ghPaneGeo, ghPaneMat));

  // Vaulted upper glass roof panels matching exact roofCurvePts profile & ghHalfBay orientation
  const roofGlazePts = roofCurvePts.map((pt) => new THREE.Vector2(pt.x - 0.03, pt.y));
  const ghRoofPaneGeo = new THREE.LatheGeometry(roofGlazePts, ghSides);
  ghRoofPaneGeo.rotateY(ghHalfBay);
  const ghRoofMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#304b43'),
    roughness: 0.18,
    metalness: 0.06,
    envMapIntensity: 1.4,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  root.add(new THREE.Mesh(ghRoofPaneGeo, ghRoofMat));

  // Leaded stained-glass upper frieze neatly filling the bay band between y = 2.75 and y = 4.05 eaves
  const transomGeo = new THREE.CylinderGeometry(ghRadius - 0.075, ghRadius - 0.075, 1.3, ghSides, 1, true);
  transomGeo.rotateY(ghHalfBay);
  transomGeo.translate(0, 3.4, 0);
  const transomMat = new THREE.MeshStandardMaterial({
    map: textures.leadedGlassAlbedo,
    emissiveMap: textures.leadedGlassAlbedo,
    emissive: new THREE.Color('#e0a64b'),
    emissiveIntensity: 0.42,
    transparent: true,
    opacity: 0.62,
    roughness: 0.3,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  root.add(new THREE.Mesh(transomGeo, transomMat));

  // Sculpted Multi-Whorl Spruces, Wind-Swept Scots Pines & Sinuous Silver Birches
  const lightSnowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cbd9e2'),
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });
  const dummy = new THREE.Object3D();

  const groundOuterY = (ox: number, oz: number) => {
    const dist = Math.hypot(ox, oz);
    const hillWave = 0.65 + 0.55 * Math.sin(ox * 0.21) * Math.cos(oz * 0.19);
    const ridgeWave = Math.sin(ox * 0.12 + oz * 0.08) * 0.5 + 0.5;
    return (
      -2.25 +
      Math.min(
        5.2,
        Math.max(0, (dist - 12.6) * 0.12) * hillWave + Math.max(0, dist - 22) * 0.055 * ridgeWave,
      )
    );
  };

  const outerTrees = buildOuterWoodlandTrees(textures, groundOuterY);
  root.add(outerTrees.group);

  // Outer Forest Mossy Boulders with Light Snow Caps + Exterior Sill Dusting along Conservatory Buttresses
  const outerRockGeo = new THREE.DodecahedronGeometry(1.1, 1);
  const outerRockMesh = new THREE.InstancedMesh(outerRockGeo, stoneWallMat, 24);
  const outerRockSnowMesh = new THREE.InstancedMesh(outerRockGeo, lightSnowMat, 24);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + 0.15;
    const r = 13.1 + (i % 3) * 1.95;
    const rx = Math.cos(a) * r;
    const rz = Math.sin(a) * r;
    const ry = groundOuterY(rx, rz);
    const sx = 0.78 + (i % 4) * 0.32;
    const sy = 0.52 + (i % 3) * 0.24;
    dummy.position.set(rx, ry + sy * 0.35, rz);
    dummy.rotation.set(i * 0.5, i * 1.1, 0);
    dummy.scale.set(sx, sy, sx * 0.9);
    dummy.updateMatrix();
    outerRockMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(rx, ry + sy * 0.55, rz);
    dummy.scale.set(sx * 0.86, sy * 0.54, sx * 0.78);
    dummy.updateMatrix();
    outerRockSnowMesh.setMatrixAt(i, dummy.matrix);
  }
  outerRockMesh.instanceMatrix.needsUpdate = true;
  outerRockMesh.computeBoundingSphere();
  outerRockSnowMesh.instanceMatrix.needsUpdate = true;
  outerRockSnowMesh.computeBoundingSphere();
  root.add(outerRockMesh);
  root.add(outerRockSnowMesh);

  // Delicate snow dusting perched atop exterior stone buttress capitals
  const sillSnowGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < ghSides; i++) {
    const ang = (i / ghSides) * Math.PI * 2;
    const px = Math.cos(ang) * (ghRadius + 0.16);
    const pz = Math.sin(ang) * (ghRadius + 0.16);
    const capSnow = new THREE.BoxGeometry(0.76, 0.08, 0.76);
    capSnow.rotateY(-ang);
    capSnow.translate(px, 1.07, pz);
    sillSnowGeos.push(normalizeForMerge(capSnow));
  }
  const mergedSillSnow = safeMerge(sillSnowGeos);
  if (mergedSillSnow) {
    root.add(new THREE.Mesh(mergedSillSnow, lightSnowMat));
  }

  // 4 Vintage Cast-Iron Garden Path Lantern Posts outside the glasshouse walls
  const gardenLampAngles = [0.22, 1.85, 3.35, 5.15];
  const gardenIronGeos: THREE.BufferGeometry[] = [];
  const gardenGlowGeos: THREE.BufferGeometry[] = [];
  const gardenBrassGeos: THREE.BufferGeometry[] = [];
  gardenLampAngles.forEach((a, idx) => {
    const lx = Math.cos(a) * 13.6;
    const lz = Math.sin(a) * 13.6;
    const ly = groundOuterY(lx, lz);
    const post = new THREE.CylinderGeometry(0.06, 0.11, 3.6, 7);
    post.translate(lx, ly + 1.75, lz);
    gardenIronGeos.push(normalizeForMerge(post));

    const globe = new THREE.CylinderGeometry(0.18, 0.14, 0.38, 6);
    globe.translate(lx, ly + 3.68, lz);
    gardenGlowGeos.push(normalizeForMerge(globe));

    const cap = new THREE.ConeGeometry(0.28, 0.24, 6);
    cap.translate(lx, ly + 3.96, lz);
    gardenBrassGeos.push(normalizeForMerge(cap));
    haloPointsData.push({ pos: [lx, ly + 3.68, lz], size: 2.15, phase: 4.1 + idx * 1.15 });
  });
  const mergedGardenIron = safeMerge(gardenIronGeos);
  if (mergedGardenIron) root.add(new THREE.Mesh(mergedGardenIron, ironMat));
  const mergedGardenGlow = safeMerge(gardenGlowGeos);
  if (mergedGardenGlow) root.add(new THREE.Mesh(mergedGardenGlow, lanternGlowMat));
  const mergedGardenBrass = safeMerge(gardenBrassGeos);
  if (mergedGardenBrass) root.add(new THREE.Mesh(mergedGardenBrass, brassMat));

  // Climbing Conservatory Ivy Leaves along Stone Buttress Piers & Arches (aligned to ghHalfBay!)
  const ivyGeo = new THREE.CircleGeometry(0.22, 5);
  const ivyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#264724'),
    roughness: 0.74,
    envMapIntensity: 0.32,
    side: THREE.DoubleSide,
  });
  const ivyCount = 264;
  const ivyMesh = new THREE.InstancedMesh(ivyGeo, ivyMat, ivyCount);
  const colTmp = new THREE.Color();
  const ivyPalette = ['#1f3e1e', '#2d5228', '#385d2d', '#1c351a'];
  for (let i = 0; i < ivyCount; i++) {
    const pillar = i % ghSides;
    const step = Math.floor(i / ghSides);
    const a = (pillar / ghSides) * Math.PI * 2 + ghHalfBay + Math.sin(step * 1.1) * 0.035;
    const y = -1.6 + step * 0.36;
    const r = ghRadius - 0.36 - Math.max(0, y - 1.5) * 0.08;
    dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    dummy.rotation.set(step * 0.7, -a + Math.PI / 2, step * 0.9);
    dummy.scale.setScalar(0.65 + (i % 4) * 0.22);
    dummy.updateMatrix();
    ivyMesh.setMatrixAt(i, dummy.matrix);
    colTmp.set(ivyPalette[i % ivyPalette.length]);
    ivyMesh.setColorAt(i, colTmp);
  }
  ivyMesh.instanceMatrix.needsUpdate = true;
  if (ivyMesh.instanceColor) ivyMesh.instanceColor.needsUpdate = true;
  ivyMesh.computeBoundingSphere();
  root.add(ivyMesh);

  // Corner Conservatory Potted Trees, Grounded Multi-Tier Specimen Racks, Cloches & Hanging Baskets
  const terraMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#7a4530'),
    roughness: 0.86,
    envMapIntensity: 0.32,
  });
  const ghPotGeos: THREE.BufferGeometry[] = [];
  const ghFoliageGeos: THREE.BufferGeometry[] = [];
  const shelfWoodGeos: THREE.BufferGeometry[] = [];
  const rackIronGeos: THREE.BufferGeometry[] = [];
  const clocheGlassGeos: THREE.BufferGeometry[] = [];

  const potAngles = [0.65, 1.35, 2.45, 3.75, 4.95, 5.65];
  potAngles.forEach((a, idx) => {
    const px = Math.cos(a) * 9.15;
    const pz = Math.sin(a) * 9.15;
    const pot = new THREE.CylinderGeometry(0.55, 0.38, 0.95, 10);
    pot.translate(px, -1.72, pz);
    ghPotGeos.push(normalizeForMerge(pot));

    for (let f = 0; f < 5; f++) {
      const fa = f * 1.25 + idx;
      const frond = new THREE.ConeGeometry(0.45, 1.85, 5);
      frond.rotateX(0.55 + (f % 2) * 0.25);
      frond.rotateY(fa);
      frond.translate(px + Math.cos(fa) * 0.22, -0.55, pz + Math.sin(fa) * 0.22);
      ghFoliageGeos.push(normalizeForMerge(frond));
    }
  });

  // 4 Tall Multi-Tiered Grounded Timber Specimen Racks along conservatory perimeter (y = -2.2..1.75)
  const rackBays = [Math.PI * 0.82, Math.PI * 1.12, Math.PI * 1.88, Math.PI * 0.14];
  rackBays.forEach((ang, rIdx) => {
    const rx = Math.cos(ang) * 9.85;
    const rz = Math.sin(ang) * 9.85;
    const yaw = -ang + Math.PI / 2;
    const tx = Math.cos(yaw);
    const tz = -Math.sin(yaw);

    // Two tall vertical posts anchored flush on stone floor (y = -2.2)
    [-1.12, 1.12].forEach((sideOffset) => {
      const post = new THREE.BoxGeometry(0.11, 3.95, 0.11);
      post.rotateY(yaw);
      post.translate(rx + tx * sideOffset, -0.22, rz + tz * sideOffset);
      shelfWoodGeos.push(normalizeForMerge(post));
    });

    // Three shelf tiers populated with terracotta pots, glowing bell-jar cloches & foliage
    [-1.15, 0.1, 1.35].forEach((shelfY, tierIdx) => {
      const plank = new THREE.BoxGeometry(2.5, 0.1, 0.88);
      plank.rotateY(yaw);
      plank.translate(rx, shelfY, rz);
      shelfWoodGeos.push(normalizeForMerge(plank));

      for (let p = -1; p <= 1; p++) {
        const px = rx + tx * p * 0.72;
        const pz = rz + tz * p * 0.72;
        const smallPot = new THREE.CylinderGeometry(0.17, 0.12, 0.28, 9);
        smallPot.translate(px, shelfY + 0.19, pz);
        ghPotGeos.push(normalizeForMerge(smallPot));

        const sprout = new THREE.DodecahedronGeometry(0.18 + ((rIdx + p + tierIdx) % 2) * 0.05, 1);
        sprout.scale(1, 0.9, 1);
        sprout.translate(px, shelfY + 0.42, pz);
        ghFoliageGeos.push(normalizeForMerge(sprout));

        // Add protective glass bell-jar cloche over selected shelf specimens
        if ((rIdx + tierIdx + p) % 3 === 0) {
          const dome = new THREE.CylinderGeometry(0.24, 0.24, 0.42, 10, 1, true);
          dome.translate(px, shelfY + 0.26, pz);
          clocheGlassGeos.push(normalizeForMerge(dome));
        }
      }
    });
  });

  // 3 Hanging Fern Baskets + 2 Suspended Glass Terrarium Orbs from vault ribs
  const basketCoords: [number, number, number][] = [
    [-4.3, 4.35, -5.2],
    [4.3, 4.35, -5.2],
    [0.0, 5.15, -6.4],
  ];
  basketCoords.forEach(([bx, by, bz]) => {
    const chain = new THREE.CylinderGeometry(0.018, 0.018, 2.6, 5);
    chain.translate(bx, by + 1.35, bz);
    rackIronGeos.push(normalizeForMerge(chain));

    const bowl = new THREE.ConeGeometry(0.5, 0.42, 8);
    bowl.rotateX(Math.PI);
    bowl.translate(bx, by - 0.1, bz);
    ghPotGeos.push(normalizeForMerge(bowl));

    for (let k = 0; k < 6; k++) {
      const ka = (k / 6) * Math.PI * 2;
      const droop = new THREE.ConeGeometry(0.2, 1.05, 5);
      droop.rotateX(2.1);
      droop.rotateY(ka);
      droop.translate(bx + Math.cos(ka) * 0.36, by - 0.25, bz + Math.sin(ka) * 0.36);
      ghFoliageGeos.push(normalizeForMerge(droop));
    }
  });

  const orbCoords: [number, number, number][] = [
    [-2.4, 4.75, -4.1],
    [2.4, 4.75, -4.1],
  ];
  orbCoords.forEach(([ox, oy, oz]) => {
    const chain = new THREE.CylinderGeometry(0.015, 0.015, 2.4, 5);
    chain.translate(ox, oy + 1.4, oz);
    rackIronGeos.push(normalizeForMerge(chain));

    const orb = new THREE.SphereGeometry(0.38, 12, 10);
    orb.translate(ox, oy, oz);
    clocheGlassGeos.push(normalizeForMerge(orb));

    const miniFern = new THREE.DodecahedronGeometry(0.18, 1);
    miniFern.translate(ox, oy - 0.1, oz);
    ghFoliageGeos.push(normalizeForMerge(miniFern));
  });

  const mergedShelves = safeMerge(shelfWoodGeos);
  if (mergedShelves) root.add(new THREE.Mesh(mergedShelves, walnutMat));
  const mergedBasketChains = safeMerge(rackIronGeos);
  if (mergedBasketChains) root.add(new THREE.Mesh(mergedBasketChains, ironMat));
  const mergedGhPots = safeMerge(ghPotGeos);
  if (mergedGhPots) root.add(new THREE.Mesh(mergedGhPots, terraMat));
  const mergedGhFoliage = safeMerge(ghFoliageGeos);
  if (mergedGhFoliage) root.add(new THREE.Mesh(mergedGhFoliage, ivyMat));

  const clocheGlassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d8f0e7'),
    roughness: 0.08,
    metalness: 0.02,
    transparent: true,
    opacity: 0.26,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const mergedCloches = safeMerge(clocheGlassGeos);
  if (mergedCloches) {
    const cm = new THREE.Mesh(mergedCloches, clocheGlassMat);
    cm.renderOrder = 8;
    root.add(cm);
  }

  // 6. GPU-Animated Floating Enchanted Hogwarts Beeswax Candles & Dual Flame Cores (Zero CPU Loop)
  const CANDLE_COUNT = 44;
  const candleUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0.35 },
  };
  const candleProfile = [
    new THREE.Vector2(0.0, -0.2),
    new THREE.Vector2(0.045, -0.2),
    new THREE.Vector2(0.043, -0.02),
    new THREE.Vector2(0.039, 0.14),
    new THREE.Vector2(0.045, 0.17), // melted wax drip collar
    new THREE.Vector2(0.035, 0.19),
    new THREE.Vector2(0.012, 0.185),
    new THREE.Vector2(0.005, 0.22), // recessed wick tip
    new THREE.Vector2(0.0, 0.22),
  ];
  const candleWaxGeo = new THREE.LatheGeometry(candleProfile, 10);
  const candleWaxMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#efe4ca'),
    roughness: 0.58,
    emissive: new THREE.Color('#8a521d'),
    emissiveIntensity: 0.36,
  });
  candleWaxMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = candleUniforms.uTime;
    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           vec3 cOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
           float cPhase = cOrigin.x * 1.13 + cOrigin.z * 0.91;
           transformed.y += sin(uTime * 1.05 + cPhase) * 0.17;
           transformed.x += cos(uTime * 0.62 + cPhase) * 0.045;
         #endif`,
      );
  };
  const candlesMesh = new THREE.InstancedMesh(candleWaxGeo, candleWaxMat, CANDLE_COUNT);
  candlesMesh.frustumCulled = false;

  // Sculpted glowing teardrop inner flame core
  const flameCorePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.024, 0.026),
    new THREE.Vector2(0.022, 0.064),
    new THREE.Vector2(0.01, 0.105),
    new THREE.Vector2(0.0, 0.14),
  ];
  const flameCoreGeo = new THREE.LatheGeometry(flameCorePts, 8);
  const flameCoreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fff5c0'),
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  flameCoreMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = candleUniforms.uTime;
    shader.uniforms.uNight = candleUniforms.uNight;
    shader.vertexShader =
      `uniform float uTime;\nuniform float uNight;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           vec3 cOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
           float cPhase = cOrigin.x * 1.13 + cOrigin.z * 0.91;
           float flick = 0.88 + sin(uTime * 11.5 + cPhase * 3.7) * 0.14;
           transformed.y *= flick * (0.9 + uNight * 0.25);
           transformed.x += sin(uTime * 6.2 + cPhase * 2.3) * 0.006 * (transformed.y * 8.0);
           transformed.y += sin(uTime * 1.05 + cPhase) * 0.17;
           transformed.x += cos(uTime * 0.62 + cPhase) * 0.045;
         #endif`,
      );
  };
  const flameCoreMesh = new THREE.InstancedMesh(flameCoreGeo, flameCoreMat, CANDLE_COUNT);
  flameCoreMesh.frustumCulled = false;
  flameCoreMesh.renderOrder = 11;

  // Outer warm amber halo cross-billboard around every candle flame
  const flameA = new THREE.PlaneGeometry(0.46, 0.46);
  const flameB = new THREE.PlaneGeometry(0.46, 0.46);
  flameB.rotateY(Math.PI / 2);
  const flameGeo = safeMerge([normalizeForMerge(flameA), normalizeForMerge(flameB)]) ?? new THREE.PlaneGeometry(0.46, 0.46);
  const flameMat = new THREE.MeshBasicMaterial({
    map: textures.candleGlowSprite,
    color: new THREE.Color('#ffc46e'),
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  flameMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = candleUniforms.uTime;
    shader.uniforms.uNight = candleUniforms.uNight;
    shader.vertexShader =
      `uniform float uTime;\nuniform float uNight;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           vec3 cOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
           float cPhase = cOrigin.x * 1.13 + cOrigin.z * 0.91;
           float flicker = (0.88 + sin(uTime * 9.0 + cPhase * 3.1) * 0.15) * (0.76 + uNight * 0.56);
           transformed *= flicker;
           transformed.y += sin(uTime * 1.05 + cPhase) * 0.17;
           transformed.x += cos(uTime * 0.62 + cPhase) * 0.045;
         #endif`,
      );
  };
  const flamesMesh = new THREE.InstancedMesh(flameGeo, flameMat, CANDLE_COUNT);
  flamesMesh.frustumCulled = false;
  flamesMesh.renderOrder = 11;

  for (let i = 0; i < CANDLE_COUNT; i++) {
    const ring = i % 2;
    const a = (i / CANDLE_COUNT) * Math.PI * 2 + ring * 0.42 + (i % 5) * 0.14;
    const r = ring === 0 ? 4.35 + (i % 4) * 0.82 : 6.75 + (i % 4) * 0.72;
    const y = 3.05 + ((i * 7) % 11) * 0.44;
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    const scale = 0.78 + (i % 4) * 0.16;

    dummy.position.set(cx, y, cz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    candlesMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(cx, y + 0.215 * scale, cz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    flameCoreMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(cx, y + 0.285 * scale, cz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    flamesMesh.setMatrixAt(i, dummy.matrix);
  }
  candlesMesh.instanceMatrix.needsUpdate = true;
  flameCoreMesh.instanceMatrix.needsUpdate = true;
  flamesMesh.instanceMatrix.needsUpdate = true;

  // 7. Rich Master Botanist Workbench Props (Left & Right of 3.25-Radius Case)
  // 7A-pre. Forest-Green Bridle Leather Botanist Blotter Mat under Left Workstation
  const blotterGeo = new THREE.BoxGeometry(2.75, 0.014, 2.45);
  blotterGeo.rotateY(0.08);
  const blotterMat = new THREE.MeshStandardMaterial({
    map: textures.blotterAlbedo,
    normalMap: textures.blotterNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.15,
  });
  const blotterMesh = new THREE.Mesh(blotterGeo, blotterMat);
  blotterMesh.position.set(-4.65, 0.007, -0.35);
  blotterMesh.receiveShadow = true;
  root.add(blotterMesh);

  // 7A-lamp. Articulated Brass & Emerald Cased-Glass Banker's Herbology Lamp at (-5.55, 0, -2.02)
  const lampPos = new THREE.Vector3(-5.55, 0, -2.02);
  attachPropShadow(root, textures, lampPos.x, lampPos.z, 0.42, 0.45);
  const benchBrassGeos: THREE.BufferGeometry[] = [];

  const lampBasePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.22, 0.045),
    new THREE.Vector2(0.14, 0.09),
    new THREE.Vector2(0.06, 0.14),
    new THREE.Vector2(0.0, 0.15),
  ];
  const lampBaseGeo = new THREE.LatheGeometry(lampBasePts, 18);
  lampBaseGeo.translate(lampPos.x, 0, lampPos.z);
  benchBrassGeos.push(normalizeForMerge(lampBaseGeo));

  const lampNeckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(lampPos.x, 0.14, lampPos.z),
    new THREE.Vector3(lampPos.x - 0.06, 0.62, lampPos.z - 0.05),
    new THREE.Vector3(lampPos.x + 0.16, 0.92, lampPos.z + 0.14),
    new THREE.Vector3(lampPos.x + 0.34, 0.84, lampPos.z + 0.28),
  ]);
  benchBrassGeos.push(normalizeForMerge(new THREE.TubeGeometry(lampNeckCurve, 14, 0.022, 7, false)));

  const shadeGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.42, 12, 1, false, 0, Math.PI * 1.15);
  shadeGeo.rotateZ(Math.PI / 2);
  shadeGeo.rotateY(0.68);
  shadeGeo.translate(lampPos.x + 0.36, 0.82, lampPos.z + 0.3);
  const emeraldShadeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#195a3d'),
    emissive: new THREE.Color('#1b6d41'),
    emissiveIntensity: 0.42,
    roughness: 0.14,
    clearcoat: 1.0,
    side: THREE.DoubleSide,
    envMapIntensity: 1.1,
  });
  const shadeMesh = new THREE.Mesh(shadeGeo, emeraldShadeMat);
  shadeMesh.castShadow = true;
  root.add(shadeMesh);

  const bulbGeo = new THREE.SphereGeometry(0.07, 10, 8);
  bulbGeo.translate(lampPos.x + 0.36, 0.78, lampPos.z + 0.3);
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffe5aa'),
    emissive: new THREE.Color('#ffb854'),
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  root.add(new THREE.Mesh(bulbGeo, lampBulbMat));

  const deskLampLight = new THREE.PointLight('#ffbe6b', 0.85, 4.4, 1.8);
  deskLampLight.position.set(lampPos.x + 0.42, 0.68, lampPos.z + 0.36);
  root.add(deskLampLight);

  // 7A. Emerald-Glass & Aged Brass Plant Mister at (-4.45, 0, 1.35)
  const misterPos = new THREE.Vector3(-4.45, 0, 1.35);
  attachPropShadow(root, textures, misterPos.x, misterPos.z, 0.45, 0.46);
  const bottlePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.16, 0.0),
    new THREE.Vector2(0.22, 0.05),
    new THREE.Vector2(0.23, 0.23),
    new THREE.Vector2(0.18, 0.4),
    new THREE.Vector2(0.08, 0.48),
    new THREE.Vector2(0.08, 0.54),
  ];
  const bottleGeo = new THREE.LatheGeometry(bottlePts, 18);
  bottleGeo.translate(misterPos.x, 0, misterPos.z);
  const bottleMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#214d3b'),
    roughness: 0.07,
    metalness: 0.04,
    transparent: true,
    opacity: 0.82,
    clearcoat: 1.0,
    envMapIntensity: 2.0,
  });
  const bottleMesh = new THREE.Mesh(bottleGeo, bottleMat);
  bottleMesh.castShadow = true;
  root.add(bottleMesh);

  const pumpPts = [
    new THREE.Vector2(0.0, 0.53),
    new THREE.Vector2(0.095, 0.53),
    new THREE.Vector2(0.095, 0.6),
    new THREE.Vector2(0.055, 0.64),
    new THREE.Vector2(0.06, 0.72),
    new THREE.Vector2(0.0, 0.73),
  ];
  const pumpGeo = new THREE.LatheGeometry(pumpPts, 14);
  pumpGeo.translate(misterPos.x, 0, misterPos.z);
  benchBrassGeos.push(normalizeForMerge(pumpGeo));
  const nozzleGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(misterPos.x, 0.67, misterPos.z),
      new THREE.Vector3(misterPos.x + 0.15, 0.69, misterPos.z - 0.05),
      new THREE.Vector3(misterPos.x + 0.23, 0.66, misterPos.z - 0.08),
    ]),
    8,
    0.016,
    6,
    false,
  );
  benchBrassGeos.push(normalizeForMerge(nozzleGeo));

  // 7B. Stack of 3 Leather Herbology Grimoires + Open Botanical Field Journal
  attachPropShadow(root, textures, -5.05, -0.78, 0.72, 0.45);
  const pageMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cfc09e'),
    roughness: 0.9,
    envMapIntensity: 0.2,
  });
  const bookSpecs = [
    { y: 0.06, w: 0.82, h: 0.1, d: 0.62, rot: 0.18, col: '#4a201d' },
    { y: 0.155, w: 0.74, h: 0.09, d: 0.56, rot: 0.34, col: '#1f3b28' },
    { y: 0.24, w: 0.66, h: 0.08, d: 0.5, rot: 0.05, col: '#283148' },
  ];
  const pageGeos: THREE.BufferGeometry[] = [];
  bookSpecs.forEach((b) => {
    const coverGeo = new THREE.BoxGeometry(b.w, b.h, b.d);
    coverGeo.rotateY(b.rot);
    coverGeo.translate(-5.05, b.y, -0.78);
    const coverMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(b.col),
      roughness: 0.82,
      envMapIntensity: 0.25,
    });
    const m = new THREE.Mesh(coverGeo, coverMat);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);

    const pages = new THREE.BoxGeometry(b.w * 0.94, b.h * 0.72, b.d * 0.94);
    pages.rotateY(b.rot);
    pages.translate(-5.02, b.y, -0.76);
    pageGeos.push(normalizeForMerge(pages));
  });
  const mergedPages = safeMerge(pageGeos);
  if (mergedPages) root.add(new THREE.Mesh(mergedPages, pageMat));

  // Open Botanical Field Journal + Inkwell & Brass Dip Pen at (-4.38, 0.015, -1.25)
  const jPos = new THREE.Vector3(-4.38, 0.016, -1.25);
  const jCover = new THREE.BoxGeometry(0.86, 0.02, 0.56);
  jCover.rotateY(-0.28);
  jCover.translate(jPos.x, jPos.y, jPos.z);
  const jCoverMat = new THREE.MeshStandardMaterial({ color: '#332519', roughness: 0.85, envMapIntensity: 0.2 });
  root.add(new THREE.Mesh(jCover, jCoverMat));

  const jSpreadGeo = new THREE.BoxGeometry(0.8, 0.024, 0.5);
  jSpreadGeo.rotateY(-0.28);
  jSpreadGeo.translate(jPos.x, jPos.y + 0.016, jPos.z);
  const jSpreadMat = new THREE.MeshStandardMaterial({
    map: textures.journalOpenAlbedo,
    roughness: 0.92,
    envMapIntensity: 0.16,
  });
  root.add(new THREE.Mesh(jSpreadGeo, jSpreadMat));

  const inkWell = new THREE.CylinderGeometry(0.05, 0.065, 0.085, 10);
  inkWell.translate(-3.82, 0.055, -1.16);
  root.add(new THREE.Mesh(inkWell, ironMat));
  const dipPen = new THREE.CylinderGeometry(0.008, 0.004, 0.28, 6);
  dipPen.rotateZ(0.42);
  dipPen.rotateY(0.3);
  dipPen.translate(-3.8, 0.16, -1.15);
  benchBrassGeos.push(normalizeForMerge(dipPen));

  // 7C. Botanical Parchment Scroll with Wooden Dowels & Brass Magnifying Loupe at (-4.18, 0.018, 0.28)
  const scrollGeo = new THREE.PlaneGeometry(0.74, 0.56);
  scrollGeo.rotateX(-Math.PI / 2);
  scrollGeo.rotateY(0.24);
  const scrollMat = new THREE.MeshStandardMaterial({
    map: textures.parchmentAlbedo,
    roughness: 0.9,
    envMapIntensity: 0.2,
  });
  const scrollMesh = new THREE.Mesh(scrollGeo, scrollMat);
  scrollMesh.position.set(-4.18, 0.018, 0.28);
  scrollMesh.receiveShadow = true;
  root.add(scrollMesh);

  const dowelGeos: THREE.BufferGeometry[] = [];
  [-0.36, 0.36].forEach((dx) => {
    const dowel = new THREE.CylinderGeometry(0.022, 0.022, 0.64, 8);
    dowel.rotateX(Math.PI / 2);
    dowel.rotateY(0.24);
    dowel.translate(-4.18 + Math.cos(-0.24) * dx, 0.03, 0.28 + Math.sin(-0.24) * dx);
    dowelGeos.push(normalizeForMerge(dowel));
  });
  const mergedDowels = safeMerge(dowelGeos);
  if (mergedDowels) {
    const dm = new THREE.Mesh(mergedDowels, walnutMat);
    dm.castShadow = true;
    root.add(dm);
  }

  const loupeRing = new THREE.TorusGeometry(0.085, 0.012, 8, 18);
  loupeRing.rotateX(Math.PI / 2);
  loupeRing.translate(-3.92, 0.03, 0.68);
  benchBrassGeos.push(normalizeForMerge(loupeRing));
  const loupeHandle = new THREE.CylinderGeometry(0.012, 0.014, 0.18, 8);
  loupeHandle.rotateZ(Math.PI / 2);
  loupeHandle.rotateY(-0.5);
  loupeHandle.translate(-3.8, 0.028, 0.75);
  benchBrassGeos.push(normalizeForMerge(loupeHandle));

  // 7D. Glowing Apothecary Potion Vials with Cork Stoppers at (-5.35, 0, 0.55)
  const corkGeos: THREE.BufferGeometry[] = [];
  const vialSpecs = [
    { x: -5.38, z: 0.42, col: '#2fb888', h: 0.34 },
    { x: -5.18, z: 0.68, col: '#e2983b', h: 0.28 },
    { x: -5.48, z: 0.82, col: '#7c6ae6', h: 0.31 },
  ];
  vialSpecs.forEach((v) => {
    attachPropShadow(root, textures, v.x, v.z, 0.16, 0.36);
    const vialBody = new THREE.CylinderGeometry(0.055, 0.068, v.h, 12);
    const vialMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(v.col),
      emissive: new THREE.Color(v.col),
      emissiveIntensity: 0.48,
      roughness: 0.18,
      metalness: 0.08,
      transparent: true,
      opacity: 0.85,
    });
    const vm = new THREE.Mesh(vialBody, vialMat);
    vm.position.set(v.x, v.h * 0.5 + 0.014, v.z);
    vm.castShadow = true;
    root.add(vm);

    const cork = new THREE.CylinderGeometry(0.036, 0.028, 0.065, 8);
    cork.translate(v.x, v.h + 0.038, v.z);
    corkGeos.push(normalizeForMerge(cork));
  });
  const mergedCorks = safeMerge(corkGeos);
  if (mergedCorks) root.add(new THREE.Mesh(mergedCorks, terraMat));

  // Stone Mortar & Pestle at (-3.85, 0, -1.88)
  attachPropShadow(root, textures, -3.85, -1.88, 0.32, 0.4);
  const mortarGeo = new THREE.CylinderGeometry(0.2, 0.14, 0.2, 14);
  mortarGeo.translate(-3.85, 0.1, -1.88);
  const pestleGeo = new THREE.CylinderGeometry(0.03, 0.048, 0.28, 10);
  pestleGeo.rotateZ(0.68);
  pestleGeo.translate(-3.78, 0.2, -1.86);
  const mergedMortar = safeMerge([normalizeForMerge(mortarGeo), normalizeForMerge(pestleGeo)]);
  if (mergedMortar) {
    const mm = new THREE.Mesh(mergedMortar, stoneWallMat);
    mm.castShadow = true;
    root.add(mm);
  }

  // 7E. Right Side: Brass Watering Can + Hand-Blown Bell-Jar Cloche + Dish + Seedling Flat
  const canPos = new THREE.Vector3(4.78, 0, -0.58);
  attachPropShadow(root, textures, canPos.x, canPos.z, 0.52, 0.45);
  const canBody = new THREE.CylinderGeometry(0.22, 0.27, 0.46, 16);
  canBody.translate(canPos.x, 0.23, canPos.z);
  benchBrassGeos.push(normalizeForMerge(canBody));

  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(canPos.x - 0.2, 0.09, canPos.z + 0.05),
    new THREE.Vector3(canPos.x - 0.44, 0.26, canPos.z + 0.12),
    new THREE.Vector3(canPos.x - 0.58, 0.42, canPos.z + 0.16),
  ]);
  benchBrassGeos.push(normalizeForMerge(new THREE.TubeGeometry(spoutCurve, 10, 0.025, 8, false)));

  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(canPos.x + 0.18, 0.42, canPos.z - 0.04),
    new THREE.Vector3(canPos.x + 0.42, 0.44, canPos.z - 0.1),
    new THREE.Vector3(canPos.x + 0.4, 0.18, canPos.z - 0.08),
    new THREE.Vector3(canPos.x + 0.24, 0.1, canPos.z - 0.05),
  ]);
  benchBrassGeos.push(normalizeForMerge(new THREE.TubeGeometry(handleCurve, 12, 0.018, 6, false)));

  // Hand-Blown Glass Bell-Jar Cloche at (4.15, 0, -1.95) housing a glowing crystal fern
  const clochePos = new THREE.Vector3(4.15, 0, -1.95);
  attachPropShadow(root, textures, clochePos.x, clochePos.z, 0.42, 0.45);
  const clocheBase = new THREE.CylinderGeometry(0.32, 0.34, 0.07, 16);
  clocheBase.translate(clochePos.x, 0.035, clochePos.z);
  const cbMesh = new THREE.Mesh(clocheBase, darkTrimWoodMat);
  cbMesh.castShadow = true;
  root.add(cbMesh);

  const clocheSpecimen = new THREE.DodecahedronGeometry(0.16, 1);
  clocheSpecimen.scale(1.1, 1.35, 1.1);
  clocheSpecimen.translate(clochePos.x, 0.24, clochePos.z);
  const clocheSpecimenMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#328f68'),
    emissive: new THREE.Color('#27a874'),
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });
  root.add(new THREE.Mesh(clocheSpecimen, clocheSpecimenMat));

  const clocheJar = new THREE.CylinderGeometry(0.26, 0.26, 0.46, 16, 1, true);
  clocheJar.translate(clochePos.x, 0.3, clochePos.z);
  const clocheCap = new THREE.SphereGeometry(0.26, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  clocheCap.translate(clochePos.x, 0.53, clochePos.z);
  const mergedClocheJar = safeMerge([normalizeForMerge(clocheJar), normalizeForMerge(clocheCap)]);
  if (mergedClocheJar) {
    const cjMesh = new THREE.Mesh(mergedClocheJar, clocheGlassMat);
    cjMesh.renderOrder = 8;
    root.add(cjMesh);
  }
  const clocheKnob = new THREE.SphereGeometry(0.038, 10, 8);
  clocheKnob.translate(clochePos.x, 0.81, clochePos.z);
  benchBrassGeos.push(normalizeForMerge(clocheKnob));

  // Terracotta bench pots with moss/fern crowns
  const benchPots: [number, number, number][] = [
    [5.22, 0.65, 0.24],
    [5.35, -1.78, 0.22],
  ];
  const bPotGeos: THREE.BufferGeometry[] = [];
  const bLeafGeos: THREE.BufferGeometry[] = [];
  benchPots.forEach(([bx, bz, br]) => {
    attachPropShadow(root, textures, bx, bz, br * 1.7, 0.42);
    const p = new THREE.CylinderGeometry(br, br * 0.72, br * 1.45, 14);
    p.translate(bx, br * 0.725, bz);
    bPotGeos.push(normalizeForMerge(p));
    for (let k = 0; k < 5; k++) {
      const ka = (k / 5) * Math.PI * 2;
      const leaf = new THREE.ConeGeometry(br * 0.42, br * 1.5, 5);
      leaf.rotateX(0.58);
      leaf.rotateY(ka);
      leaf.translate(bx + Math.cos(ka) * br * 0.28, br * 1.65, bz + Math.sin(ka) * br * 0.28);
      bLeafGeos.push(normalizeForMerge(leaf));
    }
  });
  const mergedBPots = safeMerge(bPotGeos);
  if (mergedBPots) {
    const pm = new THREE.Mesh(mergedBPots, terraMat);
    pm.castShadow = true;
    root.add(pm);
  }
  const mergedBLeaves = safeMerge(bLeafGeos);
  if (mergedBLeaves) {
    const lm = new THREE.Mesh(mergedBLeaves, ivyMat);
    lm.castShadow = true;
    root.add(lm);
  }

  // Glazed Stoneware Specimen Dish at (4.28, 0, 1.45)
  const dishPos = new THREE.Vector3(4.28, 0, 1.45);
  attachPropShadow(root, textures, dishPos.x, dishPos.z, 0.58, 0.44);
  const dishPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.34, 0.0),
    new THREE.Vector2(0.4, 0.055),
    new THREE.Vector2(0.38, 0.07),
    new THREE.Vector2(0.32, 0.025),
    new THREE.Vector2(0.0, 0.025),
  ];
  const dishGeo = new THREE.LatheGeometry(dishPts, 20);
  dishGeo.translate(dishPos.x, 0, dishPos.z);
  const stonewareMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2c3632'),
    roughness: 0.34,
    metalness: 0.08,
    envMapIntensity: 0.6,
  });
  const dishMesh = new THREE.Mesh(dishGeo, stonewareMat);
  dishMesh.castShadow = true;
  dishMesh.receiveShadow = true;
  root.add(dishMesh);

  const spareGeo = new THREE.DodecahedronGeometry(0.078, 1);
  const spareMat = new THREE.MeshStandardMaterial({
    map: textures.stoneAlbedo,
    roughness: 0.48,
    metalness: 0.05,
    envMapIntensity: 0.45,
  });
  const spareStones = new THREE.InstancedMesh(spareGeo, spareMat, 5);
  const dObj = new THREE.Object3D();
  const sCol = new THREE.Color();
  const offsets = [
    [-0.1, 0.05, -0.05],
    [0.08, 0.045, 0.07],
    [-0.02, 0.05, 0.11],
    [0.12, 0.045, -0.08],
    [0.0, 0.085, 0.01],
  ];
  offsets.forEach(([ox, oy, oz], idx) => {
    dObj.position.set(dishPos.x + ox, oy, dishPos.z + oz);
    dObj.rotation.set(idx * 0.9, idx * 1.4, idx * 0.5);
    dObj.scale.set(1.1, 0.65, 0.95);
    dObj.updateMatrix();
    spareStones.setMatrixAt(idx, dObj.matrix);
    sCol.set(idx % 2 === 0 ? '#5a5d58' : '#454946');
    spareStones.setColorAt(idx, sCol);
  });
  spareStones.instanceMatrix.needsUpdate = true;
  if (spareStones.instanceColor) spareStones.instanceColor.needsUpdate = true;
  spareStones.castShadow = true;
  root.add(spareStones);

  // Brass botanical shears & wooden seedling tray at (4.95, 0, 2.35) + Jute Twine Spool
  for (let b = -1; b <= 1; b += 2) {
    const blade = new THREE.BoxGeometry(0.32, 0.01, 0.026);
    blade.rotateY(0.52 + b * 0.11);
    blade.translate(3.72, 0.015, 2.32);
    benchBrassGeos.push(normalizeForMerge(blade));
  }

  // Jute botanical twine spool at (4.12, 0, 2.32)
  attachPropShadow(root, textures, 4.12, 2.32, 0.2, 0.35);
  const twineGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.16, 12);
  twineGeo.translate(4.12, 0.08, 2.32);
  const twineMat = new THREE.MeshStandardMaterial({ color: '#9c7e54', roughness: 0.95, envMapIntensity: 0.12 });
  const twineMesh = new THREE.Mesh(twineGeo, twineMat);
  twineMesh.castShadow = true;
  root.add(twineMesh);

  // Watering can rose sprinkler tip
  const roseHead = new THREE.CylinderGeometry(0.055, 0.025, 0.05, 10);
  roseHead.rotateZ(0.95);
  roseHead.translate(canPos.x - 0.6, 0.43, canPos.z + 0.16);
  benchBrassGeos.push(normalizeForMerge(roseHead));

  // Wooden seedling flat with dark soil & sprouted shoots
  attachPropShadow(root, textures, 5.15, 2.38, 0.65, 0.4);
  const trayGeo = new THREE.BoxGeometry(0.86, 0.12, 0.58);
  trayGeo.rotateY(-0.22);
  trayGeo.translate(5.15, 0.06, 2.38);
  const trayMesh = new THREE.Mesh(trayGeo, walnutMat);
  trayMesh.castShadow = true;
  trayMesh.receiveShadow = true;
  root.add(trayMesh);

  const traySoilGeo = new THREE.BoxGeometry(0.76, 0.04, 0.48);
  traySoilGeo.rotateY(-0.22);
  traySoilGeo.translate(5.15, 0.11, 2.38);
  const traySoilMat = new THREE.MeshStandardMaterial({
    map: textures.soilAlbedo,
    roughness: 0.94,
    envMapIntensity: 0.2,
  });
  root.add(new THREE.Mesh(traySoilGeo, traySoilMat));

  // 7F. Two Turned-Brass Workbench Taper Candlesticks beside Journal & Bell-Jar Cloche
  const benchCandles: { x: number; z: number; h: number }[] = [
    { x: -3.55, z: -1.65, h: 0.26 },
    { x: 3.62, z: -1.68, h: 0.23 },
  ];
  const benchStickWaxGeos: THREE.BufferGeometry[] = [];
  const benchStickFlameGeos: THREE.BufferGeometry[] = [];
  benchCandles.forEach(({ x, z, h }, idx) => {
    attachPropShadow(root, textures, x, z, 0.22, 0.38);
    const holderPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.11, 0.0),
      new THREE.Vector2(0.095, 0.025),
      new THREE.Vector2(0.035, 0.055),
      new THREE.Vector2(0.024, 0.13),
      new THREE.Vector2(0.058, 0.155),
      new THREE.Vector2(0.036, 0.175),
      new THREE.Vector2(0.0, 0.175),
    ];
    const holder = new THREE.LatheGeometry(holderPts, 14);
    holder.translate(x, 0, z);
    benchBrassGeos.push(normalizeForMerge(holder));

    const stick = new THREE.CylinderGeometry(0.024, 0.028, h, 10);
    stick.translate(x, 0.17 + h * 0.5, z);
    benchStickWaxGeos.push(normalizeForMerge(stick));

    const tipY = 0.17 + h;
    const tipFlame = flameCoreGeo.clone();
    tipFlame.scale(0.85, 0.9, 0.85);
    tipFlame.translate(x, tipY + 0.005, z);
    benchStickFlameGeos.push(normalizeForMerge(tipFlame));
    haloPointsData.push({ pos: [x, tipY + 0.07, z], size: 1.35, phase: 5.2 + idx * 1.7 });
  });
  const mergedBenchWax = safeMerge(benchStickWaxGeos);
  if (mergedBenchWax) root.add(new THREE.Mesh(mergedBenchWax, candleWaxMat));
  const mergedBenchFlames = safeMerge(benchStickFlameGeos);
  if (mergedBenchFlames) {
    const bfm = new THREE.Mesh(mergedBenchFlames, flameCoreMat);
    bfm.renderOrder = 11;
    root.add(bfm);
  }

  const mergedBenchBrass = safeMerge(benchBrassGeos);
  if (mergedBenchBrass) {
    const bm = new THREE.Mesh(mergedBenchBrass, brassMat);
    bm.castShadow = true;
    root.add(bm);
  }

  // Single-Draw-Call Volumetric Warm Glow Halos across all Lanterns, Sconces, Path Lamps & Candlesticks
  const haloPositions = new Float32Array(haloPointsData.length * 3);
  const haloParams = new Float32Array(haloPointsData.length * 2); // (size, phase)
  haloPointsData.forEach((item, idx) => {
    haloPositions[idx * 3] = item.pos[0];
    haloPositions[idx * 3 + 1] = item.pos[1];
    haloPositions[idx * 3 + 2] = item.pos[2];
    haloParams[idx * 2] = item.size;
    haloParams[idx * 2 + 1] = item.phase;
  });
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.BufferAttribute(haloPositions, 3));
  haloGeo.setAttribute('aParams', new THREE.BufferAttribute(haloParams, 2));
  const haloUniforms = {
    uMap: { value: textures.candleGlowSprite },
    uTime: { value: 0 },
    uNight: { value: 0.35 },
    uPixelRatio: { value: isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75) },
  };
  const haloMat = new THREE.ShaderMaterial({
    uniforms: haloUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec2 aParams;
      uniform float uTime;
      uniform float uNight;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        float pulse = 0.92 + 0.08 * sin(uTime * 3.4 + aParams.y * 2.7);
        vAlpha = (0.36 + uNight * 0.46) * pulse;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aParams.x * uPixelRatio * (460.0 / max(-mv.z, 0.8)) * pulse, 10.0, 180.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float a = tex.a * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vec3(1.0, 0.78, 0.44) * tex.rgb, a);
      }
    `,
  });
  const lanternHalos = new THREE.Points(haloGeo, haloMat);
  lanternHalos.name = 'LanternGlowHalos';
  lanternHalos.frustumCulled = false;
  lanternHalos.renderOrder = 12;
  root.add(lanternHalos);

  root.add(candlesMesh);
  root.add(flameCoreMesh);
  root.add(flamesMesh);

  // Freeze static conservatory and props matrices so Three.js skips needless matrix rebuilds each frame
  root.traverse((obj) => {
    if (obj === root || obj === glassDomeGroup) return;
    if (obj.parent === glassDomeGroup) return;
    obj.updateMatrix();
    obj.matrixAutoUpdate = false;
  });

  let insideCurrent = 0;

  return {
    root,
    glassDomeGroup,
    glassMaterial,
    setGlassCondensation: (mist: number, rain: number) => {
      const moisture = Math.min(1, mist * 0.8 + rain * 0.7);
      glassUniforms.uMoisture.value = moisture;
      glassMaterial.roughness = THREE.MathUtils.lerp(0.028, 0.14, moisture);
      glassMaterial.clearcoatRoughness = THREE.MathUtils.lerp(0.025, 0.16, moisture);
      glassMaterial.bumpScale = THREE.MathUtils.lerp(0.0004, 0.0055, moisture);
    },
    setGlassSheen: (sheen: number) => {
      glassUniforms.uSheen.value = sheen;
      glassMaterial.envMapIntensity = 2.6 * sheen;
      ghPaneMat.opacity = 0.13 * THREE.MathUtils.clamp(sheen, 0.35, 1.45);
      ghRoofMat.opacity = 0.1 * THREE.MathUtils.clamp(sheen, 0.35, 1.45);
    },
    setInsideView: (inside: boolean) => {
      const target = inside ? 1 : 0;
      insideCurrent += (target - insideCurrent) * 0.14;
      glassUniforms.uInsideFade.value = insideCurrent;
    },
    setPixelRatio: (pixelRatio: number) => {
      haloUniforms.uPixelRatio.value = pixelRatio;
    },
    updateConservatory: (elapsed: number, windPhase: number, windSway: number, nightFactor: number) => {
      outerTrees.update(windPhase, windSway);
      const breathe = 0.94 + Math.sin(elapsed * 3.8) * 0.06;
      lanternGlowMat.emissiveIntensity = (0.9 + nightFactor * 1.7) * breathe;
      lampBulbMat.emissiveIntensity = 1.2 + nightFactor * 1.8;
      emeraldShadeMat.emissiveIntensity = 0.26 + nightFactor * 0.52;
      deskLampLight.intensity = 0.42 + nightFactor * 1.15;
      transomMat.emissiveIntensity = 0.15 + nightFactor * 0.58;
      candleUniforms.uTime.value = elapsed;
      candleUniforms.uNight.value = nightFactor;
      haloUniforms.uTime.value = elapsed;
      haloUniforms.uNight.value = nightFactor;
    },
  };
}
