import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BiomeId,
  CameraMode,
  CHEST_SPECS,
  GROUND_VEHICLES,
  JET_SPAWN,
  LAKE_WATER_Y,
  MountType,
  NPC_SPECS,
  PLAYER_SPAWN,
  WORLD_RADIUS,
  getBiomeAt,
  getTerrainHeight,
  isInLake,
} from '../game/worldData';
import {
  JetFlightState,
  MISSILE_COOLDOWN,
  checkMissileHit,
  createInitialJetState,
  getNextCameraMode,
  normalizeCameraForMount,
  stepJetFlight,
  triggerBarrelRoll,
} from '../game/flightMath';
import { createPixelTextures, PixelTextureSet } from './pixelTextures';
import {
  ChestVisual,
  JetVisual,
  PlayerVisual,
  VehicleVisual,
  buildWorldLandmarks,
  createGroundVehicle,
  createNpcCharacter,
  createPlayerCharacter,
  createResourceChest,
  createSkyhawkJet,
} from './models';
import { PhysicsWorld } from './physicsWorld';
import { buildWorldTerrain, TerrainBundle } from './terrainBuilder';
import { SoundFX } from './audioSynth';

export interface HudSnapshot {
  mount: MountType;
  cameraMode: CameraMode;
  biome: BiomeId;
  speed: number;
  altitude: number;
  inLake: boolean;
  barrelRollActive: boolean;
  missileCooldown: number;
  lockedChestName: string | null;
  nearbyPrompt: {
    type: 'npc' | 'vehicle' | 'jet' | 'chest';
    id: string;
    label: string;
    sublabel: string;
  } | null;
  playerX: number;
  playerZ: number;
  playerYaw: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onTalkNpc: (npcId: string) => void;
  onChestOpened: (chestId: string) => void;
  onBiomeVisited: (biome: BiomeId) => void;
  onBarrelRoll: () => void;
  onMissileFired: () => void;
  onMountChanged: (mount: MountType, cameraMode: CameraMode) => void;
  onTogglePause: () => void;
}

interface ActiveMissile {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  targetChestId: string | null;
}

interface ParticleItem {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

// Pre-allocated scratch math helpers (Zero GC in tick loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _e1 = new THREE.Euler(0, 0, 0, 'YXZ');
const _dummy = new THREE.Object3D();

export class OpenWorldEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: PixelTextureSet;
  private terrain: TerrainBundle;
  private physics: PhysicsWorld;
  public sound: SoundFX;
  private callbacks: EngineCallbacks;

  public readonly isSoftwareGl: boolean;
  private ecoMode = false;
  private sunLight: THREE.DirectionalLight;

  // Game mode
  private gamePhase: 'title' | 'playing' | 'paused' = 'title';
  private dialogueOpen = false;

  // Actors & Visuals
  private playerVis: PlayerVisual;
  private npcVisuals: Map<string, { group: THREE.Group; baseY: number; phase: number }> = new Map();
  private vehicleVisuals: Map<'buggy' | 'rover', { vis: VehicleVisual; x: number; y: number; z: number; yaw: number; speed: number }> = new Map();
  private jetVis: JetVisual;
  private jetState: JetFlightState;
  private chestVisuals: Map<string, { vis: ChestVisual; x: number; y: number; z: number; opened: boolean; openAnim: number }> = new Map();

  private beaconLightHead: THREE.Mesh;
  private windsock: THREE.Mesh;

  // Player state
  private mount: MountType = 'foot';
  private cameraMode: CameraMode = '3pp';
  private playerYaw = PLAYER_SPAWN.yaw;
  private camYaw = PLAYER_SPAWN.yaw;
  private camPitch = -0.18;
  private walkDistance = 0;
  private stepCooldown = 0;
  private grounded = true;
  private footMissileCooldown = 0;

  // Camera & Juice
  private camPos = new THREE.Vector3(PLAYER_SPAWN.x, 8, PLAYER_SPAWN.z + 10);
  private camLook = new THREE.Vector3(PLAYER_SPAWN.x, 4, PLAYER_SPAWN.z);
  private trauma = 0;
  private hitstopTimer = 0;
  private titleTime = 0;

  // Missiles & Pooled Particle Ring Buffer
  private missiles: ActiveMissile[] = [];
  private missileGeo = new THREE.CylinderGeometry(0.11, 0.14, 1.1, 6);
  private missileBodyMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.5 });
  private missileTipMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  private readonly MAX_PARTICLES = 180;
  private particles: ParticleItem[] = [];
  private particleCursor = 0;
  private particleMesh: THREE.InstancedMesh;

  // Input state
  private keys = new Set<string>();
  private dragging = false;
  private dragDist = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Loop state
  private frameId = 0;
  private lastTime = performance.now();
  private hudTimer = 0;
  private disposed = false;

  // Event handler refs for cleanup
  private boundResize: () => void;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.sound = new SoundFX();

    // Detect software WebGL strictly per threejs skill
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene + Horizon-Matched Atmospheric Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc9e8f7);
    this.scene.fog = new THREE.FogExp2(0xc9e8f7, 0.0014);

    this.camera = new THREE.PerspectiveCamera(
      65,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.15,
      900
    );

    // Studio RoomEnvironment reflection for metallic vehicles, jet & chests
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm Sun + Cool Sky/Forest Ground Hemisphere Fill
    const hemi = new THREE.HemisphereLight(0xcbeeff, 0x3a523e, 1.0);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d0, 1.95);
    sun.position.set(85, 120, 65);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 320;
    const d = 125;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    this.sunLight = sun;

    // Sun Visual Disc
    const sunDisc = new THREE.Mesh(
      new THREE.BoxGeometry(20, 20, 2),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false })
    );
    sunDisc.position.set(240, 260, -190);
    sunDisc.lookAt(0, 0, 0);
    this.scene.add(sunDisc);

    // Procedural Pixel Textures
    this.textures = createPixelTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Terrain, Lake, Sky, Clouds, Realistic Forests & Colliders
    this.terrain = buildWorldTerrain(this.scene, this.textures);

    // Landmarks & Static Colliders
    const landmarks = buildWorldLandmarks(this.scene, this.textures);
    this.beaconLightHead = landmarks.beaconLightHead;
    this.windsock = landmarks.windsock;

    // Cannon-es Physics World + Spatial Hash Grid for Trees, Rocks & Landmarks
    this.physics = new PhysicsWorld(landmarks.colliders, this.terrain.obstacles, getTerrainHeight);

    // Player Character
    this.playerVis = createPlayerCharacter(this.textures);
    const py = getTerrainHeight(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
    this.playerVis.root.position.set(PLAYER_SPAWN.x, py, PLAYER_SPAWN.z);
    this.scene.add(this.playerVis.root);

    // NPCs (with solid collision cylinders so player/vehicles never walk through them)
    for (const npc of NPC_SPECS) {
      const grp = createNpcCharacter(npc, this.textures);
      const ny = getTerrainHeight(npc.x, npc.z);
      grp.position.set(npc.x, ny, npc.z);
      grp.rotation.y = npc.yaw;
      this.scene.add(grp);
      this.npcVisuals.set(npc.id, { group: grp, baseY: ny, phase: Math.random() * 6 });
      this.physics.addStaticCircle({ x: npc.x, z: npc.z, radius: 0.55, topY: ny + 2.3 });
    }

    // 2 Limited Player-Only Ground Vehicles
    for (const v of GROUND_VEHICLES) {
      const vis = createGroundVehicle(v, this.textures);
      const vy = getTerrainHeight(v.x, v.z);
      vis.root.position.set(v.x, vy, v.z);
      vis.root.rotation.y = v.yaw;
      this.scene.add(vis.root);
      this.physics.registerVehicle(v.id, v.x, vy, v.z);
      this.vehicleVisuals.set(v.id, { vis, x: v.x, y: vy, z: v.z, yaw: v.yaw, speed: 0 });
    }

    // Skyhawk Jet on Runway
    this.jetVis = createSkyhawkJet(this.textures);
    const jy = getTerrainHeight(JET_SPAWN.x, JET_SPAWN.z) + 0.15;
    this.jetState = createInitialJetState(JET_SPAWN.x, jy, JET_SPAWN.z, JET_SPAWN.yaw);
    this.jetVis.root.position.set(this.jetState.x, this.jetState.y, this.jetState.z);
    this.scene.add(this.jetVis.root);

    // 6 Resource Chests (with solid pedestal colliders!)
    for (const chest of CHEST_SPECS) {
      const vis = createResourceChest(chest, this.textures);
      const cy = getTerrainHeight(chest.x, chest.z);
      vis.root.position.set(chest.x, cy, chest.z);
      this.scene.add(vis.root);
      this.chestVisuals.set(chest.id, {
        vis,
        x: chest.x,
        y: cy,
        z: chest.z,
        opened: false,
        openAnim: 0,
      });
      this.physics.addStaticBox({ x: chest.x, y: cy + 0.85, z: chest.z, hx: 1.15, hy: 0.9, hz: 0.95 });
    }

    // Pooled Particle Ring Buffer
    const pGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.MAX_PARTICLES * 3), 3);
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        color: new THREE.Color(0xffffff),
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.boundResize = this.handleResize.bind(this);
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundBlur = this.handleBlur.bind(this);
    this.boundPointerDown = this.handlePointerDown.bind(this);
    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundPointerUp = this.handlePointerUp.bind(this);

    window.addEventListener('resize', this.boundResize);
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.boundPointerDown);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);

    this.updateTitleTour(0);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  public setPhase(phase: 'title' | 'playing' | 'paused'): void {
    const prev = this.gamePhase;
    this.gamePhase = phase;
    if (phase === 'playing' && prev === 'title') {
      this.camYaw = this.playerYaw;
      this.camPitch = -0.16;
      const py = getTerrainHeight(this.physics.playerBody.position.x, this.physics.playerBody.position.z);
      this.camPos.set(
        this.physics.playerBody.position.x + Math.sin(this.camYaw) * 8,
        py + 4.5,
        this.physics.playerBody.position.z + Math.cos(this.camYaw) * 8
      );
      this.camLook.set(this.physics.playerBody.position.x, py + 1.6, this.physics.playerBody.position.z);
    }
    if (phase !== 'playing') {
      this.keys.clear();
      this.dragging = false;
    }
  }

  public setDialogueOpen(open: boolean): void {
    this.dialogueOpen = open;
    if (open) {
      this.keys.clear();
    }
  }

  public setEcoMode(eco: boolean): void {
    this.ecoMode = eco;
    if (!this.isSoftwareGl) {
      this.renderer.setPixelRatio(eco ? 1 : Math.min(window.devicePixelRatio, 1.5));
      this.renderer.shadowMap.enabled = !eco;
      this.sunLight.castShadow = !eco;
    }
  }

  public toggleCameraMode(): void {
    const next = getNextCameraMode(this.cameraMode, this.mount);
    this.cameraMode = next;
    this.syncPlayerVisibility();
    this.callbacks.onMountChanged(this.mount, this.cameraMode);
  }

  public setCameraModeExplicit(mode: CameraMode): void {
    this.cameraMode = normalizeCameraForMount(mode, this.mount);
    this.syncPlayerVisibility();
    this.callbacks.onMountChanged(this.mount, this.cameraMode);
  }

  public triggerManualBarrelRoll(dir: -1 | 1 = 1): void {
    if (this.mount === 'jet' && triggerBarrelRoll(this.jetState, dir)) {
      this.sound.playBarrelRoll();
      this.callbacks.onBarrelRoll();
    }
  }

  public resetWorld(): void {
    this.mount = 'foot';
    this.cameraMode = '3pp';
    this.syncPlayerVisibility();

    const py = getTerrainHeight(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
    this.physics.playerBody.position.set(PLAYER_SPAWN.x, py + 0.8, PLAYER_SPAWN.z);
    this.physics.playerBody.velocity.set(0, 0, 0);
    this.playerYaw = PLAYER_SPAWN.yaw;
    this.camYaw = PLAYER_SPAWN.yaw;
    this.camPitch = -0.16;

    for (const spec of GROUND_VEHICLES) {
      const v = this.vehicleVisuals.get(spec.id);
      const b = this.physics.vehicleBodies.get(spec.id);
      const vy = getTerrainHeight(spec.x, spec.z);
      if (v && b) {
        v.x = spec.x;
        v.y = vy;
        v.z = spec.z;
        v.yaw = spec.yaw;
        v.speed = 0;
        v.vis.root.position.set(spec.x, vy, spec.z);
        v.vis.root.rotation.set(0, spec.yaw, 0);
        b.position.set(spec.x, vy + 0.75, spec.z);
        b.velocity.set(0, 0, 0);
      }
    }

    const jy = getTerrainHeight(JET_SPAWN.x, JET_SPAWN.z) + 0.15;
    this.jetState = createInitialJetState(JET_SPAWN.x, jy, JET_SPAWN.z, JET_SPAWN.yaw);
    this.jetVis.root.position.set(this.jetState.x, this.jetState.y, this.jetState.z);
    this.jetVis.root.rotation.set(0, this.jetState.yaw, 0);

    for (const [id, chest] of this.chestVisuals) {
      chest.opened = false;
      chest.openAnim = 0;
      chest.vis.lidPivot.rotation.x = 0;
      chest.vis.lockCore.visible = true;
      chest.vis.crystalCluster.visible = false;
      chest.vis.beaconBeam.visible = true;
      void id;
    }

    // Clear active missiles
    for (const m of this.missiles) {
      this.scene.remove(m.mesh);
    }
    this.missiles = [];
    this.callbacks.onMountChanged(this.mount, this.cameraMode);
  }

  private syncPlayerVisibility(): void {
    const isFootFpp = this.mount === 'foot' && this.cameraMode === 'fpp';
    this.playerVis.bodyGroup.visible = !isFootFpp;
    this.playerVis.fppLauncher.visible = isFootFpp;
    this.playerVis.root.visible = this.mount === 'foot';
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private handleBlur(): void {
    this.keys.clear();
    this.dragging = false;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.gamePhase === 'playing' || this.gamePhase === 'paused') {
        if (this.dialogueOpen) {
          this.callbacks.onTalkNpc(''); // Close dialogue first
        } else {
          this.callbacks.onTogglePause();
        }
      }
      return;
    }

    if (this.gamePhase !== 'playing' || this.dialogueOpen) return;

    const code = e.code;
    if (!this.keys.has(code)) {
      // Edge-triggered one-shot controls
      if (code === 'KeyV') {
        this.toggleCameraMode();
      } else if (code === 'KeyE') {
        this.handleInteractOrMount();
      } else if (code === 'KeyF') {
        this.fireMissile();
      } else if (code === 'Space') {
        if (this.mount === 'jet') {
          this.fireMissile();
        } else if (this.mount === 'foot' && this.grounded) {
          this.physics.playerBody.velocity.y = 10.5;
          this.grounded = false;
          this.sound.playJump();
        } else if (this.mount === 'buggy' || this.mount === 'rover') {
          this.fireMissile();
        }
      } else if (code === 'KeyQ' || code === 'KeyZ') {
        if (this.mount === 'jet') {
          this.triggerManualBarrelRoll(1);
        }
      } else if (code === 'KeyC' || code === 'KeyR') {
        if (this.mount === 'jet') {
          this.triggerManualBarrelRoll(-1);
        }
      }
    }
    this.keys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handlePointerDown(e: PointerEvent): void {
    if (this.gamePhase !== 'playing' || this.dialogueOpen) return;
    this.dragging = true;
    this.dragDist = 0;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.dragging || this.gamePhase !== 'playing' || this.dialogueOpen) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.dragDist += Math.abs(dx) + Math.abs(dy);

    this.camYaw -= dx * 0.005;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch - dy * 0.004, -0.75, 0.65);

    if (this.mount === 'foot' && this.cameraMode === 'fpp') {
      this.playerYaw = this.camYaw;
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    if (!this.dragging) return;
    this.dragging = false;
    if (e.button === 0 && this.dragDist < 8 && this.gamePhase === 'playing' && !this.dialogueOpen) {
      this.fireMissile();
    }
  }

  public interactOrMount(): void {
    this.handleInteractOrMount();
  }

  private handleInteractOrMount(): void {
    // 1. If currently piloting Jet -> exit smoothly when slow/low, or teleport safely onto runway/nearest land
    if (this.mount === 'jet') {
      if (this.jetState.airborne && this.jetState.y > getTerrainHeight(this.jetState.x, this.jetState.z) + 5.5) {
        this.physics.playerBody.position.set(this.jetState.x - 4.2, Math.max(LAKE_WATER_Y + 0.8, this.jetState.y - 1.5), this.jetState.z);
        this.physics.playerBody.velocity.set(0, -2, 0);
      } else {
        this.jetState.speed = 0;
        this.jetState.throttle = 0;
        this.jetState.airborne = false;
        this.physics.playerBody.position.set(this.jetState.x - 4.2, this.jetState.y + 0.8, this.jetState.z);
        this.physics.playerBody.velocity.set(0, 0, 0);
      }
      this.mount = 'foot';
      this.cameraMode = normalizeCameraForMount(this.cameraMode, 'foot');
      this.syncPlayerVisibility();
      this.sound.playEnterVehicle();
      this.callbacks.onMountChanged(this.mount, this.cameraMode);
      return;
    }

    // 2. If driving ground vehicle -> step out beside vehicle
    if (this.mount === 'buggy' || this.mount === 'rover') {
      const veh = this.vehicleVisuals.get(this.mount)!;
      veh.speed = 0;
      const sideX = veh.x + Math.cos(veh.yaw) * 2.6;
      const sideZ = veh.z - Math.sin(veh.yaw) * 2.6;
      const sideY = getTerrainHeight(sideX, sideZ) + 0.8;
      this.physics.playerBody.position.set(sideX, sideY, sideZ);
      this.physics.playerBody.velocity.set(0, 0, 0);
      this.mount = 'foot';
      this.cameraMode = normalizeCameraForMount(this.cameraMode, 'foot');
      this.syncPlayerVisibility();
      this.sound.playEnterVehicle();
      this.callbacks.onMountChanged(this.mount, this.cameraMode);
      return;
    }

    // 3. On foot: pick nearest interactable (NPC, Vehicle, or Jet)
    const px = this.physics.playerBody.position.x;
    const pz = this.physics.playerBody.position.z;

    let bestTarget:
      | { kind: 'npc'; id: string; dist: number }
      | { kind: 'vehicle'; id: 'buggy' | 'rover'; dist: number }
      | { kind: 'jet'; dist: number }
      | null = null;

    for (const npc of NPC_SPECS) {
      const d = Math.hypot(px - npc.x, pz - npc.z);
      if (d < 5.5 && (!bestTarget || d < bestTarget.dist)) {
        bestTarget = { kind: 'npc', id: npc.id, dist: d };
      }
    }

    for (const [id, v] of this.vehicleVisuals) {
      const d = Math.hypot(px - v.x, pz - v.z);
      if (d < 5.8 && (!bestTarget || d < bestTarget.dist)) {
        bestTarget = { kind: 'vehicle', id, dist: d };
      }
    }

    const jetDist = Math.hypot(px - this.jetState.x, pz - this.jetState.z);
    if (jetDist < 7.5 && (!bestTarget || jetDist < bestTarget.dist)) {
      bestTarget = { kind: 'jet', dist: jetDist };
    }

    if (!bestTarget) return;

    if (bestTarget.kind === 'npc') {
      this.sound.playNpcChirp();
      this.callbacks.onTalkNpc(bestTarget.id);
      return;
    }

    if (bestTarget.kind === 'vehicle') {
      const v = this.vehicleVisuals.get(bestTarget.id)!;
      this.mount = bestTarget.id;
      this.playerYaw = v.yaw;
      this.camYaw = v.yaw;
      this.cameraMode = normalizeCameraForMount(this.cameraMode, bestTarget.id);
      this.syncPlayerVisibility();
      this.sound.playEnterVehicle();
      this.callbacks.onMountChanged(this.mount, this.cameraMode);
      return;
    }

    if (bestTarget.kind === 'jet') {
      this.mount = 'jet';
      this.cameraMode = normalizeCameraForMount(this.cameraMode, 'jet');
      this.syncPlayerVisibility();
      this.sound.playEnterVehicle();
      this.callbacks.onMountChanged(this.mount, this.cameraMode);
    }
  }

  public fireMissile(): void {
    if (this.gamePhase !== 'playing' || this.dialogueOpen) return;

    if (this.mount === 'jet') {
      if (this.jetState.missileCooldown > 0) return;
      this.jetState.missileCooldown = MISSILE_COOLDOWN;
    } else {
      if (this.footMissileCooldown > 0) return;
      this.footMissileCooldown = 0.45;
    }

    this.sound.playMissileLaunch();
    this.callbacks.onMissileFired();

    // Origin & forward vector
    let ox = 0;
    let oy = 0;
    let oz = 0;
    let fx = 0;
    let fy = 0;
    let fz = -1;

    if (this.mount === 'jet') {
      _e1.set(this.jetState.pitch, this.jetState.yaw, this.jetState.bank, 'YXZ');
      _q1.setFromEuler(_e1);
      _v1.set(0, 0, -1).applyQuaternion(_q1).normalize();
      // Alternate left/right wing pylon
      const side = (this.missiles.length % 2 === 0 ? -2.2 : 2.2);
      _v2.set(side, 0.5, -1.2).applyQuaternion(_q1);
      ox = this.jetState.x + _v2.x;
      oy = this.jetState.y + _v2.y;
      oz = this.jetState.z + _v2.z;
      fx = _v1.x;
      fy = _v1.y;
      fz = _v1.z;
    } else {
      // Aim straight along camera look direction from player/vehicle position
      this.camera.getWorldDirection(_v1);
      const basePos =
        this.mount === 'foot'
          ? this.playerVis.root.position
          : this.vehicleVisuals.get(this.mount)!.vis.root.position;
      ox = basePos.x + _v1.x * 1.4;
      oy = basePos.y + 1.55 + _v1.y * 0.6;
      oz = basePos.z + _v1.z * 1.4;
      fx = _v1.x;
      fy = _v1.y;
      fz = _v1.z;
    }

    // Soft target lock on nearest unopened chest in forward cone
    const lock = this.findLockedChest(ox, oy, oz, fx, fy, fz);

    const speed = this.mount === 'jet' ? Math.max(115, this.jetState.speed + 55) : 56;
    const mGroup = new THREE.Group();
    const body = new THREE.Mesh(this.missileGeo, this.missileBodyMat);
    body.rotation.x = Math.PI / 2;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), this.missileTipMat);
    nose.position.z = -0.58;
    mGroup.add(body, nose);
    mGroup.position.set(ox, oy, oz);
    mGroup.lookAt(ox + fx, oy + fy, oz + fz);
    this.scene.add(mGroup);

    this.missiles.push({
      mesh: mGroup,
      x: ox,
      y: oy,
      z: oz,
      vx: fx * speed,
      vy: fy * speed,
      vz: fz * speed,
      life: 2.8,
      targetChestId: lock ? lock.id : null,
    });
  }

  private findLockedChest(
    ox: number,
    oy: number,
    oz: number,
    fx: number,
    fy: number,
    fz: number
  ): { id: string; name: string } | null {
    let best: { id: string; name: string; score: number } | null = null;
    for (const spec of CHEST_SPECS) {
      const ch = this.chestVisuals.get(spec.id);
      if (!ch || ch.opened) continue;
      const dx = ch.x - ox;
      const dy = ch.y + 0.9 - oy;
      const dz = ch.z - oz;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 135 || dist < 1) continue;
      const dot = (dx * fx + dy * fy + dz * fz) / dist;
      if (dot > 0.88) {
        const score = dot * 100 - dist * 0.2;
        if (!best || score > best.score) {
          best = { id: spec.id, name: spec.name, score };
        }
      }
    }
    return best ? { id: best.id, name: best.name } : null;
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    size = 1,
    maxLife = 0.65
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.size = size;
    p.color.setHex(colorHex);
  }

  private spawnBurst(x: number, y: number, z: number, count: number, colorHex: number, speed = 10): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const up = 2 + Math.random() * speed;
      const horiz = (0.3 + Math.random() * 0.7) * speed;
      this.spawnParticle(
        x,
        y,
        z,
        Math.cos(ang) * horiz,
        up,
        Math.sin(ang) * horiz,
        i % 2 === 0 ? colorHex : 0xfacc15,
        1.1 + Math.random() * 0.9,
        0.55 + Math.random() * 0.45
      );
    }
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.08);

    this.updateAmbientWorld(dt);

    if (this.gamePhase === 'title') {
      this.updateTitleTour(dt);
    } else if (this.gamePhase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        this.updateSimulation(dt);
      }
      this.updateCamera(dt);
      this.updateParticles(dt);

      this.hudTimer += dt;
      if (this.hudTimer >= 0.1) {
        this.hudTimer = 0;
        this.emitHudSnapshot();
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private updateAmbientWorld(dt: number): void {
    // Animate lake ripples & drifting sky clouds
    this.terrain.lakeTexture.offset.x = (this.terrain.lakeTexture.offset.x - dt * 0.04) % 1;
    this.terrain.lakeTexture.offset.y = (this.terrain.lakeTexture.offset.y + dt * 0.02) % 1;
    this.terrain.cloudGroup.position.x = Math.sin(performance.now() * 0.00004) * 35;

    // Spin lighthouse beacon & windsock flutter
    this.beaconLightHead.rotation.y += dt * 1.4;
    this.windsock.rotation.y = Math.sin(performance.now() * 0.004) * 0.25;

    // Gentle NPC idle bob
    const t = performance.now() * 0.0025;
    for (const [, npc] of this.npcVisuals) {
      npc.group.position.y = npc.baseY + Math.sin(t + npc.phase) * 0.04;
    }

    // Chest lid animation
    for (const [, ch] of this.chestVisuals) {
      if (ch.opened && ch.openAnim < 1) {
        ch.openAnim = Math.min(1, ch.openAnim + dt * 3.2);
        ch.vis.lidPivot.rotation.x = ch.openAnim * 1.55;
      }
      if (!ch.opened) {
        ch.vis.lockCore.rotation.y += dt * 2.1;
      } else {
        ch.vis.crystalCluster.rotation.y += dt * 1.5;
      }
    }
  }

  private updateTitleTour(dt: number): void {
    this.titleTime += dt;
    const ang = this.titleTime * 0.14;
    const r = 68;
    const cx = Math.sin(ang) * r - 10;
    const cz = Math.cos(ang) * r - 4;
    this.camera.position.set(cx, 28 + Math.sin(this.titleTime * 0.4) * 4, cz);
    this.camera.lookAt(-12, 5, -6);
  }

  private getWalkableFloorY(x: number, z: number): number {
    let floorY = getTerrainHeight(x, z);
    // Wooden Lake Pier Dock surface (-28..-9, -24..-20)
    if (x >= -28.2 && x <= -8.8 && z >= -23.9 && z <= -20.1) {
      floorY = Math.max(floorY, 2.6);
    }
    return floorY;
  }

  private resolveActorMutualCollisions(
    x: number,
    y: number,
    z: number,
    radius: number,
    ignoreMount: MountType
  ): { x: number; z: number; collided: boolean } {
    let rx = x;
    let rz = z;
    let collided = false;

    // Keep parked vehicles solidly collidable
    for (const [vid, v] of this.vehicleVisuals) {
      if (vid === ignoreMount) continue;
      const minD = radius + 1.65;
      const dx = rx - v.x;
      const dz = rz - v.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && Math.abs(y - v.y) < 2.2) {
        collided = true;
        const d = Math.sqrt(d2) || 0.001;
        const push = minD - d;
        rx += (dx / d) * push;
        rz += (dz / d) * push;
      }
    }

    // Keep Skyhawk Jet fuselage & wing core solidly collidable
    if (ignoreMount !== 'jet' && Math.abs(y - this.jetState.y) < 3.0) {
      const minD = radius + 3.2;
      const dx = rx - this.jetState.x;
      const dz = rz - this.jetState.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD) {
        collided = true;
        const d = Math.sqrt(d2) || 0.001;
        const push = minD - d;
        rx += (dx / d) * push;
        rz += (dz / d) * push;
      }
    }

    return { x: rx, z: rz, collided };
  }

  private updateSimulation(dt: number): void {
    if (this.footMissileCooldown > 0) {
      this.footMissileCooldown = Math.max(0, this.footMissileCooldown - dt);
    }

    const lookLeft = this.keys.has('ArrowLeft');
    const lookRight = this.keys.has('ArrowRight');
    const lookUp = this.keys.has('ArrowUp');
    const lookDown = this.keys.has('ArrowDown');

    if (this.mount === 'foot') {
      if (lookLeft) this.camYaw += 2.1 * dt;
      if (lookRight) this.camYaw -= 2.1 * dt;
      if (lookUp) this.camPitch = THREE.MathUtils.clamp(this.camPitch + 1.4 * dt, -0.75, 0.65);
      if (lookDown) this.camPitch = THREE.MathUtils.clamp(this.camPitch - 1.4 * dt, -0.75, 0.65);
    }

    if (this.mount === 'foot') {
      this.stepFootMovement(dt);
    } else if (this.mount === 'buggy' || this.mount === 'rover') {
      this.stepVehicleMovement(this.mount, dt);
    } else if (this.mount === 'jet') {
      this.stepJetMovement(dt);
    }

    // Keep unoccupied vehicles stationary so they don't drift
    for (const [vid, body] of this.physics.vehicleBodies) {
      if (vid !== this.mount) {
        body.velocity.set(0, 0, 0);
        const veh = this.vehicleVisuals.get(vid)!;
        body.position.set(veh.x, veh.y + 0.72, veh.z);
      }
    }

    // Step Cannon-es world after setting frame velocities
    this.physics.step(dt);

    if (this.mount === 'foot') {
      const body = this.physics.playerBody;
      const floorY = this.getWalkableFloorY(body.position.x, body.position.z);
      const footBaseY = body.position.y - 0.55;

      // Hard penetration prevention against trees, rocks, landmarks, chests, NPCs, vehicles, and jet
      const resStatic = this.physics.resolveSolidObstacles(body.position.x, footBaseY, body.position.z, 0.62, 1.9);
      const resMutual = this.resolveActorMutualCollisions(resStatic.x, footBaseY, resStatic.z, 0.62, 'foot');
      body.position.x = resMutual.x;
      body.position.z = resMutual.z;

      if (body.position.y <= floorY + 0.58) {
        body.position.y = floorY + 0.55;
        if (body.velocity.y < 0) body.velocity.y = 0;
        this.grounded = true;
      } else {
        this.grounded = false;
      }
      this.playerVis.root.position.set(body.position.x, body.position.y - 0.55, body.position.z);
      this.playerVis.root.rotation.y = this.cameraMode === 'fpp' ? this.camYaw : this.playerYaw;
    } else if (this.mount === 'buggy' || this.mount === 'rover') {
      const veh = this.vehicleVisuals.get(this.mount)!;
      const body = this.physics.vehicleBodies.get(this.mount)!;
      const resStatic = this.physics.resolveSolidObstacles(body.position.x, veh.y, body.position.z, 1.65, 2.0);
      const resMutual = this.resolveActorMutualCollisions(resStatic.x, veh.y, resStatic.z, 1.65, this.mount);
      if (resStatic.collided || resMutual.collided) {
        body.position.x = resMutual.x;
        body.position.z = resMutual.z;
        veh.speed *= 0.25;
      }
      veh.x = body.position.x;
      veh.z = body.position.z;
      const groundY = Math.max(0.4, getTerrainHeight(veh.x, veh.z));
      veh.y = groundY;
      body.position.y = groundY + 0.72;
      const fx = -Math.sin(veh.yaw);
      const fz = -Math.cos(veh.yaw);
      const aheadY = getTerrainHeight(veh.x + fx * 1.6, veh.z + fz * 1.6);
      const pitchSlope = Math.atan2(aheadY - groundY, 1.6) * 0.65;
      veh.vis.root.position.set(veh.x, veh.y, veh.z);
      veh.vis.root.rotation.set(pitchSlope, veh.yaw, 0, 'YXZ');
      this.physics.playerBody.position.set(veh.x, veh.y + 1.2, veh.z);
    }

    // Update missiles & check collisions with chests / solids / terrain
    this.updateMissiles(dt);

    // Check Biome Discovery
    const activePos = this.getActivePosition();
    const biome = getBiomeAt(activePos.x, activePos.z);
    if (biome !== 'forest' && biome !== 'lake') {
      this.callbacks.onBiomeVisited(biome);
    }
  }

  private stepFootMovement(dt: number): void {
    const body = this.physics.playerBody;
    if (this.dialogueOpen) {
      body.velocity.x = 0;
      body.velocity.z = 0;
      return;
    }

    const fwd = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const strafe = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    const moveSpeed = sprint ? 14.5 : 10.5;
    let moveX = 0;
    let moveZ = 0;
    if (fwd !== 0 || strafe !== 0) {
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      moveX = -sinY * fwd + cosY * strafe;
      moveZ = -cosY * fwd - sinY * strafe;
      const len = Math.hypot(moveX, moveZ) || 1;
      moveX /= len;
      moveZ /= len;

      const targetYaw = Math.atan2(-moveX, -moveZ);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * (1 - Math.exp(-12 * dt));
    }

    body.velocity.x = moveX * moveSpeed;
    body.velocity.z = moveZ * moveSpeed;
    if (this.grounded && body.velocity.y < 0) {
      body.velocity.y = 0;
    }

    // Clamp to surrounding continental mountain border
    const dist = Math.hypot(body.position.x, body.position.z);
    if (dist > WORLD_RADIUS - 12) {
      const s = (WORLD_RADIUS - 12) / dist;
      body.position.x *= s;
      body.position.z *= s;
    }

    const inLakeNow = isInLake(body.position.x, body.position.z);

    // Distance-synced walk gait
    const planarSpeed = Math.hypot(body.velocity.x, body.velocity.z);
    if (planarSpeed > 0.4 && this.grounded) {
      this.walkDistance += planarSpeed * dt;
      const swing = Math.sin(this.walkDistance * 2.1) * 0.55;
      this.playerVis.leftLeg.rotation.x = swing;
      this.playerVis.rightLeg.rotation.x = -swing;
      this.playerVis.leftArm.rotation.x = -swing * 0.7;
      this.playerVis.rightArm.rotation.x = swing * 0.7;

      this.stepCooldown -= dt;
      if (this.stepCooldown <= 0) {
        this.stepCooldown = sprint ? 0.24 : 0.35;
        this.sound.playStep();
        if (inLakeNow) {
          this.spawnBurst(body.position.x, LAKE_WATER_Y + 0.1, body.position.z, 4, 0x7dd3fc, 4);
        }
      }
    } else {
      this.playerVis.leftLeg.rotation.x *= 0.8;
      this.playerVis.rightLeg.rotation.x *= 0.8;
      this.playerVis.leftArm.rotation.x *= 0.8;
      this.playerVis.rightArm.rotation.x *= 0.8;
    }
  }

  private stepVehicleMovement(id: 'buggy' | 'rover', dt: number): void {
    const spec = GROUND_VEHICLES.find((v) => v.id === id)!;
    const veh = this.vehicleVisuals.get(id)!;
    const body = this.physics.vehicleBodies.get(id)!;

    const throttle = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const steer = (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);
    const turbo = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 1.25 : 1.0;

    if (throttle !== 0) {
      veh.speed += throttle * spec.accel * turbo * dt;
    } else {
      veh.speed *= Math.exp(-3.2 * dt);
    }
    const maxS = spec.maxSpeed * turbo;
    veh.speed = THREE.MathUtils.clamp(veh.speed, -maxS * 0.45, maxS);

    if (Math.abs(veh.speed) > 0.6 && steer !== 0) {
      const dir = veh.speed >= 0 ? 1 : -1;
      veh.yaw += steer * spec.turnSpeed * dir * dt;
    }

    const fx = -Math.sin(veh.yaw);
    const fz = -Math.cos(veh.yaw);
    body.velocity.x = fx * veh.speed;
    body.velocity.z = fz * veh.speed;

    // Prevent driving into deep center of lake
    const nextY = getTerrainHeight(body.position.x, body.position.z);
    if (nextY < 0.75) {
      body.velocity.x *= -0.5;
      body.velocity.z *= -0.5;
      veh.speed *= -0.4;
    }

    // Clamp to surrounding continental mountain border
    const dist = Math.hypot(body.position.x, body.position.z);
    if (dist > WORLD_RADIUS - 14) {
      const s = (WORLD_RADIUS - 14) / dist;
      body.position.x *= s;
      body.position.z *= s;
      veh.speed *= 0.4;
    }

    const groundY = Math.max(0.75, nextY);
    body.position.y = groundY + 0.72;
    body.velocity.y = 0;

    veh.x = body.position.x;
    veh.y = groundY;
    veh.z = body.position.z;

    for (const w of veh.vis.wheels) {
      w.rotation.x -= (veh.speed * dt) / 0.48;
    }

    if (Math.abs(veh.speed) > 10 && Math.random() < 0.35) {
      this.spawnParticle(
        veh.x - fx * 1.4 + (Math.random() - 0.5),
        veh.y + 0.25,
        veh.z - fz * 1.4 + (Math.random() - 0.5),
        (Math.random() - 0.5) * 1.5,
        1.2,
        (Math.random() - 0.5) * 1.5,
        0xd6c49a,
        0.9,
        0.45
      );
    }

    this.physics.playerBody.position.set(veh.x, veh.y + 1.2, veh.z);
    this.playerYaw = veh.yaw;
  }

  private stepJetMovement(dt: number): void {
    const input = {
      throttleUp: this.keys.has('KeyW'),
      throttleDown: this.keys.has('KeyS'),
      pitchUp: this.keys.has('ArrowUp'),
      pitchDown: this.keys.has('ArrowDown'),
      yawLeft: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
      yawRight: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
      rollLeft: false,
      rollRight: false,
      boost: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
    };

    if (this.dragging && !input.pitchUp && !input.pitchDown && this.jetState.airborne) {
      if (this.camPitch > 0.08) input.pitchUp = true;
      else if (this.camPitch < -0.25) input.pitchDown = true;
    }

    stepJetFlight(this.jetState, input, dt, getTerrainHeight, WORLD_RADIUS);

    // Prevent Jet from passing through Lighthouse, Hangar, Cottages, Spires, or Tall Trees!
    const jetCol = this.physics.resolveJetObstacles(this.jetState.x, this.jetState.y, this.jetState.z, 2.5);
    if (jetCol.hit) {
      this.jetState.x = jetCol.x;
      this.jetState.y = Math.max(jetCol.y, getTerrainHeight(jetCol.x, jetCol.z) + 0.75);
      this.jetState.z = jetCol.z;
      this.jetState.speed = Math.max(0, this.jetState.speed * 0.65);
      this.trauma = Math.min(1, this.trauma + 0.3);
    }

    this.jetVis.root.position.set(this.jetState.x, this.jetState.y, this.jetState.z);
    this.jetVis.root.rotation.set(this.jetState.pitch, this.jetState.yaw, this.jetState.bank, 'YXZ');

    const thrustScale = 0.25 + (this.jetState.speed / 92) * 1.25 + (input.boost ? 0.5 : 0);
    this.jetVis.afterburner.scale.set(0.65, thrustScale, 0.65);
    this.jetVis.afterburner.visible = this.jetState.speed > 4;

    if (this.jetState.speed > 26 && Math.random() < 0.6) {
      _e1.set(this.jetState.pitch, this.jetState.yaw, this.jetState.bank, 'YXZ');
      _q1.setFromEuler(_e1);
      _v1.set(0, 0.8, 3.8).applyQuaternion(_q1);
      this.spawnParticle(
        this.jetState.x + _v1.x,
        this.jetState.y + _v1.y,
        this.jetState.z + _v1.z,
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2,
        input.boost ? 0x38bdf8 : 0xf97316,
        1.1,
        0.32
      );
    }

    this.physics.playerBody.position.set(this.jetState.x, this.jetState.y, this.jetState.z);
  }

  private updateMissiles(dt: number): void {
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.life -= dt;

      if (m.targetChestId) {
        const ch = this.chestVisuals.get(m.targetChestId);
        if (ch && !ch.opened) {
          _v1.set(ch.x - m.x, ch.y + 0.9 - m.y, ch.z - m.z).normalize();
          const spd = Math.hypot(m.vx, m.vy, m.vz);
          m.vx = THREE.MathUtils.lerp(m.vx, _v1.x * spd, 7.5 * dt);
          m.vy = THREE.MathUtils.lerp(m.vy, _v1.y * spd, 7.5 * dt);
          m.vz = THREE.MathUtils.lerp(m.vz, _v1.z * spd, 7.5 * dt);
        }
      }

      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.z += m.vz * dt;
      m.mesh.position.set(m.x, m.y, m.z);
      m.mesh.lookAt(m.x + m.vx, m.y + m.vy, m.z + m.vz);

      if (Math.random() < 0.8) {
        this.spawnParticle(m.x, m.y, m.z, 0, 0.8, 0, 0xf1f5f9, 0.85, 0.35);
      }

      let hit = false;
      for (const spec of CHEST_SPECS) {
        const ch = this.chestVisuals.get(spec.id);
        if (!ch || ch.opened) continue;
        if (checkMissileHit({ x: m.x, y: m.y, z: m.z }, { x: ch.x, y: ch.y + 0.9, z: ch.z }, 4.6)) {
          ch.opened = true;
          ch.vis.lockCore.visible = false;
          ch.vis.crystalCluster.visible = true;
          ch.vis.beaconBeam.visible = false;
          this.spawnBurst(ch.x, ch.y + 1.2, ch.z, 26, spec.accentColor, 14);
          this.sound.playChestExplosion();
          this.hitstopTimer = 0.05;
          this.trauma = Math.min(1, this.trauma + 0.7);
          this.callbacks.onChestOpened(spec.id);
          hit = true;
          break;
        }
      }

      // Solid obstacle / terrain / lake impact (never pass through buildings, rocks, or trees)
      if (!hit) {
        const floorY = Math.max(LAKE_WATER_Y, getTerrainHeight(m.x, m.z));
        if (m.y <= floorY + 0.25 || this.physics.checkMissileSolidHit(m.x, m.y, m.z) || m.life <= 0) {
          this.spawnBurst(m.x, Math.max(floorY + 0.3, m.y), m.z, 10, 0xf97316, 8);
          hit = true;
        }
      }

      if (hit) {
        this.scene.remove(m.mesh);
        this.missiles.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const ratio = p.life / p.maxLife;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.scale.setScalar(p.size * ratio);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateCamera(dt: number): void {
    const k = 1 - Math.exp(-10 * dt);

    if (this.mount === 'jet') {
      _e1.set(this.jetState.pitch, this.jetState.yaw, this.jetState.bank, 'YXZ');
      _q1.setFromEuler(_e1);

      if (this.cameraMode === 'cockpit') {
        // True 3D Jet Cockpit View: locked inside canopy, rotates 1:1 with barrel rolls!
        this.jetVis.cockpitAnchor.getWorldPosition(_v1);
        _v2.set(0, 0.05, -24).applyQuaternion(_q1).add(_v1);
        this.camera.position.copy(_v1);
        this.camera.quaternion.copy(_q1);
        const targetFov = 70 + (this.jetState.speed / 118) * 14;
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 6 * dt);
        this.camera.updateProjectionMatrix();
      } else {
        // Jet 3PP Chase Cam
        _v1.set(0, 3.6, 11.5).applyQuaternion(_q1);
        _v2.set(this.jetState.x + _v1.x, Math.max(getTerrainHeight(this.jetState.x, this.jetState.z) + 1.5, this.jetState.y + _v1.y), this.jetState.z + _v1.z);
        _v3.set(0, 0.8, -12).applyQuaternion(_q1).add(this.jetVis.root.position);
        this.camPos.lerp(_v2, k);
        this.camLook.lerp(_v3, k);
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camLook);
        const targetFov = 66 + (this.jetState.speed / 118) * 16;
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 6 * dt);
        this.camera.updateProjectionMatrix();
      }
    } else if (this.mount === 'buggy' || this.mount === 'rover') {
      const veh = this.vehicleVisuals.get(this.mount)!;
      if (this.cameraMode === 'fpp') {
        const eyeY = this.mount === 'rover' ? 1.85 : 1.52;
        const fwdOffset = this.mount === 'rover' ? -0.45 : -0.15;
        const sinY = Math.sin(veh.yaw);
        const cosY = Math.cos(veh.yaw);
        this.camera.position.set(veh.x - sinY * fwdOffset, veh.y + eyeY, veh.z - cosY * fwdOffset);
        _v1.set(
          this.camera.position.x - sinY * 18,
          this.camera.position.y + Math.sin(this.camPitch) * 6,
          this.camera.position.z - cosY * 18
        );
        this.camera.lookAt(_v1);
      } else {
        const orbitYaw = veh.yaw + (this.keys.has('ArrowLeft') || this.keys.has('ArrowRight') || this.dragging ? this.camYaw - veh.yaw : 0);
        if (!this.dragging) {
          this.camYaw += (veh.yaw - this.camYaw) * (1 - Math.exp(-3.5 * dt));
        }
        const dist = 7.8;
        const tx = veh.x + Math.sin(orbitYaw) * dist;
        const tz = veh.z + Math.cos(orbitYaw) * dist;
        const ty = Math.max(getTerrainHeight(tx, tz) + 1.4, veh.y + 3.6 - this.camPitch * 3.5);
        this.camPos.lerp(_v1.set(tx, ty, tz), k);
        this.camLook.lerp(_v2.set(veh.x, veh.y + 1.3, veh.z), k);
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camLook);
      }
      if (Math.abs(this.camera.fov - 65) > 0.2) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 65, 6 * dt);
        this.camera.updateProjectionMatrix();
      }
    } else {
      // On foot
      const px = this.playerVis.root.position.x;
      const py = this.playerVis.root.position.y;
      const pz = this.playerVis.root.position.z;

      if (this.cameraMode === 'fpp') {
        this.camera.position.set(px, py + 1.72, pz);
        const cosP = Math.cos(this.camPitch);
        const lx = px - Math.sin(this.camYaw) * cosP * 14;
        const ly = py + 1.72 + Math.sin(this.camPitch) * 14;
        const lz = pz - Math.cos(this.camYaw) * cosP * 14;
        this.camera.lookAt(lx, ly, lz);

        // Position FPP wrist launcher relative to camera
        this.camera.getWorldDirection(_v1);
        _v2.set(0.32, -0.26, -0.55).applyQuaternion(this.camera.quaternion).add(this.camera.position);
        this.playerVis.fppLauncher.position.copy(_v2);
        this.playerVis.fppLauncher.quaternion.copy(this.camera.quaternion);
      } else {
        const dist = 7.4;
        const cosP = Math.cos(this.camPitch);
        const tx = px + Math.sin(this.camYaw) * cosP * dist;
        const tz = pz + Math.cos(this.camYaw) * cosP * dist;
        const groundAtCam = getTerrainHeight(tx, tz);
        const ty = Math.max(groundAtCam + 1.2, py + 2.4 - Math.sin(this.camPitch) * dist);
        this.camPos.lerp(_v1.set(tx, ty, tz), k);
        this.camLook.lerp(_v2.set(px, py + 1.55, pz), k);
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camLook);
      }
      if (Math.abs(this.camera.fov - 65) > 0.2) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 65, 6 * dt);
        this.camera.updateProjectionMatrix();
      }
    }

    // Decaying trauma^2 camera shake
    if (this.trauma > 0) {
      const shake = this.trauma * this.trauma * 0.45;
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
      this.trauma = Math.max(0, this.trauma - dt * 1.9);
    }
  }

  private getActivePosition(): { x: number; y: number; z: number; yaw: number; speed: number } {
    if (this.mount === 'jet') {
      return {
        x: this.jetState.x,
        y: this.jetState.y,
        z: this.jetState.z,
        yaw: this.jetState.yaw,
        speed: this.jetState.speed,
      };
    }
    if (this.mount === 'buggy' || this.mount === 'rover') {
      const v = this.vehicleVisuals.get(this.mount)!;
      return { x: v.x, y: v.y, z: v.z, yaw: v.yaw, speed: Math.abs(v.speed) };
    }
    const p = this.playerVis.root.position;
    const body = this.physics.playerBody;
    return {
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: this.camYaw,
      speed: Math.hypot(body.velocity.x, body.velocity.z),
    };
  }

  private emitHudSnapshot(): void {
    const pos = this.getActivePosition();
    const biome = getBiomeAt(pos.x, pos.z);

    // Check forward lock-on chest
    this.camera.getWorldDirection(_v1);
    const lock = this.findLockedChest(
      this.camera.position.x,
      this.camera.position.y,
      this.camera.position.z,
      _v1.x,
      _v1.y,
      _v1.z
    );

    // Nearby context prompt when on foot (closest match to handleInteractOrMount)
    let nearbyPrompt: HudSnapshot['nearbyPrompt'] = null;
    if (this.mount === 'foot') {
      let bestDist = Infinity;
      for (const npc of NPC_SPECS) {
        const d = Math.hypot(pos.x - npc.x, pos.z - npc.z);
        if (d < 5.5 && d < bestDist) {
          bestDist = d;
          nearbyPrompt = {
            type: 'npc',
            id: npc.id,
            label: `Talk to ${npc.name}`,
            sublabel: npc.role,
          };
        }
      }
      for (const spec of GROUND_VEHICLES) {
        const v = this.vehicleVisuals.get(spec.id)!;
        const d = Math.hypot(pos.x - v.x, pos.z - v.z);
        if (d < 5.8 && d < bestDist) {
          bestDist = d;
          nearbyPrompt = {
            type: 'vehicle',
            id: spec.id,
            label: `Drive ${spec.name}`,
            sublabel: 'Player-Only Vehicle (1 of 2)',
          };
        }
      }
      const jetD = Math.hypot(pos.x - this.jetState.x, pos.z - this.jetState.z);
      if (jetD < 8.0 && jetD < bestDist) {
        bestDist = jetD;
        nearbyPrompt = {
          type: 'jet',
          id: 'skyhawk',
          label: 'Pilot Skyhawk VX-9 Jet',
          sublabel: 'High-Speed Flight · Cockpit · Missiles',
        };
      }
      if (!nearbyPrompt) {
        for (const spec of CHEST_SPECS) {
          const ch = this.chestVisuals.get(spec.id);
          if (ch && !ch.opened && Math.hypot(pos.x - ch.x, pos.z - ch.z) < 9.5) {
            nearbyPrompt = {
              type: 'chest',
              id: spec.id,
              label: `Sealed ${spec.name}`,
              sublabel: 'Fire Missile [F or Click] to Crack Open',
            };
            break;
          }
        }
      }
    }

    this.callbacks.onHudUpdate({
      mount: this.mount,
      cameraMode: this.cameraMode,
      biome,
      speed: Math.round(pos.speed * 2.2),
      altitude: Math.max(0, Math.round(pos.y)),
      inLake: isInLake(pos.x, pos.z),
      barrelRollActive: this.mount === 'jet' && this.jetState.barrelRollActive,
      missileCooldown: this.mount === 'jet' ? this.jetState.missileCooldown : this.footMissileCooldown,
      lockedChestName: lock ? lock.name : null,
      nearbyPrompt,
      playerX: pos.x,
      playerZ: pos.z,
      playerYaw: pos.yaw,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    this.renderer.domElement.removeEventListener('pointerdown', this.boundPointerDown);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);

    this.textures.dispose();
    this.sound.dispose();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material?.dispose();
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
