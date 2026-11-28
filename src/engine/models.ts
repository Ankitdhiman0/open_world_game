import * as THREE from 'three';
import {
  ChestSpec,
  GroundVehicleSpec,
  NpcSpec,
  getTerrainHeight,
} from '../game/worldData';
import { PixelTextureSet } from './pixelTextures';

export interface PlayerVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  fppLauncher: THREE.Group;
}

export interface VehicleVisual {
  id: 'buggy' | 'rover';
  root: THREE.Group;
  wheels: THREE.Mesh[];
  beacon?: THREE.Mesh;
}

export interface JetVisual {
  root: THREE.Group;
  afterburner: THREE.Mesh;
  cockpitAnchor: THREE.Object3D;
  cockpitDashScreen: THREE.Mesh;
  leftMissile: THREE.Mesh;
  rightMissile: THREE.Mesh;
}

export interface ChestVisual {
  id: string;
  root: THREE.Group;
  lidPivot: THREE.Group;
  lockCore: THREE.Mesh;
  crystalCluster: THREE.Group;
  beaconBeam: THREE.Mesh;
}

function addContactShadow(parent: THREE.Group, radius: number, tex: THREE.CanvasTexture): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.03;
  parent.add(mesh);
  return mesh;
}

export function createPlayerCharacter(textures: PixelTextureSet): PlayerVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  addContactShadow(root, 0.75, textures.contactShadow);

  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    map: textures.metal,
    roughness: 0.65,
    metalness: 0.1,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf3c6a5, roughness: 0.75 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.18,
    metalness: 0.65,
  });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.4 });

  // Legs (pivot at hip y = 0.75)
  const legGeo = new THREE.BoxGeometry(0.24, 0.75, 0.26);
  legGeo.translate(0, -0.375, 0);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.16, 0.75, 0);
  leftLeg.castShadow = true;
  const bootGeo = new THREE.BoxGeometry(0.26, 0.18, 0.32);
  const leftBoot = new THREE.Mesh(bootGeo, bootMat);
  leftBoot.position.set(0, -0.66, -0.02);
  leftLeg.add(leftBoot);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.16, 0.75, 0);
  rightLeg.castShadow = true;
  const rightBoot = new THREE.Mesh(bootGeo, bootMat);
  rightBoot.position.set(0, -0.66, -0.02);
  rightLeg.add(rightBoot);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.36), jacketMat);
  torso.position.set(0, 1.12, 0);
  torso.castShadow = true;

  // Rocket Backpack
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.24), packMat);
  backpack.position.set(0, 1.14, 0.28);
  const launcherTube = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.48, 8), packMat);
  launcherTube.rotation.x = Math.PI / 6;
  launcherTube.position.set(0.16, 1.44, 0.26);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.2, 0.64, 0.22);
  armGeo.translate(0, -0.26, 0);
  const leftArm = new THREE.Mesh(armGeo, jacketMat);
  leftArm.position.set(-0.42, 1.4, 0);
  const rightArm = new THREE.Mesh(armGeo, jacketMat);
  rightArm.position.set(0.42, 1.4, 0);

  // Head + Pilot Visor
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), skinMat);
  head.position.set(0, 1.72, 0);
  head.castShadow = true;
  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.2, 0.52), packMat);
  helmet.position.set(0, 1.9, 0);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.12), visorMat);
  visor.position.set(0, 1.75, -0.23);

  bodyGroup.add(leftLeg, rightLeg, torso, backpack, launcherTube, leftArm, rightArm, head, helmet, visor);

  // First-person micro missile wrist-pod (shown only in FPP on foot)
  const fppLauncher = new THREE.Group();
  const podBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.14, 0.45),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.6 })
  );
  const podTip = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.16, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.4, roughness: 0.3 })
  );
  podTip.position.z = -0.24;
  fppLauncher.add(podBody, podTip);
  fppLauncher.visible = false;
  root.add(fppLauncher);

  return { root, bodyGroup, leftLeg, rightLeg, leftArm, rightArm, fppLauncher };
}

export function createNpcCharacter(spec: NpcSpec, textures: PixelTextureSet): THREE.Group {
  const root = new THREE.Group();
  addContactShadow(root, 0.7, textures.contactShadow);

  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: spec.shirtColor,
    roughness: 0.72,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0c097, roughness: 0.78 });
  const hatMat = new THREE.MeshStandardMaterial({ color: spec.hatColor, roughness: 0.65 });
  const badgeMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.6,
  });

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.24), pantsMat);
  leftLeg.position.set(-0.15, 0.36, 0);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.24), pantsMat);
  rightLeg.position.set(0.15, 0.36, 0);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.72, 0.34), shirtMat);
  torso.position.set(0, 1.08, 0);
  torso.castShadow = true;

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.2), shirtMat);
  leftArm.position.set(-0.39, 1.08, 0);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.2), shirtMat);
  rightArm.position.set(0.39, 1.08, 0);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), skinMat);
  head.position.set(0, 1.68, 0);
  head.castShadow = true;

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
  const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.04), eyeMat);
  leftEye.position.set(-0.1, 1.7, -0.23);
  const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.04), eyeMat);
  rightEye.position.set(0.1, 1.7, -0.23);

  const hatBrim = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.1, 0.64), hatMat);
  hatBrim.position.set(0, 1.92, 0);
  const hatCrown = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.22, 0.44), hatMat);
  hatCrown.position.set(0, 2.04, 0);

  root.add(leftLeg, rightLeg, torso, leftArm, rightArm, head, leftEye, rightEye, hatBrim, hatCrown);
  return root;
}

export function createGroundVehicle(spec: GroundVehicleSpec, textures: PixelTextureSet): VehicleVisual {
  const root = new THREE.Group();
  addContactShadow(root, spec.id === 'rover' ? 2.2 : 1.85, textures.contactShadow);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: spec.primaryColor,
    map: textures.metal,
    roughness: 0.42,
    metalness: 0.32,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.5 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92, metalness: 0.05 });
  const hubMat = new THREE.MeshStandardMaterial({ color: spec.accentColor, roughness: 0.3, metalness: 0.6 });
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });

  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.38, 12);
  wheelGeo.rotateZ(Math.PI / 2);

  const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.4, 8);
  hubGeo.rotateZ(Math.PI / 2);

  const addWheel = (wx: number, wy: number, wz: number) => {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, wy, wz);
    w.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, hubMat);
    w.add(hub);
    root.add(w);
    wheels.push(w);
  };

  if (spec.id === 'buggy') {
    // 9-part Crimson Trail Buggy
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.5, 3.2), bodyMat);
    chassis.position.set(0, 0.68, 0);
    chassis.castShadow = true;

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.34, 1.05), bodyMat);
    hood.position.set(0, 0.94, -1.0);

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.22, 0.26), frameMat);
    bumper.position.set(0, 0.55, -1.68);

    const rollBarRear = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.85, 0.14), frameMat);
    rollBarRear.position.set(0, 1.35, 0.72);
    const rollBarTop = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.12, 1.25), frameMat);
    rollBarTop.position.set(0, 1.76, 0.15);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.55), frameMat);
    seat.position.set(0, 1.0, 0.42);

    const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.035, 6, 10), frameMat);
    steeringWheel.position.set(0, 1.15, -0.45);
    steeringWheel.rotation.x = -0.4;

    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.12), lightMat);
    headL.position.set(-0.56, 0.82, -1.6);
    const headR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.12), lightMat);
    headR.position.set(0.56, 0.82, -1.6);

    root.add(chassis, hood, bumper, rollBarRear, rollBarTop, seat, steeringWheel, headL, headR);

    addWheel(-1.02, 0.48, -1.08);
    addWheel(1.02, 0.48, -1.08);
    addWheel(-1.02, 0.48, 1.08);
    addWheel(1.02, 0.48, 1.08);

    return { id: spec.id, root, wheels };
  } else {
    // 10-part Amber Utility Rover (6x6 expedition rig)
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.72, 3.9), bodyMat);
    hull.position.set(0, 0.82, 0);
    hull.castShadow = true;

    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 1.45), bodyMat);
    cab.position.set(0, 1.5, -0.45);
    cab.castShadow = true;

    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(1.66, 0.44, 0.08),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.12,
        metalness: 0.7,
        transparent: true,
        opacity: 0.55,
      })
    );
    windshield.position.set(0, 1.54, -1.19);

    const cargoRack = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.45, 1.35),
      new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.85 })
    );
    cargoRack.position.set(0, 1.38, 1.15);

    const bullbar = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.34, 0.25), frameMat);
    bullbar.position.set(0, 0.72, -2.02);

    const beacon = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.22, 0.24),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      })
    );
    beacon.position.set(0, 1.98, -0.45);

    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.1), lightMat);
    headL.position.set(-0.68, 0.88, -1.96);
    const headR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.1), lightMat);
    headR.position.set(0.68, 0.88, -1.96);

    root.add(hull, cab, windshield, cargoRack, bullbar, beacon, headL, headR);

    addWheel(-1.18, 0.48, -1.35);
    addWheel(1.18, 0.48, -1.35);
    addWheel(-1.18, 0.48, 0.0);
    addWheel(1.18, 0.48, 0.0);
    addWheel(-1.18, 0.48, 1.35);
    addWheel(1.18, 0.48, 1.35);

    return { id: spec.id, root, wheels, beacon };
  }
}

export function createSkyhawkJet(textures: PixelTextureSet): JetVisual {
  const root = new THREE.Group();
  addContactShadow(root, 2.8, textures.contactShadow);

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    map: textures.metal,
    roughness: 0.35,
    metalness: 0.55,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.45,
    metalness: 0.35,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.65,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.12,
    metalness: 0.7,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });

  // 1. Main Fuselage Spine (forward is -Z)
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.85, 5.2), hullMat);
  fuselage.position.set(0, 0.82, 0.1);
  fuselage.castShadow = true;

  // 2. Nose Cone
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.64, 2.2, 4), trimMat);
  nose.rotation.x = -Math.PI / 2;
  nose.rotation.y = Math.PI / 4;
  nose.position.set(0, 0.78, -3.55);
  nose.castShadow = true;

  // 3. Swept Delta Wings (ExtrudeGeometry with bevel)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.65, -0.8);
  wingShape.lineTo(3.8, 1.45);
  wingShape.lineTo(3.8, 2.05);
  wingShape.lineTo(0.65, 1.65);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelSize: 0.03,
    bevelThickness: 0.03,
    bevelSegments: 1,
  });
  wingGeo.rotateX(Math.PI / 2);

  const rightWing = new THREE.Mesh(wingGeo, hullMat);
  rightWing.position.set(0, 0.8, 0.25);
  rightWing.castShadow = true;

  const leftWing = new THREE.Mesh(wingGeo, hullMat);
  leftWing.scale.x = -1;
  leftWing.position.set(0, 0.8, 0.25);
  leftWing.castShadow = true;

  // Wingtip accent stripes
  const stripeGeo = new THREE.BoxGeometry(0.32, 0.18, 1.1);
  const leftStripe = new THREE.Mesh(stripeGeo, trimMat);
  leftStripe.position.set(-3.65, 0.75, 1.85);
  const rightStripe = new THREE.Mesh(stripeGeo, trimMat);
  rightStripe.position.set(3.65, 0.75, 1.85);

  // 4. Twin Angled Tail Stabilizers
  const finGeo = new THREE.BoxGeometry(0.14, 1.15, 1.1);
  const leftFin = new THREE.Mesh(finGeo, trimMat);
  leftFin.position.set(-0.62, 1.58, 2.05);
  leftFin.rotation.z = 0.22;
  const rightFin = new THREE.Mesh(finGeo, trimMat);
  rightFin.position.set(0.62, 1.58, 2.05);
  rightFin.rotation.z = -0.22;

  // 5. Rear Exhaust Nozzle + Glowing Afterburner Cone
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.54, 0.6, 10), darkMetal);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.set(0, 0.82, 2.85);

  const afterburner = new THREE.Mesh(
    new THREE.ConeGeometry(0.4, 2.1, 8),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.82,
    })
  );
  afterburner.rotation.x = Math.PI / 2;
  afterburner.position.set(0, 0.82, 4.0);
  afterburner.scale.set(0.5, 0.2, 0.5);

  // 6. Wing-mounted Missiles (visible pylons)
  const missileGeo = new THREE.CylinderGeometry(0.09, 0.09, 1.15, 6);
  missileGeo.rotateX(Math.PI / 2);
  const missileMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.3, roughness: 0.35 });
  const leftMissile = new THREE.Mesh(missileGeo, missileMat);
  leftMissile.position.set(-2.25, 0.54, 0.9);
  const rightMissile = new THREE.Mesh(missileGeo, missileMat);
  rightMissile.position.set(2.25, 0.54, 0.9);

  // 7. Landing Skids
  const skidGeo = new THREE.BoxGeometry(0.14, 0.38, 0.24);
  const skidL = new THREE.Mesh(skidGeo, darkMetal);
  skidL.position.set(-0.55, 0.22, 0.9);
  const skidR = new THREE.Mesh(skidGeo, darkMetal);
  skidR.position.set(0.55, 0.22, 0.9);
  const skidF = new THREE.Mesh(skidGeo, darkMetal);
  skidF.position.set(0, 0.22, -1.8);

  // 8. Interior 3D Cockpit + Canopy Struts (Panoramic fighter canopy for Cockpit View)
  const cockpitAnchor = new THREE.Object3D();
  cockpitAnchor.position.set(0, 1.58, -0.82);

  // Glass canopy shell
  const canopyGlass = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.56, 2.05), canopyMat);
  canopyGlass.position.set(0, 1.54, -0.95);
  canopyGlass.renderOrder = 2;

  // Sleek peripheral canopy framing struts
  const strutLeft = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.62, 0.045), darkMetal);
  strutLeft.position.set(-0.56, 1.56, -1.48);
  strutLeft.rotation.x = 0.42;
  const strutRight = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.62, 0.045), darkMetal);
  strutRight.position.set(0.56, 1.56, -1.48);
  strutRight.rotation.x = 0.42;
  const strutTop = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.045, 0.055), darkMetal);
  strutTop.position.set(0, 1.88, -1.36);

  // Pixel-art MFD instrument dash screen
  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 64;
  dashCanvas.height = 24;
  const dctx = dashCanvas.getContext('2d')!;
  dctx.fillStyle = '#07171a';
  dctx.fillRect(0, 0, 64, 24);
  dctx.strokeStyle = '#10b981';
  dctx.lineWidth = 1;
  dctx.strokeRect(1, 1, 62, 22);
  // Artificial horizon + radar circle + gauge bars
  dctx.fillStyle = '#34d399';
  dctx.fillRect(22, 11, 20, 2);
  dctx.fillRect(31, 6, 2, 12);
  dctx.fillStyle = '#38bdf8';
  dctx.fillRect(5, 5, 3, 14);
  dctx.fillRect(10, 9, 3, 10);
  dctx.fillStyle = '#fbbf24';
  dctx.fillRect(50, 7, 9, 3);
  dctx.fillRect(50, 13, 6, 3);
  const dashTex = new THREE.CanvasTexture(dashCanvas);
  dashTex.colorSpace = THREE.SRGBColorSpace;
  dashTex.magFilter = THREE.NearestFilter;
  dashTex.minFilter = THREE.NearestFilter;

  const dashBase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.34), darkMetal);
  dashBase.position.set(0, 1.18, -1.58);
  const cockpitDashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.66, 0.16),
    new THREE.MeshBasicMaterial({ map: dashTex })
  );
  cockpitDashScreen.position.set(0, 1.22, -1.40);
  cockpitDashScreen.rotation.x = -0.25;

  root.add(
    fuselage,
    nose,
    rightWing,
    leftWing,
    leftStripe,
    rightStripe,
    leftFin,
    rightFin,
    nozzle,
    afterburner,
    leftMissile,
    rightMissile,
    skidL,
    skidR,
    skidF,
    cockpitAnchor,
    canopyGlass,
    strutLeft,
    strutRight,
    strutTop,
    dashBase,
    cockpitDashScreen
  );

  return {
    root,
    afterburner,
    cockpitAnchor,
    cockpitDashScreen,
    leftMissile,
    rightMissile,
  };
}

export function createResourceChest(spec: ChestSpec, textures: PixelTextureSet): ChestVisual {
  const root = new THREE.Group();
  addContactShadow(root, 1.35, textures.contactShadow);

  const baseMat = new THREE.MeshStandardMaterial({
    map: textures.chest,
    roughness: 0.65,
    metalness: 0.25,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.3,
    metalness: 0.78,
  });
  const lockMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    emissive: spec.accentColor,
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });

  // Pedestal Stone Base
  const pedestal = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.35, 1.75),
    new THREE.MeshStandardMaterial({ map: textures.rock, roughness: 0.9 })
  );
  pedestal.position.y = 0.175;
  pedestal.receiveShadow = true;

  // Chest Lower Box
  const chestBox = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.82, 1.15), baseMat);
  chestBox.position.y = 0.76;
  chestBox.castShadow = true;

  // Corner Iron/Brass Brackets
  const strap = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 1.22), metalMat);
  strap.position.y = 1.1;

  // Lid Pivot (at back edge so it flips open upward on missile hit)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 1.17, 0.56);
  const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.42, 1.2), baseMat);
  lidMesh.position.set(0, 0.21, -0.56);
  lidMesh.castShadow = true;
  lidPivot.add(lidMesh);

  // Glowing Lock Core
  const lockCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), lockMat);
  lockCore.position.set(0, 1.12, -0.62);

  // Interior Crystal Cluster (reveals brightly when cracked open)
  const crystalCluster = new THREE.Group();
  crystalCluster.position.set(0, 1.05, 0);
  const crystalGeo = new THREE.OctahedronGeometry(0.26, 0);
  for (let i = -1; i <= 1; i++) {
    const c = new THREE.Mesh(crystalGeo, lockMat);
    c.position.set(i * 0.34, 0.12 + (i === 0 ? 0.14 : 0), 0);
    c.scale.set(0.75, 1.5, 0.75);
    crystalCluster.add(c);
  }
  crystalCluster.visible = false;

  // Subtle Beacon Beam so players spotting islands from the jet can locate chests
  const beaconBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.35, 14, 6),
    new THREE.MeshBasicMaterial({
      color: spec.accentColor,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    })
  );
  beaconBeam.position.y = 7.5;

  root.add(pedestal, chestBox, strap, lidPivot, lockCore, crystalCluster, beaconBeam);

  return {
    id: spec.id,
    root,
    lidPivot,
    lockCore,
    crystalCluster,
    beaconBeam,
  };
}

export interface StaticColliderBox {
  x: number;
  y: number;
  z: number;
  hx: number;
  hy: number;
  hz: number;
}

export function buildWorldLandmarks(
  scene: THREE.Scene,
  textures: PixelTextureSet
): { colliders: StaticColliderBox[]; beaconLightHead: THREE.Mesh; windsock: THREE.Mesh } {
  const colliders: StaticColliderBox[] = [];

  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.82 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: textures.rock, roughness: 0.88 });
  const ruinsMat = new THREE.MeshStandardMaterial({ map: textures.ruins, roughness: 0.84 });
  const roofRedMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.72 });
  const roofBlueMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.7 });
  const plasterMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.8 });
  const metalMat = new THREE.MeshStandardMaterial({ map: textures.metal, roughness: 0.35, metalness: 0.65 });

  // 1. Tall Haven Lighthouse (Spawn Vista Landmark!) at (14, y, -22)
  const lhX = 14;
  const lhZ = -22;
  const lhY = getTerrainHeight(lhX, lhZ);
  const lhGroup = new THREE.Group();
  lhGroup.position.set(lhX, lhY, lhZ);

  const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.3, 4.5, 8), stoneMat);
  lhBase.position.y = 2.25;
  lhBase.castShadow = true;
  const lhShaft = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.6, 10, 8), plasterMat);
  lhShaft.position.y = 9.5;
  lhShaft.castShadow = true;
  const lhStripe = new THREE.Mesh(new THREE.CylinderGeometry(2.26, 2.42, 3.0, 8), roofRedMat);
  lhStripe.position.y = 9.5;
  const lhDeck = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.2, 0.8, 8), metalMat);
  lhDeck.position.y = 14.9;
  const beaconLightHead = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 1.8, 2.0),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );
  beaconLightHead.position.y = 16.2;
  const lhCap = new THREE.Mesh(new THREE.ConeGeometry(2.4, 2.2, 8), roofRedMat);
  lhCap.position.y = 18.2;
  lhGroup.add(lhBase, lhShaft, lhStripe, lhDeck, beaconLightHead, lhCap);
  scene.add(lhGroup);
  colliders.push({ x: lhX, y: lhY + 7, z: lhZ, hx: 3.1, hy: 7, hz: 3.1 });

  // 2. Village Cottages (3 composite cottages)
  const cottages = [
    { x: -12, z: 28, yaw: 0.25, roof: roofRedMat },
    { x: 18, z: 29, yaw: -0.4, roof: roofBlueMat },
    { x: -24, z: 16, yaw: 1.1, roof: roofRedMat },
  ];
  for (const c of cottages) {
    const cy = getTerrainHeight(c.x, c.z);
    const cg = new THREE.Group();
    cg.position.set(c.x, cy, c.z);
    cg.rotation.y = c.yaw;

    const walls = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.2, 4.4), plasterMat);
    walls.position.y = 1.6;
    walls.castShadow = true;
    walls.receiveShadow = true;

    const timber = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.4, 4.55), woodMat);
    timber.position.y = 3.1;

    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 2.6, 4), c.roof);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 4.5;
    roof.castShadow = true;

    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.16), woodMat);
    door.position.set(0, 0.95, -2.22);

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.8, 0.7), stoneMat);
    chimney.position.set(1.4, 4.5, 0.6);

    cg.add(walls, timber, roof, door, chimney);
    scene.add(cg);
    colliders.push({ x: c.x, y: cy + 2, z: c.z, hx: 2.7, hy: 2.2, hz: 2.4 });
  }

  // 3. Lake Pier Dock extending into the expanded Grand Lake (-64, -22, R=52 -> east shore around x=-12)
  const dockGroup = new THREE.Group();
  const dockDeck = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.34, 3.6), woodMat);
  dockDeck.position.set(-18.5, 2.42, -22);
  dockDeck.receiveShadow = true;
  dockDeck.castShadow = true;
  dockGroup.add(dockDeck);
  for (let px = -27; px <= -10; px += 4.25) {
    for (const pz of [-23.5, -20.5]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.4, 0.36), woodMat);
      post.position.set(px, 1.35, pz);
      dockGroup.add(post);
      colliders.push({ x: px, y: 1.5, z: pz, hx: 0.25, hy: 1.8, hz: 0.25 });
    }
  }
  // Pier end lantern bollard
  const lanternPost = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.8, 0.28), woodMat);
  lanternPost.position.set(-27.2, 3.4, -20.5);
  const lanternGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.38, 0.38),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.2 })
  );
  lanternGlow.position.set(-27.2, 4.4, -20.5);
  dockGroup.add(lanternPost, lanternGlow);
  scene.add(dockGroup);

  // 4. Airstrip Runway Slab & Hangar (East side of Haven Valley)
  const runwayTex = textures.road.clone();
  runwayTex.repeat.set(1, 10);
  runwayTex.needsUpdate = true;
  const runway = new THREE.Mesh(
    new THREE.BoxGeometry(13, 0.16, 62),
    new THREE.MeshStandardMaterial({ map: runwayTex, roughness: 0.9 })
  );
  runway.position.set(38, 3.24, -3);
  runway.receiveShadow = true;
  scene.add(runway);

  // Hangar beside runway
  const hangarX = 50;
  const hangarZ = 14;
  const hangarY = getTerrainHeight(hangarX, hangarZ);
  const hangar = new THREE.Group();
  hangar.position.set(hangarX, hangarY, hangarZ);
  const hBody = new THREE.Mesh(new THREE.BoxGeometry(8.5, 4.6, 10), metalMat);
  hBody.position.y = 2.3;
  hBody.castShadow = true;
  const hRoof = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 10.2, 8, 1, false, 0, Math.PI), roofBlueMat);
  hRoof.rotation.z = Math.PI / 2;
  hRoof.rotation.y = Math.PI / 2;
  hRoof.position.y = 4.6;
  hangar.add(hBody, hRoof);
  scene.add(hangar);
  colliders.push({ x: hangarX, y: hangarY + 3.4, z: hangarZ, hx: 4.5, hy: 3.8, hz: 5.2 });

  // Windsock pole at runway edge
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 5.2, 6), metalMat);
  pole.position.set(30.5, 3.2 + 2.6, 20);
  scene.add(pole);
  colliders.push({ x: 30.5, y: 5.8, z: 20, hx: 0.35, hy: 2.8, hz: 0.35 });
  const windsock = new THREE.Mesh(
    new THREE.ConeGeometry(0.4, 1.8, 6),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 })
  );
  windsock.rotation.z = Math.PI / 2;
  windsock.position.set(31.4, 3.2 + 5.0, 20);
  scene.add(windsock);

  // 5. Outer Biome Hero Landmarks (with full solid colliders!)
  // Volcanic Forge Obsidian Pillars + Magma Glow Core (245, -215)
  const volcRing = new THREE.Group();
  volcRing.position.set(245, 14.5, -215);
  const magmaMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 1.5,
    roughness: 0.3,
  });
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + 0.4;
    const sx = Math.cos(ang) * 9.5;
    const sz = Math.sin(ang) * 9.5;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.3, 10.5, 5), stoneMat);
    spire.position.set(sx, 4.0, sz);
    spire.castShadow = true;
    volcRing.add(spire);
    colliders.push({ x: 245 + sx, y: 14.5 + 4.0, z: -215 + sz, hx: 1.9, hy: 5.2, hz: 1.9 });
  }
  const magmaPool = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 0.25, 10), magmaMat);
  magmaPool.position.y = -0.1;
  volcRing.add(magmaPool);
  scene.add(volcRing);

  // Crystal Glacier Spires (-250, -205)
  const glacGroup = new THREE.Group();
  glacGroup.position.set(-250, 13.6, -205);
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.15,
    metalness: 0.3,
  });
  for (let i = 0; i < 5; i++) {
    const ang = (i * Math.PI * 2) / 5;
    const gx = Math.cos(ang) * 8.5;
    const gz = Math.sin(ang) * 8.5;
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(2.3, 0), crystalMat);
    shard.scale.set(0.75, 3.0, 0.75);
    shard.position.set(gx, 2.8, gz);
    shard.rotation.z = (Math.random() - 0.5) * 0.3;
    glacGroup.add(shard);
    colliders.push({ x: -250 + gx, y: 13.6 + 2.8, z: -205 + gz, hx: 1.6, hy: 4.5, hz: 1.6 });
  }
  scene.add(glacGroup);

  // Ancient Ruins Columns (235, 225)
  const ruinsGroup = new THREE.Group();
  ruinsGroup.position.set(235, 13.2, 225);
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2;
    const rx = Math.cos(ang) * 7.5;
    const rz = Math.sin(ang) * 7.5;
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.6, 7.4, 1.6), ruinsMat);
    col.position.set(rx, 3.4, rz);
    col.castShadow = true;
    ruinsGroup.add(col);
    colliders.push({ x: 235 + rx, y: 13.2 + 3.4, z: 225 + rz, hx: 1.0, hy: 3.8, hz: 1.0 });
  }
  scene.add(ruinsGroup);

  // Emerald Groves Archway (-225, 230)
  const atollGroup = new THREE.Group();
  atollGroup.position.set(-225, 9.8, 230);
  const archL = new THREE.Mesh(new THREE.BoxGeometry(1.9, 6.8, 1.9), stoneMat);
  archL.position.set(-5.0, 2.8, 0);
  const archR = new THREE.Mesh(new THREE.BoxGeometry(1.9, 6.8, 1.9), stoneMat);
  archR.position.set(5.0, 2.8, 0);
  const archTop = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.6, 2.2), ruinsMat);
  archTop.position.set(0, 6.6, 0);
  atollGroup.add(archL, archR, archTop);
  scene.add(atollGroup);
  colliders.push({ x: -225 - 5.0, y: 9.8 + 2.8, z: 230, hx: 1.15, hy: 3.6, hz: 1.15 });
  colliders.push({ x: -225 + 5.0, y: 9.8 + 2.8, z: 230, hx: 1.15, hy: 3.6, hz: 1.15 });
  colliders.push({ x: -225, y: 9.8 + 6.6, z: 230, hx: 6.1, hy: 0.9, hz: 1.2 });

  return { colliders, beaconLightHead, windsock };
}
