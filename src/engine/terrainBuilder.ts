import * as THREE from 'three';
import {
  LAKE_CENTER,
  LAKE_RADIUS,
  LAKE_WATER_Y,
  WORLD_RADIUS,
  getTerrainHeight,
} from '../game/worldData';
import { PixelTextureSet } from './pixelTextures';

export interface ObstacleCircleCollider {
  x: number;
  z: number;
  radius: number;
  topY: number;
}

export interface TerrainBundle {
  terrainMesh: THREE.Mesh;
  lakeMesh: THREE.Mesh;
  lakeTexture: THREE.CanvasTexture;
  cloudGroup: THREE.Group;
  obstacles: ObstacleCircleCollider[];
}

export function buildWorldTerrain(scene: THREE.Scene, textures: PixelTextureSet): TerrainBundle {
  // 1. Expanded All-Land Continent Terrain (No Sea Around!)
  const size = 980;
  const segs = 144;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    const dVolc = Math.hypot(x - 245, z + 215);
    const dGlac = Math.hypot(x + 250, z + 205);
    const dRuins = Math.hypot(x - 235, z - 225);
    const dAtoll = Math.hypot(x + 225, z - 230);
    const dLake = Math.hypot(x - LAKE_CENTER.x, z - LAKE_CENTER.z);
    const dCenter = Math.hypot(x, z);

    if (dVolc < 74) {
      c.setHex(y > 11 ? 0x3b3538 : y > 6.5 ? 0x4b4346 : 0x7c5a44);
    } else if (dGlac < 74) {
      c.setHex(y > 10 ? 0xe0f2fe : y > 5.5 ? 0xbae6fd : 0x7dd3fc);
    } else if (dRuins < 74) {
      c.setHex(y > 9 ? 0xd9be7e : y > 5.2 ? 0xc2a366 : 0x8ea45c);
    } else if (dAtoll < 72) {
      c.setHex(y > 6.5 ? 0x22c55e : 0x4ade80);
    } else if (x > 31 && x < 45 && z > -35 && z < 29) {
      // Runway tarmac strip
      c.setHex(0x475569);
    } else if (dLake < LAKE_RADIUS + 4.5 && y < LAKE_WATER_Y + 0.65) {
      // Sandy lake basin & shoreline beach
      c.setHex(0xdfc786);
    } else if (dCenter > WORLD_RADIUS - 22) {
      // Outer Mountain Border: rocky slopes transitioning to alpine snow caps
      c.setHex(y > 20 ? 0xe2f1fb : y > 10.5 ? 0x64748b : 0x475569);
    } else if (y > 9.0) {
      // Highland ridges
      c.setHex(0x64748b);
    } else {
      // Village dirt trails & forest/meadow blend
      const onVillageRoad = Math.abs(x - 2) < 3.2 && z > -16 && z < 34;
      const onPierTrail = Math.abs(z + 22) < 2.8 && x > -14 && x < 30;
      if (onVillageRoad || onPierTrail) {
        c.setHex(0xb89e70);
      } else {
        // Subtle lush forest moss vs bright valley meadow variation
        const forestShade = Math.sin(x * 0.035 + 0.8) * Math.cos(z * 0.035 - 0.5);
        c.setHex(forestShade > 0.15 ? 0x358246 : forestShade < -0.2 ? 0x4fb360 : 0x429b54);
      }
    }

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const detailTex = textures.bumpNoise.clone();
  detailTex.repeat.set(220, 220);
  detailTex.magFilter = THREE.NearestFilter;
  detailTex.colorSpace = THREE.SRGBColorSpace;
  detailTex.needsUpdate = true;

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: detailTex,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.04,
  });

  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 2. Expanded Freshwater Grand Lake Surface (R = 52)
  const lakeTex = textures.water.clone();
  lakeTex.repeat.set(14, 14);
  lakeTex.needsUpdate = true;

  const lakeMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    map: lakeTex,
    roughness: 0.14,
    metalness: 0.25,
    transparent: true,
    opacity: 0.84,
  });
  const lakeMesh = new THREE.Mesh(new THREE.CircleGeometry(LAKE_RADIUS + 1.0, 64), lakeMat);
  lakeMesh.rotation.x = -Math.PI / 2;
  lakeMesh.position.set(LAKE_CENTER.x, LAKE_WATER_Y, LAKE_CENTER.z);
  lakeMesh.receiveShadow = true;
  scene.add(lakeMesh);

  // 3. Atmospheric Sky Dome & Drifting Clouds (Graphics Boost!)
  const skyGeo = new THREE.SphereGeometry(620, 24, 16);
  const skyPos = skyGeo.attributes.position;
  const skyColors = new Float32Array(skyPos.count * 3);
  const cTop = new THREE.Color(0x3898d8);
  const cMid = new THREE.Color(0x8ecae6);
  const cHoriz = new THREE.Color(0xdbf1fa);
  const tmpC = new THREE.Color();
  for (let i = 0; i < skyPos.count; i++) {
    const ny = THREE.MathUtils.clamp(skyPos.getY(i) / 620, 0, 1);
    if (ny < 0.28) {
      tmpC.copy(cHoriz).lerp(cMid, ny / 0.28);
    } else {
      tmpC.copy(cMid).lerp(cTop, (ny - 0.28) / 0.72);
    }
    skyColors[i * 3] = tmpC.r;
    skyColors[i * 3 + 1] = tmpC.g;
    skyColors[i * 3 + 2] = tmpC.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
  const skyDome = new THREE.Mesh(
    skyGeo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })
  );
  scene.add(skyDome);

  const cloudGroup = buildSkyClouds(scene);

  // 4. Realistic Multi-Layered Trees, Dense Forests, Rocks & Wild Grass Tufts
  const obstacles = buildForestsAndProps(scene, textures);

  return {
    terrainMesh,
    lakeMesh,
    lakeTexture: lakeTex,
    cloudGroup,
    obstacles,
  };
}

function buildSkyClouds(scene: THREE.Scene): THREE.Group {
  const cloudGroup = new THREE.Group();
  const cloudGeo = new THREE.BoxGeometry(1, 1, 1);
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.82,
    fog: false,
  });

  // 18 multi-puff clouds = 54 boxes in 1 InstancedMesh draw call
  const inst = new THREE.InstancedMesh(cloudGeo, cloudMat, 54);
  const dummy = new THREE.Object3D();
  let seed = 7711;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  let idx = 0;
  for (let c = 0; c < 18; c++) {
    const cx = (rng() - 0.5) * 720;
    const cz = (rng() - 0.5) * 720;
    const cy = 95 + rng() * 35;
    const baseW = 18 + rng() * 18;
    for (let p = 0; p < 3; p++) {
      dummy.position.set(cx + (p - 1) * baseW * 0.45, cy + (p === 1 ? 2.5 : 0), cz + (rng() - 0.5) * 8);
      dummy.scale.set(baseW * (p === 1 ? 0.9 : 0.65), 4.5 + rng() * 2.5, 11 + rng() * 8);
      dummy.updateMatrix();
      inst.setMatrixAt(idx++, dummy.matrix);
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  cloudGroup.add(inst);
  scene.add(cloudGroup);
  return cloudGroup;
}

function isClearZone(x: number, z: number): boolean {
  // Keep village, spawn, vehicles, runway, hangar, piers, chests, and lake water clear
  if (Math.hypot(x - 2, z - 18) < 22) return false;
  if (x > 20 && x < 58 && z > -42 && z < 36) return false;
  if (Math.hypot(x - LAKE_CENTER.x, z - LAKE_CENTER.z) < LAKE_RADIUS + 4.5) return false;
  if (Math.abs(z + 22) < 5 && x > -28 && x < 24) return false; // Pier boardwalk & trail
  if (Math.hypot(x + 6, z + 86) < 11) return false; // North Ridge Chest
  if (Math.hypot(x - 245, z + 215) < 16) return false; // Volcanic Forge center
  if (Math.hypot(x + 250, z + 205) < 15) return false; // Crystal Glacier center
  if (Math.hypot(x - 235, z - 225) < 15) return false; // Ancient Ruins center
  if (Math.hypot(x + 225, z - 230) < 14) return false; // Emerald Groves center
  return true;
}

function buildForestsAndProps(
  scene: THREE.Scene,
  textures: PixelTextureSet
): ObstacleCircleCollider[] {
  const obstacles: ObstacleCircleCollider[] = [];

  interface TreeSpec {
    x: number;
    z: number;
    y: number;
    scale: number;
    tint: number;
    rot: number;
  }

  const oakTrees: TreeSpec[] = [];
  const pineTrees: TreeSpec[] = [];
  const rockCoords: { x: number; z: number; y: number; tint: number; scale: number }[] = [];
  const grassTufts: { x: number; z: number; y: number; tint: number; scale: number; rot: number }[] = [];

  let seed = 4242;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Helper to ensure trees/rocks don't stack on top of each other
  const hasNearbyObstacle = (x: number, z: number, minGap: number): boolean => {
    for (let i = obstacles.length - 1; i >= Math.max(0, obstacles.length - 180); i--) {
      const o = obstacles[i];
      if ((o.x - x) * (o.x - x) + (o.z - z) * (o.z - z) < minGap * minGap) return true;
    }
    return false;
  };

  // Dedicated Forest Groves across the enlarged continent!
  const forestGroves = [
    { cx: -145, cz: -50, radius: 75, count: 68, kind: 'pine' as const },   // Westwood Pines (west of Lake)
    { cx: -75, cz: 72, radius: 68, count: 60, kind: 'oak' as const },     // Southlake Oak Woods
    { cx: 115, cz: -85, radius: 78, count: 64, kind: 'mixed' as const },  // East Timberlands
    { cx: 120, cz: 95, radius: 75, count: 62, kind: 'oak' as const },     // Sunlit Valley Forest
    { cx: -140, cz: 155, radius: 70, count: 55, kind: 'oak' as const },   // Emerald Woodland
    { cx: -175, cz: -165, radius: 68, count: 48, kind: 'pine' as const }, // Glacier Timberline
    { cx: 10, cz: -165, radius: 85, count: 58, kind: 'pine' as const },   // Northern Alpine Pines
    { cx: 145, cz: -265, radius: 75, count: 42, kind: 'pine' as const },  // Foothills Conifers
  ];

  const oakGreens = [0x2d8a44, 0x3b9b4f, 0x247539, 0x4da851, 0x659e36];
  const pineGreens = [0x1c5d3b, 0x246e47, 0x164c31, 0x2c7c51];

  for (const grove of forestGroves) {
    for (let i = 0; i < grove.count; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * grove.radius;
      const x = grove.cx + Math.cos(ang) * dist;
      const z = grove.cz + Math.sin(ang) * dist;
      if (Math.hypot(x, z) > WORLD_RADIUS - 18) continue;
      if (!isClearZone(x, z)) continue;

      const y = getTerrainHeight(x, z);
      if (y < LAKE_WATER_Y + 0.55) continue;
      if (hasNearbyObstacle(x, z, 4.2)) continue;

      const isPine = grove.kind === 'pine' || (grove.kind === 'mixed' && rng() > 0.45);
      const scale = 0.85 + rng() * 0.58;
      const dGlac = Math.hypot(x + 250, z + 205);
      const frosted = dGlac < 85;

      if (isPine) {
        pineTrees.push({
          x,
          z,
          y,
          scale,
          tint: frosted ? 0xb8e6f8 : pineGreens[i % pineGreens.length],
          rot: rng() * Math.PI * 2,
        });
        obstacles.push({ x, z, radius: 0.65 * scale, topY: y + 9.2 * scale });
      } else {
        oakTrees.push({
          x,
          z,
          y,
          scale,
          tint: oakGreens[i % oakGreens.length],
          rot: rng() * Math.PI * 2,
        });
        obstacles.push({ x, z, radius: 0.72 * scale, topY: y + 7.4 * scale });
      }
    }
  }

  // Scattered scenic trees along Haven Valley & Shrine Island + Foothills
  for (let i = 0; i < 85; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = 26 + rng() * (WORLD_RADIUS - 48);
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    if (!isClearZone(x, z)) continue;
    const y = getTerrainHeight(x, z);
    if (y < LAKE_WATER_Y + 0.6) continue;
    if (Math.hypot(x - 245, z + 215) < 58) continue; // Keep Volcanic lava crater bare rock
    if (hasNearbyObstacle(x, z, 5.2)) continue;

    const scale = 0.88 + rng() * 0.5;
    if (y > 9 || rng() > 0.55) {
      pineTrees.push({
        x,
        z,
        y,
        scale,
        tint: Math.hypot(x + 250, z + 205) < 82 ? 0xbce8fa : pineGreens[i % pineGreens.length],
        rot: rng() * Math.PI * 2,
      });
      obstacles.push({ x, z, radius: 0.65 * scale, topY: y + 9.2 * scale });
    } else {
      oakTrees.push({
        x,
        z,
        y,
        scale,
        tint: oakGreens[i % oakGreens.length],
        rot: rng() * Math.PI * 2,
      });
      obstacles.push({ x, z, radius: 0.72 * scale, topY: y + 7.4 * scale });
    }
  }

  // Boulders & Rocks (including Volcanic basalt rocks & mountain boulders)
  for (let i = 0; i < 95; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = 24 + rng() * (WORLD_RADIUS - 32);
    const x = i < 24 ? 245 + Math.cos(ang) * (16 + rng() * 44) : Math.cos(ang) * dist;
    const z = i < 24 ? -215 + Math.sin(ang) * (16 + rng() * 44) : Math.sin(ang) * dist;
    if (!isClearZone(x, z)) continue;
    const y = getTerrainHeight(x, z);
    if (y < LAKE_WATER_Y + 0.35) continue;
    if (hasNearbyObstacle(x, z, 4.0)) continue;

    const scale = 0.85 + rng() * 1.15;
    const dVolc = Math.hypot(x - 245, z + 215);
    const dGlac = Math.hypot(x + 250, z + 205);
    const tint = dVolc < 75 ? 0x3f3f46 : dGlac < 75 ? 0x7dd3fc : 0x6b7280;
    rockCoords.push({ x, z, y, tint, scale });
    obstacles.push({ x, z, radius: 1.05 * scale, topY: y + 1.8 * scale });
  }

  // Grass tufts & lakeside reeds (no collision, pure visual polish)
  for (let i = 0; i < 240; i++) {
    const ang = rng() * Math.PI * 2;
    const nearLake = i < 70;
    const dist = nearLake ? LAKE_RADIUS + 0.8 + rng() * 9 : 18 + rng() * (WORLD_RADIUS - 55);
    const x = nearLake ? LAKE_CENTER.x + Math.cos(ang) * dist : Math.cos(ang) * dist;
    const z = nearLake ? LAKE_CENTER.z + Math.sin(ang) * dist : Math.sin(ang) * dist;
    if (x > 24 && x < 54 && z > -38 && z < 32) continue;
    const y = getTerrainHeight(x, z);
    if (y < LAKE_WATER_Y + 0.1 || y > 13) continue;
    grassTufts.push({
      x,
      z,
      y,
      tint: nearLake ? 0x3d8a4b : i % 3 === 0 ? 0x6ca844 : 0x559e48,
      scale: 0.45 + rng() * 0.45,
      rot: rng() * Math.PI,
    });
  }

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  // --- A. Realistic Multi-Lobed Broadleaf Oak Trees (4 InstancedMesh draw calls) ---
  if (oakTrees.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.46, 3.8, 7);
    trunkGeo.translate(0, 1.85, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ map: textures.bark, roughness: 0.9 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, oakTrees.length);
    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;

    const leafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.foliage,
      roughness: 0.78,
      metalness: 0.02,
    });

    const mainCrownGeo = new THREE.DodecahedronGeometry(2.05, 0);
    mainCrownGeo.translate(0, 4.75, 0);
    const mainCrownInst = new THREE.InstancedMesh(mainCrownGeo, leafMat, oakTrees.length);
    mainCrownInst.castShadow = true;
    mainCrownInst.receiveShadow = true;

    const sideLobeGeo = new THREE.DodecahedronGeometry(1.45, 0);
    sideLobeGeo.translate(1.15, 4.15, 0.55);
    const sideLobeInst = new THREE.InstancedMesh(sideLobeGeo, leafMat, oakTrees.length);
    sideLobeInst.castShadow = true;

    const topLobeGeo = new THREE.DodecahedronGeometry(1.35, 0);
    topLobeGeo.translate(-0.75, 5.45, -0.5);
    const topLobeInst = new THREE.InstancedMesh(topLobeGeo, leafMat, oakTrees.length);
    topLobeInst.castShadow = true;

    oakTrees.forEach((t, idx) => {
      dummy.position.set(t.x, t.y - 0.15, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);
      mainCrownInst.setMatrixAt(idx, dummy.matrix);
      sideLobeInst.setMatrixAt(idx, dummy.matrix);
      topLobeInst.setMatrixAt(idx, dummy.matrix);

      col.setHex(t.tint);
      mainCrownInst.setColorAt(idx, col);
      col.offsetHSL(0.015, 0, -0.05);
      sideLobeInst.setColorAt(idx, col);
      col.offsetHSL(-0.02, 0, 0.08);
      topLobeInst.setColorAt(idx, col);
    });

    for (const m of [trunkInst, mainCrownInst, sideLobeInst, topLobeInst]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
    scene.add(trunkInst, mainCrownInst, sideLobeInst, topLobeInst);
  }

  // --- B. Realistic 3-Tier Alpine Pine Trees (4 InstancedMesh draw calls) ---
  if (pineTrees.length > 0) {
    const pineTrunkGeo = new THREE.CylinderGeometry(0.18, 0.42, 5.0, 7);
    pineTrunkGeo.translate(0, 2.4, 0);
    const pineTrunkMat = new THREE.MeshStandardMaterial({ map: textures.bark, roughness: 0.92 });
    const pineTrunkInst = new THREE.InstancedMesh(pineTrunkGeo, pineTrunkMat, pineTrees.length);
    pineTrunkInst.castShadow = true;
    pineTrunkInst.receiveShadow = true;

    const needleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.foliage,
      roughness: 0.82,
    });

    const tier1Geo = new THREE.ConeGeometry(2.15, 3.1, 7);
    tier1Geo.translate(0, 3.4, 0);
    const tier1Inst = new THREE.InstancedMesh(tier1Geo, needleMat, pineTrees.length);
    tier1Inst.castShadow = true;

    const tier2Geo = new THREE.ConeGeometry(1.65, 2.8, 7);
    tier2Geo.translate(0, 5.2, 0);
    const tier2Inst = new THREE.InstancedMesh(tier2Geo, needleMat, pineTrees.length);
    tier2Inst.castShadow = true;

    const tier3Geo = new THREE.ConeGeometry(1.1, 2.5, 7);
    tier3Geo.translate(0, 6.8, 0);
    const tier3Inst = new THREE.InstancedMesh(tier3Geo, needleMat, pineTrees.length);
    tier3Inst.castShadow = true;

    pineTrees.forEach((t, idx) => {
      dummy.position.set(t.x, t.y - 0.15, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      pineTrunkInst.setMatrixAt(idx, dummy.matrix);
      tier1Inst.setMatrixAt(idx, dummy.matrix);
      tier2Inst.setMatrixAt(idx, dummy.matrix);
      tier3Inst.setMatrixAt(idx, dummy.matrix);

      col.setHex(t.tint);
      tier1Inst.setColorAt(idx, col);
      col.offsetHSL(0, 0, 0.04);
      tier2Inst.setColorAt(idx, col);
      col.offsetHSL(0, 0, 0.07);
      tier3Inst.setColorAt(idx, col);
    });

    for (const m of [pineTrunkInst, tier1Inst, tier2Inst, tier3Inst]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
    scene.add(pineTrunkInst, tier1Inst, tier2Inst, tier3Inst);
  }

  // --- C. Instanced Boulders & Rocks (1 draw call) ---
  if (rockCoords.length > 0) {
    const rockGeo = new THREE.DodecahedronGeometry(1.05, 0);
    rockGeo.translate(0, 0.55, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.rock, roughness: 0.92 });
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCoords.length);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;

    rockCoords.forEach((r, idx) => {
      dummy.position.set(r.x, r.y - 0.18, r.z);
      dummy.rotation.set(0.2 * idx, 0.7 * idx, 0);
      dummy.scale.set(r.scale * 1.15, r.scale * 0.85, r.scale);
      dummy.updateMatrix();
      rockInst.setMatrixAt(idx, dummy.matrix);
      col.setHex(r.tint);
      rockInst.setColorAt(idx, col);
    });

    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    rockInst.computeBoundingSphere();
    scene.add(rockInst);
  }

  // --- D. Instanced Grass Tufts & Shore Reeds (1 draw call) ---
  if (grassTufts.length > 0) {
    const bladeGeo = new THREE.ConeGeometry(0.18, 0.52, 4);
    bladeGeo.translate(0, 0.24, 0);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
    const bladeInst = new THREE.InstancedMesh(bladeGeo, bladeMat, grassTufts.length);

    grassTufts.forEach((g, idx) => {
      dummy.position.set(g.x, g.y - 0.05, g.z);
      dummy.rotation.set(0, g.rot, 0);
      dummy.scale.setScalar(g.scale);
      dummy.updateMatrix();
      bladeInst.setMatrixAt(idx, dummy.matrix);
      col.setHex(g.tint);
      bladeInst.setColorAt(idx, col);
    });

    bladeInst.instanceMatrix.needsUpdate = true;
    if (bladeInst.instanceColor) bladeInst.instanceColor.needsUpdate = true;
    bladeInst.computeBoundingSphere();
    scene.add(bladeInst);
  }

  return obstacles;
}
