import {
  BIOME_ZONES,
  BiomeId,
  CameraMode,
  CHEST_SPECS,
  GROUND_VEHICLES,
  MAX_PLAYER_GROUND_VEHICLES,
  MountType,
  NPC_SPECS,
} from './worldData';

export interface GameProgressState {
  mount: MountType;
  cameraMode: CameraMode;
  openedChestIds: string[];
  crystals: number;
  metNpcIds: string[];
  discoveredBiomes: Exclude<BiomeId, 'forest' | 'lake'>[];
  barrelRollsPerformed: number;
  missilesFired: number;
}

export function createInitialProgress(): GameProgressState {
  return {
    mount: 'foot',
    cameraMode: '3pp',
    openedChestIds: [],
    crystals: 0,
    metNpcIds: [],
    discoveredBiomes: ['haven'],
    barrelRollsPerformed: 0,
    missilesFired: 0,
  };
}

export function canActorDriveVehicle(actor: 'player' | 'npc', vehicleId: string): boolean {
  if (actor !== 'player') return false;
  if (GROUND_VEHICLES.length > MAX_PLAYER_GROUND_VEHICLES) return false;
  return GROUND_VEHICLES.some((v) => v.id === vehicleId && v.ownerOnly === true);
}

export function applyChestOpened(
  state: GameProgressState,
  chestId: string
): { next: GameProgressState; alreadyOpened: boolean; rewardCrystals: number } {
  if (state.openedChestIds.includes(chestId)) {
    return { next: state, alreadyOpened: true, rewardCrystals: 0 };
  }
  const spec = CHEST_SPECS.find((c) => c.id === chestId);
  if (!spec) {
    return { next: state, alreadyOpened: false, rewardCrystals: 0 };
  }
  return {
    next: {
      ...state,
      openedChestIds: [...state.openedChestIds, chestId],
      crystals: state.crystals + spec.crystals,
    },
    alreadyOpened: false,
    rewardCrystals: spec.crystals,
  };
}

export function applyBiomeDiscovery(
  state: GameProgressState,
  biome: BiomeId
): GameProgressState {
  if (biome === 'forest' || biome === 'lake') return state;
  if (state.discoveredBiomes.includes(biome)) return state;
  return {
    ...state,
    discoveredBiomes: [...state.discoveredBiomes, biome],
  };
}

export function applyNpcMet(state: GameProgressState, npcId: string): GameProgressState {
  if (!NPC_SPECS.some((n) => n.id === npcId)) return state;
  if (state.metNpcIds.includes(npcId)) return state;
  return {
    ...state,
    metNpcIds: [...state.metNpcIds, npcId],
  };
}

export function getBiomeDisplayName(biome: BiomeId): string {
  if (biome === 'forest') return 'Whispering Forests';
  if (biome === 'lake') return 'Haven Grand Lake';
  return BIOME_ZONES.find((z) => z.id === biome)?.name ?? 'Highlands';
}
