export type BiomeId = 'haven' | 'lake' | 'volcanic' | 'glacier' | 'ruins' | 'atoll' | 'forest';

export type CameraMode = '3pp' | 'fpp' | 'cockpit';

export type MountType = 'foot' | 'buggy' | 'rover' | 'jet';

export interface BiomeZone {
  id: Exclude<BiomeId, 'forest' | 'lake'>;
  name: string;
  subtitle: string;
  centerX: number;
  centerZ: number;
  radius: number;
  accentColor: string;
  bearingHint: string;
}

export interface NpcSpec {
  id: string;
  name: string;
  role: string;
  x: number;
  z: number;
  yaw: number;
  shirtColor: number;
  hatColor: number;
  greeting: string;
  topics: { label: string; reply: string }[];
}

export interface GroundVehicleSpec {
  id: 'buggy' | 'rover';
  name: string;
  x: number;
  z: number;
  yaw: number;
  maxSpeed: number;
  accel: number;
  turnSpeed: number;
  primaryColor: number;
  accentColor: number;
  ownerOnly: true;
}

export interface ChestSpec {
  id: string;
  biome: Exclude<BiomeId, 'forest'>;
  name: string;
  rewardLabel: string;
  crystals: number;
  x: number;
  z: number;
  accentColor: number;
}

export const WORLD_RADIUS = 440;
export const OCEAN_LEVEL = -10; // No sea around — continuous overland world
export const LAKE_CENTER = { x: -64, z: -22 };
export const LAKE_RADIUS = 52;
export const LAKE_WATER_Y = 2.0;

export const MAX_PLAYER_GROUND_VEHICLES = 2;

export const PLAYER_SPAWN = {
  x: 4,
  z: 26,
  yaw: 0,
};

export const JET_SPAWN = {
  x: 38,
  z: 16,
  yaw: 0,
};

export const BIOME_ZONES: BiomeZone[] = [
  {
    id: 'haven',
    name: 'Haven Valley',
    subtitle: 'Central Meadow, Forests & Grand Lake',
    centerX: 0,
    centerZ: 0,
    radius: 132,
    accentColor: '#34d399',
    bearingHint: 'Center Valley',
  },
  {
    id: 'volcanic',
    name: 'Volcanic Forge',
    subtitle: 'Highland Basalt & Magma Crater',
    centerX: 245,
    centerZ: -215,
    radius: 74,
    accentColor: '#f97316',
    bearingHint: 'Northeast Highlands',
  },
  {
    id: 'glacier',
    name: 'Crystal Glacier',
    subtitle: 'Frosted Alpine Spire Basin',
    centerX: -250,
    centerZ: -205,
    radius: 74,
    accentColor: '#38bdf8',
    bearingHint: 'Northwest Peaks',
  },
  {
    id: 'ruins',
    name: 'Ancient Ruins',
    subtitle: 'Sun-Stone Forest Temple',
    centerX: 235,
    centerZ: 225,
    radius: 74,
    accentColor: '#eab308',
    bearingHint: 'Southeast Woods',
  },
  {
    id: 'atoll',
    name: 'Emerald Groves',
    subtitle: 'Mossy Sanctuary & Stone Arch',
    centerX: -225,
    centerZ: 230,
    radius: 72,
    accentColor: '#2dd4bf',
    bearingHint: 'Southwest Sanctuary',
  },
];

export const NPC_SPECS: NpcSpec[] = [
  {
    id: 'rowan',
    name: 'Elder Rowan',
    role: 'Lake Keeper',
    x: -2,
    z: 6,
    yaw: 0.4,
    shirtColor: 0x3b82f6,
    hatColor: 0xf59e0b,
    greeting:
      'Welcome to Haven Valley! Just west of the village stretches our expanded Grand Lake, surrounded by deep pine and oak forests.',
    topics: [
      {
        label: 'How do missiles work on chests?',
        reply:
          'Armored supply chests scattered across the wilderness pop right open when hit by a Missile (F, Space, or Click).',
      },
      {
        label: 'What lies across the Lake?',
        reply:
          'A quiet shrine island sits in the heart of the Grand Lake—you can walk out along the wooden pier or fly over to admire the view.',
      },
    ],
  },
  {
    id: 'pip',
    name: 'Mechanic Pip',
    role: 'Garage Chief',
    x: 1.2,
    z: 22,
    yaw: -0.55,
    shirtColor: 0xef4444,
    hatColor: 0x334155,
    greeting:
      'I built only two ground rigs for the whole valley: the Crimson Trail Buggy and the Amber Utility Rover. Both are keyed strictly to you.',
    topics: [
      {
        label: 'Can anyone else drive them?',
        reply:
          'Nope! Only you can drive those two vehicles. Press [E] beside either rig to hop in, and press [V] anytime to toggle First-Person View.',
      },
      {
        label: 'Where can I drive them?',
        reply:
          'Every biome is connected by solid forest valleys and trails—drive overland all the way to the Volcanic Forge or Crystal Glacier!',
      },
    ],
  },
  {
    id: 'kira',
    name: 'Cmdr. Kira',
    role: 'Flight Instructor',
    x: 29.5,
    z: 23.5,
    yaw: -0.9,
    shirtColor: 0x0ea5e9,
    hatColor: 0xf8fafc,
    greeting:
      'The Skyhawk VX-9 is fueled on the east runway! Fly over the forests and mountain ridges to explore every corner of the continent.',
    topics: [
      {
        label: 'How do barrel rolls & cockpit work?',
        reply:
          'Once airborne, press [Q] or [Z] for a Left Barrel Roll and [C] or [R] for a Right Barrel Roll! Press [V] anytime to switch into Cockpit View.',
      },
      {
        label: 'How do missiles handle?',
        reply:
          'Press [Space] or [Click] in the Jet to fire wing-mounted missiles. When your reticle turns amber over a supply chest, the missile locks right onto it!',
      },
    ],
  },
  {
    id: 'sol',
    name: 'Cartographer Sol',
    role: 'Forest Ranger',
    x: 10,
    z: -4,
    yaw: 2.6,
    shirtColor: 0x10b981,
    hatColor: 0x78350f,
    greeting:
      'Vast pine groves and broadleaf woodlands stretch all the way to the mountain border—no ocean walls, just endless land to roam freely.',
    topics: [
      {
        label: 'Where are the outer biomes?',
        reply:
          'Volcanic Forge lies Northeast, Crystal Glacier to the Northwest, Ancient Ruins to the Southeast, and Emerald Groves to the Southwest. Check your radar!',
      },
      {
        label: 'Are the forests dense?',
        reply:
          'Yes! Watch your speed through the timberlands—every tree trunk, boulder, and cliff is solid.',
      },
    ],
  },
];

export const GROUND_VEHICLES: GroundVehicleSpec[] = [
  {
    id: 'buggy',
    name: 'Crimson Trail Buggy',
    x: -9,
    z: 17,
    yaw: 0.45,
    maxSpeed: 30,
    accel: 36,
    turnSpeed: 2.4,
    primaryColor: 0xdc2626,
    accentColor: 0xfbbf24,
    ownerOnly: true,
  },
  {
    id: 'rover',
    name: 'Amber Utility Rover',
    x: 12,
    z: 13,
    yaw: -0.5,
    maxSpeed: 24,
    accel: 28,
    turnSpeed: 1.9,
    primaryColor: 0xd97706,
    accentColor: 0x38bdf8,
    ownerOnly: true,
  },
];

export const CHEST_SPECS: ChestSpec[] = [
  {
    id: 'chest_lake',
    biome: 'lake',
    name: 'Lake Shrine Chest',
    rewardLabel: 'Sunstone Core',
    crystals: 150,
    x: LAKE_CENTER.x,
    z: LAKE_CENTER.z,
    accentColor: 0x38bdf8,
  },
  {
    id: 'chest_ridge',
    biome: 'haven',
    name: 'North Ridge Cache',
    rewardLabel: 'Ironwood Relic',
    crystals: 150,
    x: -6,
    z: -86,
    accentColor: 0x34d399,
  },
  {
    id: 'chest_volcanic',
    biome: 'volcanic',
    name: 'Volcanic Forge Chest',
    rewardLabel: 'Obsidian Heart',
    crystals: 250,
    x: 245,
    z: -215,
    accentColor: 0xf97316,
  },
  {
    id: 'chest_glacier',
    biome: 'glacier',
    name: 'Glacier Spire Chest',
    rewardLabel: 'Frost Prism',
    crystals: 250,
    x: -250,
    z: -205,
    accentColor: 0x67e8f9,
  },
  {
    id: 'chest_ruins',
    biome: 'ruins',
    name: 'Temple Vault Chest',
    rewardLabel: 'Relic Crown',
    crystals: 250,
    x: 235,
    z: 225,
    accentColor: 0xfacc15,
  },
  {
    id: 'chest_atoll',
    biome: 'atoll',
    name: 'Emerald Sanctuary Chest',
    rewardLabel: 'Forest Emerald',
    crystals: 250,
    x: -225,
    z: 230,
    accentColor: 0x2dd4bf,
  },
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic analytical heightfield for the continuous all-land continent.
 * Fast O(1) evaluation for physics, prop grounding, and terrain mesh generation.
 */
export function getTerrainHeight(x: number, z: number): number {
  // Base rolling continental meadow & forest hills (always dry land above lake level!)
  const broadHills =
    Math.sin(x * 0.024) * Math.cos(z * 0.024) * 2.6 +
    Math.sin(x * 0.062 + 1.3) * Math.cos(z * 0.055 - 0.7) * 1.15;
  let h = 3.4 + broadHills * 0.75;

  // North forested highland ridge (-6, -86)
  const distNorthRidge = Math.hypot(x + 6, z + 86);
  if (distNorthRidge < 32) {
    h += (1 - smoothstep(8, 32, distNorthRidge)) * 8.6;
  }

  // Flatten Haven village plaza & road area
  const distVillage = Math.hypot(x + 1, z - 16);
  if (distVillage < 24) {
    const flatBlend = 1 - smoothstep(12, 24, distVillage);
    h = h * (1 - flatBlend) + 3.0 * flatBlend;
  }

  // Flatten east airstrip runway (x: 22..56, z: -40..34)
  if (x > 22 && x < 56 && z > -40 && z < 34) {
    const rx = 1 - smoothstep(12, 17, Math.abs(x - 38));
    const rz = 1 - smoothstep(28, 36, Math.abs(z + 3));
    const runwayBlend = rx * rz;
    h = h * (1 - runwayBlend) + 3.2 * runwayBlend;
  }

  // Expanded Freshwater Grand Lake basin (-64, -22, R=52) + central Shrine Islet
  const distLake = Math.hypot(x - LAKE_CENTER.x, z - LAKE_CENTER.z);
  if (distLake < LAKE_RADIUS + 8) {
    const basin = 1 - smoothstep(LAKE_RADIUS - 7, LAKE_RADIUS + 6, distLake);
    h = h * (1 - basin) + -1.2 * basin;
    // Central Lake Shrine Island
    if (distLake < 11.5) {
      const islet = 1 - smoothstep(4.5, 11.5, distLake);
      h = Math.max(h, -1.2 + islet * 4.8);
    }
  }

  // Outer Biome 1: Volcanic Forge (245, -215)
  const dVolc = Math.hypot(x - 245, z + 215);
  if (dVolc < 76) {
    const blend = 1 - smoothstep(48, 76, dVolc);
    let vh = 4.2 + (1 - smoothstep(14, 50, dVolc)) * 11.5;
    vh += Math.abs(Math.sin(x * 0.12) * Math.cos(z * 0.12)) * 2.2;
    if (dVolc < 14) {
      const plateau = 1 - smoothstep(6, 14, dVolc);
      vh = vh * (1 - plateau) + 14.5 * plateau;
    }
    h = h * (1 - blend) + vh * blend;
  }

  // Outer Biome 2: Crystal Glacier (-250, -205)
  const dGlac = Math.hypot(x + 250, z + 205);
  if (dGlac < 76) {
    const blend = 1 - smoothstep(48, 76, dGlac);
    let gh = 4.0 + (1 - smoothstep(12, 48, dGlac)) * 10.5;
    gh += Math.cos(x * 0.14) * Math.sin(z * 0.13) * 1.9;
    if (dGlac < 14) {
      const plateau = 1 - smoothstep(6, 14, dGlac);
      gh = gh * (1 - plateau) + 13.6 * plateau;
    }
    h = h * (1 - blend) + gh * blend;
  }

  // Outer Biome 3: Ancient Ruins (235, 225)
  const dRuins = Math.hypot(x - 235, z - 225);
  if (dRuins < 76) {
    const blend = 1 - smoothstep(50, 76, dRuins);
    const step = dRuins < 13 ? 13.2 : dRuins < 26 ? 9.0 : dRuins < 42 ? 5.6 : 3.8;
    h = h * (1 - blend) + step * blend;
  }

  // Outer Biome 4: Emerald Groves (-225, 230)
  const dAtoll = Math.hypot(x + 225, z - 230);
  if (dAtoll < 74) {
    const blend = 1 - smoothstep(48, 74, dAtoll);
    let ah = 3.8 + Math.sin(x * 0.09) * Math.cos(z * 0.09) * 1.6;
    if (dAtoll < 16) {
      ah += (1 - smoothstep(5, 16, dAtoll)) * 6.4;
    }
    h = h * (1 - blend) + ah * blend;
  }

  // Surrounding Continental Mountain Border Ring (No sea anywhere — peaks frame the horizon!)
  const distCenter = Math.hypot(x, z);
  if (distCenter > WORLD_RADIUS - 42) {
    const rim = smoothstep(WORLD_RADIUS - 42, WORLD_RADIUS + 38, distCenter);
    const crags = 1 + 0.35 * Math.sin(x * 0.08 + z * 0.05) + 0.25 * Math.cos(z * 0.09);
    h += rim * 26 * crags;
  }

  return h;
}

export function isInLake(x: number, z: number): boolean {
  const d = Math.hypot(x - LAKE_CENTER.x, z - LAKE_CENTER.z);
  return d < LAKE_RADIUS - 1 && getTerrainHeight(x, z) < LAKE_WATER_Y;
}

export function getBiomeAt(x: number, z: number): BiomeId {
  const dLake = Math.hypot(x - LAKE_CENTER.x, z - LAKE_CENTER.z);
  if (dLake < LAKE_RADIUS) {
    return 'lake';
  }
  for (const zone of BIOME_ZONES) {
    if (Math.hypot(x - zone.centerX, z - zone.centerZ) <= zone.radius) {
      return zone.id;
    }
  }
  return 'forest';
}
