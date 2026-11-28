import * as CANNON from 'cannon-es';
import { StaticColliderBox } from './models';
import { ObstacleCircleCollider } from './terrainBuilder';

export class PhysicsWorld {
  public world: CANNON.World;
  public playerBody: CANNON.Body;
  public vehicleBodies: Map<'buggy' | 'rover', CANNON.Body> = new Map();
  private defaultMat: CANNON.Material;
  private staticBoxes: StaticColliderBox[] = [];
  private staticCircles: ObstacleCircleCollider[] = [];

  // 2D spatial hash grid for O(1) tree/rock solid collision lookups
  private readonly cellSize = 18;
  private circleGrid: Map<string, ObstacleCircleCollider[]> = new Map();

  constructor(
    colliders: StaticColliderBox[],
    obstacles: ObstacleCircleCollider[],
    getHeight: (x: number, z: number) => number
  ) {
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -24, 0),
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);

    this.defaultMat = new CANNON.Material('default');
    const contactMat = new CANNON.ContactMaterial(this.defaultMat, this.defaultMat, {
      friction: 0.0,
      restitution: 0.02,
    });
    this.world.addContactMaterial(contactMat);
    this.world.defaultContactMaterial = contactMat;

    // Register static landmark & chest colliders in Cannon-es + Box list
    for (const c of colliders) {
      this.addStaticBox(c);
    }

    // Register all tree trunks & rocks into spatial grid + Cannon-es static bodies
    for (const obs of obstacles) {
      this.addStaticCircle(obs);
    }

    // Player rigid body
    const startY = getHeight(4, 26) + 1.0;
    this.playerBody = new CANNON.Body({
      mass: 70,
      material: this.defaultMat,
      fixedRotation: true,
      linearDamping: 0.15,
      shape: new CANNON.Sphere(0.58),
      position: new CANNON.Vec3(4, startY, 26),
    });
    this.world.addBody(this.playerBody);
  }

  public addStaticBox(c: StaticColliderBox): void {
    this.staticBoxes.push(c);
    const b = new CANNON.Body({
      mass: 0,
      material: this.defaultMat,
      shape: new CANNON.Box(new CANNON.Vec3(c.hx, c.hy, c.hz)),
      position: new CANNON.Vec3(c.x, c.y, c.z),
    });
    this.world.addBody(b);
  }

  public addStaticCircle(obs: ObstacleCircleCollider): void {
    this.staticCircles.push(obs);
    const cx = Math.floor(obs.x / this.cellSize);
    const cz = Math.floor(obs.z / this.cellSize);
    const key = `${cx},${cz}`;
    const list = this.circleGrid.get(key);
    if (list) list.push(obs);
    else this.circleGrid.set(key, [obs]);

    const b = new CANNON.Body({
      mass: 0,
      material: this.defaultMat,
      shape: new CANNON.Box(new CANNON.Vec3(obs.radius, 3.0, obs.radius)),
      position: new CANNON.Vec3(obs.x, obs.topY - 2.5, obs.z),
    });
    this.world.addBody(b);
  }

  public registerVehicle(id: 'buggy' | 'rover', x: number, y: number, z: number): CANNON.Body {
    const body = new CANNON.Body({
      mass: id === 'rover' ? 420 : 280,
      material: this.defaultMat,
      fixedRotation: true,
      linearDamping: 0.25,
      shape: new CANNON.Box(new CANNON.Vec3(1.1, 0.7, 1.75)),
      position: new CANNON.Vec3(x, y + 0.75, z),
    });
    this.world.addBody(body);
    this.vehicleBodies.set(id, body);
    return body;
  }

  /**
   * Hard penetration clamp so actors (player / buggy / rover) never pass through
   * any tree trunk, rock, chest pedestal, or landmark box even at high speeds or low FPS.
   */
  public resolveSolidObstacles(
    x: number,
    y: number,
    z: number,
    actorRadius: number,
    actorHeight = 2.0
  ): { x: number; z: number; collided: boolean } {
    let rx = x;
    let rz = z;
    let collided = false;

    // 1. Static AABB boxes (buildings, lighthouse, hangar, spires, chests)
    for (let i = 0; i < this.staticBoxes.length; i++) {
      const box = this.staticBoxes[i];
      if (y > box.y + box.hy || y + actorHeight < box.y - box.hy) continue;
      const closestX = Math.max(box.x - box.hx, Math.min(rx, box.x + box.hx));
      const closestZ = Math.max(box.z - box.hz, Math.min(rz, box.z + box.hz));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const d2 = dx * dx + dz * dz;
      if (d2 < actorRadius * actorRadius) {
        collided = true;
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const push = actorRadius - d;
          rx += (dx / d) * push;
          rz += (dz / d) * push;
        } else {
          // Inside AABB: push along shallowest axis
          const penX = box.hx + actorRadius - Math.abs(rx - box.x);
          const penZ = box.hz + actorRadius - Math.abs(rz - box.z);
          if (penX < penZ) {
            rx += rx >= box.x ? penX : -penX;
          } else {
            rz += rz >= box.z ? penZ : -penZ;
          }
        }
      }
    }

    // 2. Spatial-grid circle obstacles (trees & rocks)
    const cx = Math.floor(rx / this.cellSize);
    const cz = Math.floor(rz / this.cellSize);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gz = cz - 1; gz <= cz + 1; gz++) {
        const list = this.circleGrid.get(`${gx},${gz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const obs = list[i];
          if (y > obs.topY) continue;
          const dx = rx - obs.x;
          const dz = rz - obs.z;
          const minDist = actorRadius + obs.radius;
          const d2 = dx * dx + dz * dz;
          if (d2 < minDist * minDist) {
            collided = true;
            const d = Math.sqrt(d2) || 0.001;
            const push = minDist - d;
            rx += (dx / d) * push;
            rz += (dz / d) * push;
          }
        }
      }
    }

    return { x: rx, z: rz, collided };
  }

  /**
   * Keeps the flying jet from passing through landmarks, spires, or tall trees.
   */
  public resolveJetObstacles(
    x: number,
    y: number,
    z: number,
    jetRadius = 2.5
  ): { x: number; y: number; z: number; hit: boolean } {
    let rx = x;
    let ry = y;
    let rz = z;
    let hit = false;

    for (let i = 0; i < this.staticBoxes.length; i++) {
      const box = this.staticBoxes[i];
      const closestX = Math.max(box.x - box.hx, Math.min(rx, box.x + box.hx));
      const closestY = Math.max(box.y - box.hy, Math.min(ry, box.y + box.hy));
      const closestZ = Math.max(box.z - box.hz, Math.min(rz, box.z + box.hz));
      const dx = rx - closestX;
      const dy = ry - closestY;
      const dz = rz - closestZ;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < jetRadius * jetRadius) {
        hit = true;
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const push = jetRadius - d;
          rx += (dx / d) * push;
          ry += (dy / d) * push;
          rz += (dz / d) * push;
        } else {
          ry = box.y + box.hy + jetRadius;
        }
      }
    }

    const cx = Math.floor(rx / this.cellSize);
    const cz = Math.floor(rz / this.cellSize);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gz = cz - 1; gz <= cz + 1; gz++) {
        const list = this.circleGrid.get(`${gx},${gz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const obs = list[i];
          if (ry - 0.8 > obs.topY) continue;
          const dx = rx - obs.x;
          const dz = rz - obs.z;
          const minDist = jetRadius + obs.radius;
          const d2 = dx * dx + dz * dz;
          if (d2 < minDist * minDist) {
            hit = true;
            const d = Math.sqrt(d2) || 0.001;
            const push = minDist - d;
            rx += (dx / d) * push;
            rz += (dz / d) * push;
          }
        }
      }
    }

    return { x: rx, y: ry, z: rz, hit };
  }

  /**
   * Checks if a missile impacts any building, landmark, tree, or rock.
   */
  public checkMissileSolidHit(x: number, y: number, z: number): boolean {
    for (let i = 0; i < this.staticBoxes.length; i++) {
      const b = this.staticBoxes[i];
      if (
        Math.abs(x - b.x) <= b.hx + 0.35 &&
        Math.abs(y - b.y) <= b.hy + 0.35 &&
        Math.abs(z - b.z) <= b.hz + 0.35
      ) {
        return true;
      }
    }
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gz = cz - 1; gz <= cz + 1; gz++) {
        const list = this.circleGrid.get(`${gx},${gz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const obs = list[i];
          if (y > obs.topY) continue;
          const dx = x - obs.x;
          const dz = z - obs.z;
          const r = obs.radius + 0.35;
          if (dx * dx + dz * dz <= r * r) return true;
        }
      }
    }
    return false;
  }

  public step(dt: number): void {
    this.world.step(1 / 60, Math.min(dt, 0.08), 5);
  }
}
