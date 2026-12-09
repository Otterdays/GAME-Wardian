import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BASIN_FLOOR_Y, VESSEL_OUTER_RADIUS } from './terrain';
import type { ProceduralTextureSet } from './textures';

export interface VesselAssembly {
  root: THREE.Group;
  glassDomeGroup: THREE.Group;
  glassMaterial: THREE.MeshPhysicalMaterial;
  setGlassCondensation: (mist: number, rain: number) => void;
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

  // 1. Crafted Oiled Walnut Botanical Workbench Slab + Studio Floor
  const benchW = 9.2;
  const benchD = 6.4;
  const benchH = 0.22;

  const walnutMat = new THREE.MeshStandardMaterial({
    map: textures.tableAlbedo,
    roughnessMap: textures.tableRoughness,
    bumpMap: textures.tableBump,
    bumpScale: 0.012,
    roughness: 0.62,
    metalness: 0.05,
  });

  const benchGeo = new THREE.BoxGeometry(benchW, benchH, benchD);
  const bench = new THREE.Mesh(benchGeo, walnutMat);
  bench.position.set(0, -benchH * 0.5, 0);
  bench.receiveShadow = true;
  bench.castShadow = true;
  bench.name = 'WalnutWorkbench';
  root.add(bench);

  // Brass inlay edge strip around workbench rim
  const ironMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1c201e'),
    roughness: 0.68,
    metalness: 0.55,
  });
  const apronGeo = new THREE.BoxGeometry(benchW - 0.35, 0.14, benchD - 0.35);
  const apron = new THREE.Mesh(apronGeo, ironMat);
  apron.position.set(0, -benchH - 0.07, 0);
  root.add(apron);

  // Soft studio cyclorama floor below bench
  const studioFloorGeo = new THREE.PlaneGeometry(42, 42);
  studioFloorGeo.rotateX(-Math.PI / 2);
  const studioFloorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#191d1b'),
    roughness: 0.94,
    metalness: 0.02,
  });
  const studioFloor = new THREE.Mesh(studioFloorGeo, studioFloorMat);
  studioFloor.position.y = -1.65;
  root.add(studioFloor);

  // Soft contact shadow directly under the terrarium plinth
  attachPropShadow(root, textures, 0, 0, 2.95, 0.58);

  // 2. Sculpted Octagonal Pedestal Plinth + Brass Trim + Catch Basin
  const plinthMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#212422'),
    roughness: 0.74,
    metalness: 0.1,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#a48552'),
    roughness: 0.25,
    metalness: 0.88,
  });
  const darkBronzeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2d2924'),
    roughness: 0.35,
    metalness: 0.8,
  });

  const plinthGeo = new THREE.CylinderGeometry(VESSEL_OUTER_RADIUS + 0.07, VESSEL_OUTER_RADIUS + 0.14, 0.16, 8);
  plinthGeo.rotateY(Math.PI / 8);
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = 0.08;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  root.add(plinth);

  const collarGeo = new THREE.CylinderGeometry(VESSEL_OUTER_RADIUS + 0.015, VESSEL_OUTER_RADIUS + 0.045, 0.055, 8);
  collarGeo.rotateY(Math.PI / 8);
  const collar = new THREE.Mesh(collarGeo, brassMat);
  collar.position.y = 0.188;
  collar.castShadow = true;
  collar.receiveShadow = true;
  root.add(collar);

  const basinFloorGeo = new THREE.CylinderGeometry(VESSEL_OUTER_RADIUS - 0.04, VESSEL_OUTER_RADIUS - 0.04, 0.04, 8);
  basinFloorGeo.rotateY(Math.PI / 8);
  const basinFloor = new THREE.Mesh(basinFloorGeo, darkBronzeMat);
  basinFloor.position.y = BASIN_FLOOR_Y - 0.02;
  basinFloor.receiveShadow = true;
  root.add(basinFloor);

  // 3. High-Craft Optical Architectural Glass (Zero slow 2nd-pass transmission + Fresnel Edge + Condensation)
  const glassUniforms = {
    uMoisture: { value: 0.3 },
  };
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d8ece2'),
    metalness: 0.04,
    roughness: 0.035,
    transparent: true,
    opacity: isSoftwareGl ? 0.2 : 0.14,
    ior: 1.52,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    specularIntensity: 1.0,
    specularColor: new THREE.Color('#ffffff'),
    envMapIntensity: 2.35,
    bumpMap: textures.glassCondensationNormal,
    bumpScale: 0.0012,
    roughnessMap: textures.glassCondensationRoughness,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  glassMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uMoisture = glassUniforms.uMoisture;
    shader.vertexShader =
      `varying vec3 vGlassNormal;\nvarying vec3 vGlassViewPos;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vGlassNormal = normalize(normalMatrix * normal);
         vGlassViewPos = (modelViewMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader =
      `uniform float uMoisture;\nvarying vec3 vGlassNormal;\nvarying vec3 vGlassViewPos;\n` +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `vec3 gViewDir = normalize(-vGlassViewPos);
         float gFresnel = pow(1.0 - abs(dot(normalize(vGlassNormal), gViewDir)), 2.8);
         vec3 sodaLimeRim = vec3(0.58, 0.84, 0.72);
         gl_FragColor.rgb = mix(gl_FragColor.rgb, sodaLimeRim, gFresnel * 0.35);
         gl_FragColor.a = clamp(gl_FragColor.a + gFresnel * 0.34 + uMoisture * 0.09, 0.08, 0.62);
         #include <dithering_fragment>`,
      );
  };

  // 4. Lower Glass Enclosure, Beveled Edge Rim & Mullion Frame (Merged for ultra-low draw calls!)
  const wallBottom = 0.215;
  const wallTop = 1.48;
  const wallHeight = wallTop - wallBottom;
  const sideCount = 8;
  const wallRadius = VESSEL_OUTER_RADIUS;
  const roofTopRadius = 0.44;
  const roofTopY = 2.66;

  const glassDomeGroup = new THREE.Group();
  glassDomeGroup.name = 'WardianGlassCanopy';
  root.add(glassDomeGroup);

  // Merge all glass panes into 1 single glass mesh draw call!
  const lowerWallGeo = new THREE.CylinderGeometry(wallRadius, wallRadius, wallHeight, sideCount, 1, true);
  lowerWallGeo.rotateY(Math.PI / 8);
  lowerWallGeo.translate(0, wallBottom + wallHeight * 0.5, 0);

  const roofHeight = roofTopY - wallTop;
  const roofGlassGeo = new THREE.CylinderGeometry(roofTopRadius, wallRadius, roofHeight, sideCount, 1, true);
  roofGlassGeo.rotateY(Math.PI / 8);
  roofGlassGeo.translate(0, wallTop + roofHeight * 0.5, 0);

  const capGlassGeo = new THREE.CylinderGeometry(roofTopRadius * 0.96, roofTopRadius * 0.96, 0.015, sideCount);
  capGlassGeo.rotateY(Math.PI / 8);
  capGlassGeo.translate(0, roofTopY + 0.01, 0);

  const mergedGlass = mergeGeometries(
    [normalizeForMerge(lowerWallGeo), normalizeForMerge(roofGlassGeo), normalizeForMerge(capGlassGeo)],
    false,
  );
  if (mergedGlass) {
    const glassMesh = new THREE.Mesh(mergedGlass, glassMaterial);
    glassMesh.renderOrder = 10;
    glassDomeGroup.add(glassMesh);
  }

  // Merge all dark bronze mullions & emerald glass inner-bevel edge strips
  const bronzeGeos: THREE.BufferGeometry[] = [];
  const brassGeos: THREE.BufferGeometry[] = [];
  const glassEdgeGeos: THREE.BufferGeometry[] = [];
  const cornerVerts: THREE.Vector3[] = [];

  for (let i = 0; i < sideCount; i++) {
    const angle = (i / sideCount) * Math.PI * 2 + Math.PI / 8;
    const vx = Math.cos(angle) * wallRadius;
    const vz = Math.sin(angle) * wallRadius;
    cornerVerts.push(new THREE.Vector3(vx, wallTop, vz));

    const postGeo = new THREE.CylinderGeometry(0.017, 0.017, wallHeight, 8);
    postGeo.translate(vx, wallBottom + wallHeight * 0.5, vz);
    bronzeGeos.push(normalizeForMerge(postGeo));

    // Inner beveled soda-lime glass seam thickness highlight
    const innerEdge = new THREE.CylinderGeometry(0.007, 0.007, wallHeight - 0.03, 5);
    innerEdge.translate(vx * 0.988, wallBottom + wallHeight * 0.5, vz * 0.988);
    glassEdgeGeos.push(normalizeForMerge(innerEdge));

    const tx = Math.cos(angle) * roofTopRadius;
    const tz = Math.sin(angle) * roofTopRadius;
    const ribCurve = new THREE.LineCurve3(new THREE.Vector3(vx, wallTop, vz), new THREE.Vector3(tx, roofTopY, tz));
    bronzeGeos.push(normalizeForMerge(new THREE.TubeGeometry(ribCurve, 1, 0.016, 6, false)));
  }

  for (let i = 0; i < sideCount; i++) {
    const a = cornerVerts[i];
    const b = cornerVerts[(i + 1) % sideCount];
    brassGeos.push(normalizeForMerge(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, 0.018, 6, false)));

    const angleA = (i / sideCount) * Math.PI * 2 + Math.PI / 8;
    const angleB = ((i + 1) / sideCount) * Math.PI * 2 + Math.PI / 8;
    const ta = new THREE.Vector3(Math.cos(angleA) * roofTopRadius, roofTopY, Math.sin(angleA) * roofTopRadius);
    const tb = new THREE.Vector3(Math.cos(angleB) * roofTopRadius, roofTopY, Math.sin(angleB) * roofTopRadius);
    brassGeos.push(normalizeForMerge(new THREE.TubeGeometry(new THREE.LineCurve3(ta, tb), 1, 0.016, 6, false)));
  }

  const finialPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.11, 0.0),
    new THREE.Vector2(0.085, 0.03),
    new THREE.Vector2(0.035, 0.06),
    new THREE.Vector2(0.055, 0.11),
    new THREE.Vector2(0.022, 0.16),
    new THREE.Vector2(0.0, 0.21),
  ];
  const finialGeo = new THREE.LatheGeometry(finialPts, 16);
  finialGeo.translate(0, roofTopY + 0.015, 0);
  brassGeos.push(normalizeForMerge(finialGeo));

  const mergedBronze = mergeGeometries(bronzeGeos, false);
  bronzeGeos.forEach((g) => g.dispose());
  if (mergedBronze) {
    const bronzeMesh = new THREE.Mesh(mergedBronze, darkBronzeMat);
    bronzeMesh.castShadow = true;
    glassDomeGroup.add(bronzeMesh);
  }

  const mergedBrass = mergeGeometries(brassGeos, false);
  brassGeos.forEach((g) => g.dispose());
  if (mergedBrass) {
    const brassMesh = new THREE.Mesh(mergedBrass, brassMat);
    brassMesh.castShadow = true;
    glassDomeGroup.add(brassMesh);
  }

  const mergedGlassEdges = mergeGeometries(glassEdgeGeos, false);
  glassEdgeGeos.forEach((g) => g.dispose());
  if (mergedGlassEdges) {
    const edgeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#78bfa2'),
      roughness: 0.1,
      metalness: 0.05,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const edgeMesh = new THREE.Mesh(mergedGlassEdges, edgeMat);
    edgeMesh.renderOrder = 9;
    glassDomeGroup.add(edgeMesh);
  }

  // 5. Studio Botanical Atelier Props (Low-draw-call merged world assets on workbench!)
  // 5A. Hand-Blown Glass & Brass Plant Mister at (-2.9, 0, 1.05)
  const misterPos = new THREE.Vector3(-2.85, 0, 1.05);
  attachPropShadow(root, textures, misterPos.x, misterPos.z, 0.42, 0.42);

  const bottlePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.16, 0.0),
    new THREE.Vector2(0.22, 0.05),
    new THREE.Vector2(0.23, 0.22),
    new THREE.Vector2(0.18, 0.38),
    new THREE.Vector2(0.08, 0.46),
    new THREE.Vector2(0.08, 0.52),
  ];
  const bottleGeo = new THREE.LatheGeometry(bottlePts, 18);
  bottleGeo.translate(misterPos.x, 0, misterPos.z);
  const bottleMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#9ecdb6'),
    roughness: 0.08,
    metalness: 0.04,
    transparent: true,
    opacity: 0.42,
    clearcoat: 1.0,
    envMapIntensity: 1.9,
  });
  const bottleMesh = new THREE.Mesh(bottleGeo, bottleMat);
  bottleMesh.castShadow = true;
  root.add(bottleMesh);

  // Brass pump head & trigger nozzle (merged)
  const pumpPts = [
    new THREE.Vector2(0.0, 0.51),
    new THREE.Vector2(0.095, 0.51),
    new THREE.Vector2(0.095, 0.58),
    new THREE.Vector2(0.055, 0.62),
    new THREE.Vector2(0.06, 0.69),
    new THREE.Vector2(0.0, 0.7),
  ];
  const pumpGeo = new THREE.LatheGeometry(pumpPts, 14);
  pumpGeo.translate(misterPos.x, 0, misterPos.z);
  const nozzleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(misterPos.x, 0.65, misterPos.z),
    new THREE.Vector3(misterPos.x + 0.14, 0.67, misterPos.z - 0.05),
    new THREE.Vector3(misterPos.x + 0.21, 0.64, misterPos.z - 0.08),
  ]);
  const nozzleGeo = new THREE.TubeGeometry(nozzleCurve, 8, 0.016, 6, false);
  const triggerGeo = new THREE.BoxGeometry(0.03, 0.11, 0.025);
  triggerGeo.rotateZ(-0.35);
  triggerGeo.translate(misterPos.x + 0.08, 0.57, misterPos.z - 0.03);
  const mergedPump = mergeGeometries(
    [normalizeForMerge(pumpGeo), normalizeForMerge(nozzleGeo), normalizeForMerge(triggerGeo)],
    false,
  );
  if (mergedPump) {
    const pumpMesh = new THREE.Mesh(mergedPump, brassMat);
    pumpMesh.castShadow = true;
    root.add(pumpMesh);
  }

  // 5B. Glazed Stoneware Specimen Tray + Brass Pruning Shears at (2.82, 0, 0.95)
  const dishPos = new THREE.Vector3(2.82, 0, 0.95);
  attachPropShadow(root, textures, dishPos.x, dishPos.z, 0.55, 0.4);

  const dishPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.38, 0.05),
    new THREE.Vector2(0.36, 0.065),
    new THREE.Vector2(0.3, 0.025),
    new THREE.Vector2(0.0, 0.025),
  ];
  const dishGeo = new THREE.LatheGeometry(dishPts, 20);
  dishGeo.translate(dishPos.x, 0, dishPos.z);
  const stonewareMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3b4642'),
    roughness: 0.34,
    metalness: 0.08,
  });
  const dishMesh = new THREE.Mesh(dishGeo, stonewareMat);
  dishMesh.castShadow = true;
  dishMesh.receiveShadow = true;
  root.add(dishMesh);

  // Spare river stones inside dish (InstancedMesh)
  const spareGeo = new THREE.DodecahedronGeometry(0.075, 1);
  const spareMat = new THREE.MeshStandardMaterial({
    map: textures.stoneAlbedo,
    roughness: 0.45,
    metalness: 0.05,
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
    sCol.set(idx % 2 === 0 ? '#686b66' : '#535855');
    spareStones.setColorAt(idx, sCol);
  });
  spareStones.instanceMatrix.needsUpdate = true;
  if (spareStones.instanceColor) spareStones.instanceColor.needsUpdate = true;
  spareStones.castShadow = true;
  root.add(spareStones);

  // 5C. Distant Conservatory Architectural Mullion Archway (recedes softly into horizon fog)
  const archGeos: THREE.BufferGeometry[] = [];
  const archZ = -6.8;
  for (let px = -6; px <= 6; px += 3) {
    const colGeo = new THREE.BoxGeometry(0.14, 7.2, 0.16);
    colGeo.translate(px, 1.9, archZ);
    archGeos.push(normalizeForMerge(colGeo));
  }
  for (let py = 0.2; py <= 4.4; py += 1.4) {
    const barGeo = new THREE.BoxGeometry(12.2, 0.08, 0.1);
    barGeo.translate(0, py, archZ);
    archGeos.push(normalizeForMerge(barGeo));
  }
  const mergedArch = mergeGeometries(archGeos, false);
  archGeos.forEach((g) => g.dispose());
  if (mergedArch) {
    const archMesh = new THREE.Mesh(mergedArch, ironMat);
    root.add(archMesh);
  }

  return {
    root,
    glassDomeGroup,
    glassMaterial,
    setGlassCondensation: (mist: number, rain: number) => {
      const moisture = Math.min(1, mist * 0.8 + rain * 0.7);
      glassUniforms.uMoisture.value = moisture;
      glassMaterial.roughness = THREE.MathUtils.lerp(0.032, 0.16, moisture);
      glassMaterial.clearcoatRoughness = THREE.MathUtils.lerp(0.025, 0.2, moisture);
      glassMaterial.bumpScale = THREE.MathUtils.lerp(0.0004, 0.0065, moisture);
    },
  };
}
