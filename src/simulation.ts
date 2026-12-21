import RAPIER from '@dimforge/rapier3d-compat';
import type { CourseTrack, CourseSurface } from './track';
import { clamp } from './courseGeometry';
import { spectralFields, spectralOffset, spectralPolarity } from './courses/spectral';
import { attachFrostlineDrive } from './frostlineDrive';
import { attachOrreryDrive } from './orreryDrive';
import { attachAfterglowDrive } from './afterglowDrive';
import { attachCyberDrive } from './cyberDrive';
import { attachMotorwayDrive } from './motorwayDrive';
import { attachMailDrive, mailSensors } from './mailDrive';
import { courseBelts, type Belt } from './courses/belts';
import { attachSantaDrive } from './santaDrive';
import { attachBreakfastDrive } from './breakfastDrive';
import { attachWireworksDrive } from './wireworksDrive';
import { attachTiltDrive } from './tiltDrive';
import { attachTimberDrive } from './timberDrive';
import type { TiltKind } from './courses/tiltObstacles';
import { attachSpectralFan } from './spectralFanDrive';
import { spectralFan, spectralFanLateralShift } from './courses/spectralFan';
import { attachCheckpointRacks } from './checkpointRackDrive';
import { checkpointStations } from './courses/checkpoints';
import { createCheckpointRace, type CheckpointFormat } from './checkpointRace';
import { crossingTime } from './raceTiming';
import { RaceAwards } from './awards';
import { RaceHighlights } from './highlights';

export const FIXED_DT = 1 / 60;
const GRAVITY = 5.4;
const STALL_SECONDS = 10;
const MAX_HEAT_SECONDS = 120;
const LONG_HEAT_SECONDS = 240;

let initialization: Promise<void> | undefined;
export function initPhysics(): Promise<void> {
  initialization ??= RAPIER.init();
  return initialization;
}

export interface Point { x: number; y: number; z: number }
export interface Orientation extends Point { w: number }

export interface MarbleState {
  readonly id: number;
  readonly slot: number;
  position: Point;
  previousPosition: Point;
  rotation: Orientation;
  previousRotation: Orientation;
  distance: number;
  previousDistance: number;
  progress: number;
  speed: number;
  finishTime: number | null;
  cutAt?: number;
  stagingAt?: number;
  rackSlot?: number;
  liftOrder?: number;
  pulseBoost?: boolean;
}

export type Obstacle = 'pinwheel' | 'parcel' | 'stone' | 'pendulum' | 'puck' | 'car' | 'fan' | TiltKind
  | 'bobbin' | 'liftGate' | 'skyCab'
  | 'points' | 'train' | 'turntable' | 'suitcase'
  | 'eggbeater' | 'rollingPin' | 'toaster' | 'spatula';
export type RegisterObstacle = (body: RAPIER.RigidBody, obstacle: Obstacle) => void;

export interface Impact {
  id: number;
  strength: number;
  switchId?: number;
  motorwayCar?: boolean;
  obstacle?: Obstacle;
}

function supportsMarble(manifold: RAPIER.TempContactManifold, flipped: boolean) {
  // Point the normal toward the marble, whichever collider Rapier placed
  // first. A vertical guard supplies no lift.
  return manifold.numSolverContacts() > 0 && manifold.normal().y * (flipped ? 1 : -1) >= 0.5;
}

function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function startingSlots(count: number, random: () => number): number[] {
  const slots = Array.from({ length: count }, (_, index) => index);
  for (let i = slots.length - 1; i > 0; i--) {
    const other = Math.floor(random() * (i + 1));
    [slots[i], slots[other]] = [slots[other], slots[i]];
  }
  return slots;
}

export class RaceSimulation {
  readonly marbles: MarbleState[];
  readonly awards: RaceAwards;
  private readonly moments: RaceHighlights;
  elapsed = 0;
  finished = false;
  failure: string | null = null;

  private readonly world: RAPIER.World;
  private readonly events: RAPIER.EventQueue;
  private readonly bodies: RAPIER.RigidBody[] = [];
  private readonly idByCollider = new Map<number, number>();
  // Static obstacles without a dedicated Viraj hit line are marked null.
  private readonly obstacleByCollider = new Map<number, Obstacle | null>();
  private readonly surfaceByCollider = new Map<number, CourseSurface>();
  private readonly checkpoints: { distance: number; time: number }[] = [];
  private readonly lastImpact: number[] = [];
  private readonly finishLine: ReturnType<CourseTrack['sample']>;
  private readonly impacts: Impact[] = [];
  private readonly belts: readonly Belt[];
  private readonly advanceDrive?: (seconds: number) => void;
  private readonly mail?: ReturnType<typeof mailSensors>;
  get mailRoutes() { return this.mail?.routes; }
  private readonly breakfast?: ReturnType<typeof attachBreakfastDrive>;
  readonly wireworks?: ReturnType<typeof attachWireworksDrive>;
  private readonly tilt?: ReturnType<typeof attachTiltDrive>;
  private readonly timber?: ReturnType<typeof attachTimberDrive>;
  timberTilt(alpha: number) { return this.timber?.interpolate(alpha); }
  private readonly cyber?: ReturnType<typeof attachCyberDrive>;
  get tiltHits(): readonly number[] | undefined { return this.tilt?.hits; }
  private readonly driveRacks?: ReturnType<typeof attachCheckpointRacks>;
  readonly competition?: ReturnType<typeof createCheckpointRace>;
  private tick = 0;
  private racing = false;
  private disposed = false;

  constructor(private readonly track: CourseTrack, entrantCount: number, readonly seed: number, format: CheckpointFormat = 'endurance') {
    if (!Number.isInteger(entrantCount) || entrantCount < 2 || entrantCount > track.laneCount) {
      throw new RangeError('A race requires between 2 and ' + track.laneCount + ' marbles.');
    }
    this.world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    this.world.timestep = FIXED_DT;
    this.events = new RAPIER.EventQueue(true);
    this.belts = courseBelts(track);
    const friction = { ice: 0.045, wood: 0.48, lacquer: 0.42, wire: 0.40, glass: 0.31, alloy: 0.38 };
    for (const mesh of track.collisions) {
      const collider = RAPIER.ColliderDesc.trimesh(
        mesh.vertices, mesh.indices, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES,
      ).setFriction(friction[mesh.surface]).setRestitution(0.08);
      if (mesh.surface === 'ice') collider.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
      const handle = this.world.createCollider(collider).handle;
      this.surfaceByCollider.set(handle, mesh.surface);
      if (mesh.obstacle) this.obstacleByCollider.set(handle, null);
    }
    for (const peg of track.deflectors) {
      const floor = track.sample(peg.s, peg.lateral);
      // Extend the peg below the banked floor. The rounded shape adds its bevel
      // to both the core radius and its half-height.
      const buried = peg.radius * 0.6;
      const halfHeight = (peg.height + buried) / 2;
      const bevel = Math.min(0.08, peg.radius / 3, halfHeight / 3);
      const collider = RAPIER.ColliderDesc.roundCylinder(halfHeight - bevel, peg.radius - bevel, bevel)
        .setTranslation(floor.x, floor.y + halfHeight - buried, floor.z)
        .setFriction(0.22).setRestitution(0.28);
      this.obstacleByCollider.set(this.world.createCollider(collider).handle, null);
    }
    // Record every part of a moving obstacle, so a nearby wall or marble hit
    // never gets attributed to the obstacle just because it shares a section.
    const register: RegisterObstacle = (body, obstacle) => {
      for (let i = 0; i < body.numColliders(); i++) {
        this.obstacleByCollider.set(body.collider(i).handle, obstacle);
      }
    };
    if (track.id === 'motorway') this.advanceDrive = attachMotorwayDrive(this.world, track, seed, register);
    if (track.id === 'mail') {
      this.advanceDrive = attachMailDrive(this.world, track, seed, register);
      this.mail = mailSensors(track);
    }
    if (track.id === 'frostline') this.advanceDrive = attachFrostlineDrive(this.world, track, seed, register);
    if (track.id === 'orrery') this.advanceDrive = attachOrreryDrive(this.world, track, register);
    if (track.id === 'afterglow') this.advanceDrive = attachAfterglowDrive(this.world, track, seed, register);
    if (track.id === 'santa') this.advanceDrive = attachSantaDrive(this.world, track, seed, register);
    if (track.id === 'breakfast') this.breakfast = attachBreakfastDrive(this.world, track, seed, register);
    if (track.id === 'wireworks') this.wireworks = attachWireworksDrive(this.world, track, seed, register);
    if (track.id === 'tilt') this.tilt = attachTiltDrive(this.world, track, seed);
    if (track.id === 'timber') {
      this.timber = attachTimberDrive(this.world, track, floor => this.surfaceByCollider.set(floor.handle, 'wood'));
    }
    if (track.id === 'cyber') this.cyber = attachCyberDrive(this.world, track, seed, register);
    this.finishLine = track.sample(track.finishS);
    const stations = checkpointStations(track.id, track.sections);
    if (stations.length) this.competition = createCheckpointRace(track, entrantCount, stations, format);
    if (track.id === 'spectral') {
      this.advanceDrive = attachSpectralFan(this.world, track, collider => {
        this.surfaceByCollider.set(collider.handle, 'alloy');
        this.obstacleByCollider.set(collider.handle, 'fan');
      });
    }
    const random = seededRandom(seed);
    const slots = startingSlots(track.laneCount, random);
    this.marbles = Array.from({ length: entrantCount }, (_, id) => {
      const slot = slots[id];
      const wiggleRoom = Math.max(0, track.laneWidth / 2 - track.radius - 0.06);
      const laneCenter = (slot + 0.5) * track.laneWidth - track.halfWidth;
      const lateral = laneCenter + (2 * random() - 1) * wiggleRoom;
      const floor = track.sample(track.startS, lateral);
      const normal = track.id === 'spectral' ? spectralOffset(track.startS) : { x: 0, y: 1 };
      const clearance = track.radius + .01;
      const position = { x: floor.x + normal.x * clearance, y: floor.y + normal.y * clearance, z: floor.z };
      const yaw = random() * Math.PI;
      const rotation = { x: 0, y: Math.sin(yaw), z: 0, w: Math.cos(yaw) };
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(position.x, position.y, position.z).setRotation(rotation)
        .setCanSleep(false).setCcdEnabled(true).setLinearDamping(0.025).setAngularDamping(0.015));
      const collider = this.world.createCollider(RAPIER.ColliderDesc.ball(track.radius)
        .setMass(1).setFriction(0.45).setRestitution(0.17)
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold(16), body);
      this.bodies.push(body);
      this.checkpoints.push({ distance: track.startS, time: 0 });
      this.lastImpact.push(-1);
      this.idByCollider.set(collider.handle, id);
      return {
        id, slot, position, previousPosition: position, rotation, previousRotation: rotation,
        distance: track.startS, previousDistance: track.startS, progress: 0, speed: 0, finishTime: null,
      };
    });
    this.awards = new RaceAwards(this.marbles, FIXED_DT, seed, track.takeoffs);
    this.moments = new RaceHighlights(this.marbles, track.radius, FIXED_DT);
    if (this.competition?.gates.some(gate => gate.cut)) {
      this.driveRacks = attachCheckpointRacks(this.world, track, this.competition.gates, this.bodies);
    }
  }

  release(): void {
    this.racing = true;
  }

  highlights() {
    return this.finished ? this.moments.select(this.competition?.gates) : [];
  }

  /** A positive contact impulse distinguishes a physical hit from a nearby kinematic collider. */
  hitMovingObstacle(marble: MarbleState): boolean {
    const ball = this.bodies[marble.id].collider(0);
    let hit = false;
    this.world.contactPairsWith(ball, other => {
      if (hit || !other.parent()?.isKinematic()) return;
      this.world.contactPair(ball, other, manifold => {
        for (let i = 0; i < manifold.numContacts(); i++) {
          if (manifold.contactImpulse(i) > 0) {
            hit = true;
            break;
          }
        }
      });
    });
    return hit;
  }

  rollingSurface(marble: MarbleState, contact: 'any' | 'support' = 'any'): CourseSurface | undefined {
    const ball = this.bodies[marble.id].collider(0);
    const preferred = this.track.surfaceAt(marble.distance);
    let result: CourseSurface | undefined;
    this.world.contactPairsWith(ball, other => {
      const surface = this.surfaceByCollider.get(other.handle);
      if (!surface || result === preferred) return;
      this.world.contactPair(ball, other, (manifold, flipped) => {
        if (contact === 'support' ? !supportsMarble(manifold, flipped) : !manifold.numSolverContacts()) return;
        result = surface;
      });
    });
    return result;
  }

  // Decks, paddles and pins can end a jump. Two marbles can collide in midair.
  private readonly supported = (marble: MarbleState) => {
    const ball = this.bodies[marble.id].collider(0);
    let supported = false;
    this.world.contactPairsWith(ball, other => {
      if (supported || this.idByCollider.has(other.handle)) return;
      this.world.contactPair(ball, other, (manifold, flipped) => {
        if (supportsMarble(manifold, flipped)) supported = true;
      });
    });
    return supported;
  };

  step(): readonly Impact[] {
    this.impacts.length = 0;
    if (!this.racing || this.disposed || this.finished || this.failure) return this.impacts;
    this.advanceDrive?.((this.tick + 1) * FIXED_DT);
    this.wireworks?.advance(this.marbles, this.bodies, this.elapsed, FIXED_DT);
    this.timber?.advance(FIXED_DT);
    const machinery = this.tilt ?? this.breakfast ?? this.cyber;
    if (machinery) {
      machinery.advance((this.tick + 1) * FIXED_DT);
      for (const m of this.marbles) {
        if (m.finishTime === null) machinery.drive(m, this.bodies[m.id], this.elapsed, FIXED_DT);
      }
    }
    if (this.track.id === 'spectral') this.driveSpectralTrack();
    if (this.belts.length) this.driveCourseBelts();
    this.sweepWhereUseful();
    this.world.step(this.events);
    this.elapsed = ++this.tick * FIXED_DT;
    this.syncBodies();
    this.competition?.step(this.marbles, this.elapsed, FIXED_DT);
    this.driveRacks?.(this.marbles, this.elapsed, FIXED_DT);
    this.events.drainContactForceEvents(event => {
      const a = event.collider1(), b = event.collider2();
      const left = this.idByCollider.get(a), right = this.idByCollider.get(b);
      const id = left ?? right;
      if (id === undefined) return;
      const impulse = event.totalForceMagnitude() * FIXED_DT;
      const other = left === undefined ? a : b;
      // Never let the sound cooldown suppress an actual pinball switch.
      const pin = this.tilt?.contact(other, this.bodies[id], this.elapsed);
      if (!pin && impulse < 0.45) return;
      // Award the physical impulse before clipping or throttling it for audio.
      const obstacleHit = this.obstacleByCollider.has(other) || this.tilt?.isObstacle(other);
      const obstacle = pin?.kind ?? this.obstacleByCollider.get(other);
      // A glancing edge hit or landing on the retracting plate is not a launch.
      const paddle = obstacle === 'toaster' || obstacle === 'spatula';
      const launched = paddle && this.bodies[id].linvel().y > 2;
      // Only racers and registered obstacles count. A hard landing on
      // the track belongs to the jump replay.
      const rival = left !== undefined && right !== undefined ? this.marbles[right] : undefined;
      const reaction = obstacle && (!paddle || launched) ? obstacle : undefined;
      if (obstacleHit || rival) this.moments.impact(this.marbles[id], this.elapsed, impulse, reaction, rival);
      this.awards.impact(this.marbles[id], impulse, this.elapsed, obstacleHit ? other : undefined, launched);
      if (rival) this.awards.impact(rival, impulse, this.elapsed);
      if (!pin && this.elapsed - this.lastImpact[id] < 0.12) return;
      this.lastImpact[id] = this.elapsed;
      const impact: Impact = { id, strength: Math.min(1, impulse / 4) };
      if (pin) impact.switchId = pin.id;
      if (reaction) impact.obstacle = reaction;
      if (obstacle === 'car') impact.motorwayCar = true;
      this.impacts.push(impact);
    });
    this.awards.observe(this.elapsed, this.supported, this.moments);
    this.finished = this.marbles.every(marble => marble.finishTime !== null || marble.cutAt !== undefined);
    return this.impacts;
  }

  /** Swept CCD holds a body at its predicted impact for the rest of the tick and keeps
   * its velocity. Once the surface of a rolling sphere travels a radius per tick, Rapier
   * predicts an impact with the deck under it in every tick of a bend, and the marble
   * stutters. Skip the sweep in that band. A sphere cannot pass through the course
   * until its center travels most of a radius, where the sweep resumes. */
  private sweepWhereUseful() {
    const { radius } = this.track;
    for (const marble of this.marbles) {
      const body = this.bodies[marble.id], v = body.linvel(), spin = body.angvel();
      const travel = Math.hypot(v.x, v.y, v.z) * FIXED_DT;
      const surfaceTravel = travel + Math.hypot(spin.x, spin.y, spin.z) * radius * FIXED_DT;
      body.enableCcd(surfaceTravel < .85 * radius || travel >= .75 * radius);
    }
  }

  private driveCourseBelts() {
    for (const marble of this.marbles) {
      if (marble.cutAt !== undefined || marble.stagingAt !== undefined || marble.finishTime !== null) continue;
      const belt = this.belts.find(b => {
        if (marble.distance < b.start || marble.distance >= b.end) return false;
        if (!b.side) return true;
        const { x, z, rx, rz } = this.track.sample(marble.distance);
        return b.side * ((marble.position.x - x) * rx + (marble.position.z - z) * rz) > 0;
      });
      if (!belt) continue;
      // A grounded marble picks up the belt's forward motion. Sideways deflections
      // from the machinery and airborne motion still come entirely from contact.
      const { tx, tz } = this.track.sample(marble.distance);
      const body = this.bodies[marble.id], velocity = body.linvel();
      const slip = belt.targetSpeed - (velocity.x * tx + velocity.z * tz);
      const impulse = clamp(1.2 * slip, belt.brake ? -belt.traction : 0, belt.traction) * FIXED_DT;
      if (!impulse || !this.rollingSurface(marble, 'support')) continue;
      body.applyImpulse({ x: tx * impulse, y: 0, z: tz * impulse }, true);
    }
  }

  private driveSpectralTrack() {
    for (const marble of this.marbles) {
      if (marble.cutAt !== undefined) continue;
      const s = marble.distance;
      const intake = s >= spectralFan.startS - spectralFan.intakeLength && s < spectralFan.startS;
      const runout = s > spectralFan.endS && s <= spectralFan.endS + spectralFan.runoutLength;
      if ((intake || runout) && this.rollingSurface(marble, 'support')) {
        // The outlet flares to the right. Aim its belt back toward the
        // downstream racing line before the guard closes in on the pack.
        const { x, z, tx, tz, rx, rz } = this.track.sample(s);
        const body = this.bodies[marble.id], v = body.linvel();
        const target = intake ? spectralFan.intakeSpeed : spectralFan.runoutSpeed;
        const across = (marble.position.x - x) * rx + (marble.position.z - z) * rz + spectralFanLateralShift(s);
        const gather = runout ? -clamp(1.25 * across, 0, 8) : 0;
        const dx = target * tx + gather * rx - v.x, dz = target * tz + gather * rz - v.z;
        const scale = Math.min(1, 6.8 * FIXED_DT / Math.max(.001, Math.hypot(dx, dz)));
        body.applyImpulse({ x: dx * scale, y: 0, z: dz * scale }, true);
      }
      const field = spectralFields.find(f => s >= f.start && s <= f.end);
      if (!field) continue;
      const impulse = 4.2 * spectralPolarity(field, marble.distance, this.elapsed, this.competition?.gates) * FIXED_DT;
      if (impulse === 0) continue;
      // Ease off as the marble sweeps toward a pole, keeping full pull
      // on reversal. The travelling field also carries slow racers forward.
      const { rx, rz, tx, tz } = this.track.sample(s);
      const body = this.bodies[marble.id], v = body.linvel();
      const drift = (v.x * rx + v.z * rz) * Math.sign(impulse);
      const lateral = impulse * clamp(3.5 - drift, 0, 1);
      const forward = Math.abs(impulse) * clamp((5.8 - (v.x * tx + v.z * tz)) * .36, 0, .5);
      body.applyImpulse({ x: rx * lateral + tx * forward, y: 0, z: rz * lateral + tz * forward }, true);
    }
  }

  /** Continue into the catch tray while the results camera settles. Timing is already locked. */
  coast(): void {
    if (!this.finished || this.disposed) return;
    this.timber?.advance(FIXED_DT);
    this.world.step();
    this.syncBodies();
  }

  private syncBodies(): void {
    for (const marble of this.marbles) {
      const body = this.bodies[marble.id];
      marble.previousPosition = marble.position;
      marble.previousRotation = marble.rotation;
      marble.previousDistance = marble.distance;
      marble.position = body.translation();
      marble.rotation = body.rotation();
      const velocity = body.linvel();
      marble.speed = Math.hypot(velocity.x, velocity.y, velocity.z);
      if (marble.cutAt !== undefined) {
        marble.distance = this.track.locate(marble.position.x, marble.position.z, marble.distance, marble.position.y).s;
        continue;
      }
      if (!this.finished && marble.finishTime === null) this.updateProgress(marble);
      // The receiving bed damps both translation and roll after the entire
      // sphere has cleared the timing stripe. The result is already locked.
      if ((this.track.id === 'crux' || this.track.id === 'spectral' || this.track.id === 'tilt' || this.track.id === 'breakfast' || this.track.id === 'cyber' || this.track.id === 'mail' || this.track.id === 'wireworks') && marble.finishTime !== null && body.linearDamping() < 2.4) {
        const line = this.finishLine;
        const depth = (marble.position.x - line.x) * line.tx + (marble.position.z - line.z) * line.tz - 1.1;
        if (depth > 0) {
          const felt = 2.4 * Math.min(1, depth);
          body.setLinearDamping(Math.max(body.linearDamping(), felt));
          body.setAngularDamping(Math.max(body.angularDamping(), felt));
        }
      }
    }
  }

  private updateProgress(marble: MarbleState) {
    const { track, finishLine } = this;
    const p = marble.position;
    const nearest = track.locate(p.x, p.z, marble.distance, p.y);
    marble.distance = nearest.s;
    this.mail?.observe(marble, this.elapsed, FIXED_DT);
    marble.progress = Math.max(0, Math.min(1, (nearest.s - track.startS) / (track.finishS - track.startS)));

    // Count the leading edge of the sphere at the finish, even when two racers cross in one tick.
    if (nearest.s >= track.finishS - track.radius * 2 && Math.abs(nearest.lateral) <= track.halfWidth) {
      const time = crossingTime(marble, finishLine, track.radius, this.elapsed, FIXED_DT);
      if (time !== null) {
        marble.finishTime = time;
        marble.progress = 1;
        return;
      }
    }

    const checkpoint = this.checkpoints[marble.id];
    // Waiting behind a closed start bar is intentional. Reset the progress
    // watchdog there so the fresh start has the same grace period as the grid.
    if (marble.stagingAt !== undefined
        && this.competition?.gates.find(gate => gate.number === marble.stagingAt)?.seated.includes(marble.id)) {
      checkpoint.time = this.elapsed;
    }
    if (nearest.s > checkpoint.distance + 0.2) {
      checkpoint.distance = nearest.s;
      checkpoint.time = this.elapsed;
    }
    if (Math.abs(nearest.lateral) > track.halfWidth + track.radius * 2
        || p.y < (this.wireworks?.floorAt(nearest.s) ?? track.sample(nearest.s, nearest.lateral).y) - 2 * track.radius) {
      this.failure = 'A marble left the course.';
    } else if (this.elapsed - checkpoint.time > STALL_SECONDS || this.elapsed > (this.competition ? LONG_HEAT_SECONDS : MAX_HEAT_SECONDS)) {
      this.failure = 'A marble stopped before the finish.';
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.events.free();
    this.world.free();
  }
}
