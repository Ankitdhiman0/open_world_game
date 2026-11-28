import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BIOME_ZONES,
  CHEST_SPECS,
  GROUND_VEHICLES,
  LAKE_CENTER,
  LAKE_RADIUS,
  LAKE_WATER_Y,
  MAX_PLAYER_GROUND_VEHICLES,
  NPC_SPECS,
  PLAYER_SPAWN,
  WORLD_RADIUS,
  getBiomeAt,
  getTerrainHeight,
  isInLake,
} from './worldData';
import {
  BARREL_ROLL_DURATION,
  JET_TAKEOFF_SPEED,
  checkMissileHit,
  createInitialJetState,
  getNextCameraMode,
  normalizeCameraForMount,
  stepJetFlight,
  triggerBarrelRoll,
} from './flightMath';
import {
  applyBiomeDiscovery,
  applyChestOpened,
  applyNpcMet,
  canActorDriveVehicle,
  createInitialProgress,
} from './gameState';

test('expanded all-land world has no sea, larger lake, 2 player-only vehicles, and 4 NPCs', () => {
  assert.equal(GROUND_VEHICLES.length, MAX_PLAYER_GROUND_VEHICLES);
  assert.equal(GROUND_VEHICLES.length, 2);
  assert.equal(NPC_SPECS.length, 4);
  assert.equal(CHEST_SPECS.length, 6);
  assert.equal(BIOME_ZONES.length, 5);
  assert.ok(WORLD_RADIUS >= 400, 'World radius must be expanded');
  assert.ok(LAKE_RADIUS >= 50, 'Lake radius must be significantly larger');

  // Player spawn is on dry land above lake level
  const spawnY = getTerrainHeight(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
  assert.ok(spawnY > LAKE_WATER_Y, `Spawn height ${spawnY} should be above lake water ${LAKE_WATER_Y}`);
  assert.equal(isInLake(PLAYER_SPAWN.x, PLAYER_SPAWN.z), false);

  // Far overland points between biomes remain solid land (no ocean!)
  assert.ok(getTerrainHeight(150, 0) > 1.5, 'Overland east corridor must be solid land');
  assert.ok(getTerrainHeight(-150, 80) > 1.5, 'Overland southwest corridor must be solid land');
  assert.ok(getTerrainHeight(410, 0) > 5.0, 'Outer border must rise as land/mountains, not sea');
  assert.equal(getBiomeAt(150, 0), 'forest');

  // Expanded Lake water basin exists around the lake ring (between islet and shore)
  const lakeRingX = LAKE_CENTER.x + 28;
  const lakeRingZ = LAKE_CENTER.z;
  assert.equal(isInLake(lakeRingX, lakeRingZ), true);
  assert.equal(getBiomeAt(lakeRingX, lakeRingZ), 'lake');

  // Lake Shrine islet at lake center rises above water
  const isletY = getTerrainHeight(LAKE_CENTER.x, LAKE_CENTER.z);
  assert.ok(isletY > LAKE_WATER_Y, `Lake islet height ${isletY} should rise above water`);
});

test('limited vehicles are strictly player-only', () => {
  assert.equal(canActorDriveVehicle('player', 'buggy'), true);
  assert.equal(canActorDriveVehicle('player', 'rover'), true);
  assert.equal(canActorDriveVehicle('npc', 'buggy'), false);
  assert.equal(canActorDriveVehicle('npc', 'rover'), false);
  assert.equal(canActorDriveVehicle('player', 'nonexistent'), false);
});

test('jet takeoff, high-speed flight, and 360-degree barrel rolls work smoothly', () => {
  const jet = createInitialJetState(38, 4.0, 16, 0);
  const input = {
    throttleUp: true,
    throttleDown: false,
    pitchUp: false,
    pitchDown: false,
    yawLeft: false,
    yawRight: false,
    rollLeft: false,
    rollRight: false,
    boost: true,
  };

  assert.equal(triggerBarrelRoll(jet, 1), false);

  for (let i = 0; i < 60; i++) {
    stepJetFlight(jet, { ...input, pitchUp: jet.speed >= JET_TAKEOFF_SPEED }, 0.04, getTerrainHeight, WORLD_RADIUS);
  }
  assert.equal(jet.airborne, true);
  assert.ok(jet.speed > 50, `Jet should reach high speed, got ${jet.speed}`);
  assert.ok(jet.y > 6, `Jet should gain altitude, got ${jet.y}`);

  assert.equal(triggerBarrelRoll(jet, 1), true);
  const steps = Math.ceil(BARREL_ROLL_DURATION / 0.04) + 2;
  let maxBankSeen = 0;
  for (let i = 0; i < steps; i++) {
    stepJetFlight(jet, { ...input, throttleUp: true }, 0.04, getTerrainHeight, WORLD_RADIUS);
    maxBankSeen = Math.max(maxBankSeen, Math.abs(jet.bank));
  }
  assert.ok(maxBankSeen > Math.PI * 1.5, 'Barrel roll must rotate through full 360 roll arc');
  assert.equal(jet.barrelRollActive, false, 'Barrel roll completes cleanly');
});

test('camera modes switch properly between 3PP, FPP, and Cockpit', () => {
  assert.equal(getNextCameraMode('3pp', 'foot'), 'fpp');
  assert.equal(getNextCameraMode('fpp', 'foot'), '3pp');
  assert.equal(getNextCameraMode('3pp', 'buggy'), 'fpp');
  assert.equal(getNextCameraMode('3pp', 'jet'), 'cockpit');
  assert.equal(getNextCameraMode('cockpit', 'jet'), '3pp');
  assert.equal(normalizeCameraForMount('fpp', 'jet'), 'cockpit');
  assert.equal(normalizeCameraForMount('cockpit', 'foot'), 'fpp');
});

test('missiles break open resource chests in free-roam without quest lockouts', () => {
  assert.equal(checkMissileHit({ x: 245, y: 15, z: -215 }, { x: 246, y: 15.5, z: -215 }), true);
  assert.equal(checkMissileHit({ x: 0, y: 10, z: 0 }, { x: 245, y: 15.5, z: -215 }), false);

  let progress = createInitialProgress();
  for (const chest of CHEST_SPECS) {
    const res = applyChestOpened(progress, chest.id);
    assert.equal(res.alreadyOpened, false);
    assert.ok(res.rewardCrystals > 0);
    progress = res.next;
  }
  assert.ok(progress.crystals >= 1300);

  progress = applyBiomeDiscovery(progress, 'volcanic');
  assert.ok(progress.discoveredBiomes.includes('volcanic'));
  progress = applyNpcMet(progress, 'kira');
  assert.ok(progress.metNpcIds.includes('kira'));
});

import { PhysicsWorld } from '../engine/physicsWorld';

test('solid collision prevents objects from passing through trees, landmarks, or chests', () => {
  const pw = new PhysicsWorld(
    [{ x: 14, y: 10, z: -22, hx: 3.1, hy: 7, hz: 3.1 }],
    [{ x: 20, z: 20, radius: 0.7, topY: 10 }],
    getTerrainHeight
  );

  // Attempting to move inside tree trunk at (20, 20) pushes actor cleanly outside
  const treeRes = pw.resolveSolidObstacles(20.1, 3.0, 20.0, 0.65, 1.9);
  assert.equal(treeRes.collided, true);
  assert.ok(Math.hypot(treeRes.x - 20, treeRes.z - 20) >= 1.34);

  // Attempting to enter lighthouse wall pushes actor outside AABB
  const boxRes = pw.resolveSolidObstacles(14.5, 4.0, -22.0, 0.65, 1.9);
  assert.equal(boxRes.collided, true);
  assert.ok(Math.abs(boxRes.x - 14) >= 3.74 || Math.abs(boxRes.z + 22) >= 3.74);

  // Jet hitting lighthouse is deflected cleanly
  const jetRes = pw.resolveJetObstacles(14.0, 10.0, -20.0, 2.5);
  assert.equal(jetRes.hit, true);

  // Missile hitting solid obstacle registers solid impact
  assert.equal(pw.checkMissileSolidHit(14.0, 8.0, -22.0), true);
  assert.equal(pw.checkMissileSolidHit(20.0, 5.0, 20.0), true);
  assert.equal(pw.checkMissileSolidHit(0.0, 25.0, 0.0), false);
});
