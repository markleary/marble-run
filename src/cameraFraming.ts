import * as THREE from 'three';
import type { MarbleState } from './simulation';
import type { CourseTrack } from './track';

export const PACK_LENGTH = 9;
const OPEN_DELAY = .35;
const CLOSE_DELAY = .45;
const CHASE_FOV = 35;

const right = new THREE.Vector3();
const up = new THREE.Vector3();
const relative = new THREE.Vector3();

/** Find the nearest camera position along a unit sight line that leaves room around every subject. */
export function fitDistance(camera: THREE.PerspectiveCamera, focus: THREE.Vector3, sightLine: THREE.Vector3,
  subjects: readonly THREE.Vector3[], radius: number, distance: number, verticalScale = 1) {
  right.crossVectors(camera.up, sightLine).normalize();
  up.crossVectors(sightLine, right);
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
  for (const subject of subjects) {
    relative.copy(subject).sub(focus);
    const width = (Math.abs(relative.dot(right)) + radius * 1.6) / camera.aspect;
    const height = Math.abs(relative.dot(up)) * verticalScale + radius * 2.0;
    distance = Math.max(distance, relative.dot(sightLine) + Math.max(width, height) / (tan * 0.86));
  }
  return distance;
}

export class ChaseCamera {
  readonly camera = new THREE.PerspectiveCamera(CHASE_FOV, 16 / 9, .5, 450);
  private projection = new THREE.Matrix4();
  private frustum = new THREE.Frustum();
  private sphere = new THREE.Sphere();
  private bounds = new THREE.Box3();
  private center = new THREE.Vector3();
  private focus = new THREE.Vector3();
  private offset = new THREE.Vector3();
  private sightLine = new THREE.Vector3();
  private distance = 0;
  private pullback = 0;
  private subjects: number[] = [];
  private delay = 0;

  reset() {
    this.subjects = [];
    this.delay = 0;
  }

  update(track: CourseTrack, main: THREE.Camera, marbles: readonly MarbleState[], balls: readonly THREE.Mesh[],
    distances: readonly number[], dt: number) {
    // Use the director's original framing so making room for the inset cannot toggle it on and off.
    let lead = -Infinity;
    for (const m of marbles) {
      if (m.cutAt === undefined && m.finishTime === null) lead = Math.max(lead, distances[m.id]);
    }
    this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(main.projectionMatrix, main.matrixWorldInverse));
    const missing: number[] = [];
    let tail = Infinity;
    for (const m of marbles) {
      if (m.cutAt !== undefined || m.stagingAt !== undefined || m.finishTime !== null || lead - distances[m.id] < PACK_LENGTH) continue;
      if (this.frustum.intersectsSphere(this.sphere.set(balls[m.id].position, track.radius))) continue;
      missing.push(m.id);
      tail = Math.min(tail, distances[m.id]);
    }

    // Ignore brief excursions at cuts and hold through a momentary return to the edge of the shot.
    const previous = this.subjects;
    const onAir = previous.length > 0;
    if (missing.length) {
      this.delay += dt;
      if (!onAir && this.delay < OPEN_DELAY) return this.subjects;
      this.delay = 0;
      // When there are multiple breaks in the field, keep the last group large enough to see.
      this.subjects = missing.filter(id => distances[id] - tail < PACK_LENGTH * 1.5);
    } else {
      if (!onAir) {
        this.delay = 0;
        return this.subjects;
      }
      this.delay += dt;
      const stillChasing = this.subjects.every(id => {
        const m = marbles[id];
        return m.cutAt === undefined && m.stagingAt === undefined && m.finishTime === null && lead - distances[id] > PACK_LENGTH - 2;
      });
      if (!stillChasing || this.delay >= CLOSE_DELAY) {
        this.reset();
        return this.subjects;
      }
    }

    // Cut directly to the new composition instead of zooming far out from the old center.
    this.frame(track, balls, distances, lead, dt, this.subjects.some(id => !previous.includes(id)));
    return this.subjects;
  }

  private frame(track: CourseTrack, balls: readonly THREE.Mesh[], distances: readonly number[], lead: number, dt: number, cut: boolean) {
    // Aim at the actual marbles, including airborne ones and runners on alternate paths.
    const positions = this.subjects.map(id => balls[id].position);
    this.bounds.setFromPoints(positions).getCenter(this.center);
    const centerS = this.subjects.reduce((sum, id) => sum + distances[id], 0) / positions.length;
    const p = track.sample(centerS);
    const lateral = (this.center.x - p.x) * p.rx + (this.center.z - p.z) * p.rz;

    // Measure along the course even when a switchback puts the leaders physically nearby.
    // Widen the lens and look farther down the racing line without backing into scenery.
    const target = THREE.MathUtils.smoothstep(lead - centerS, PACK_LENGTH, 3 * PACK_LENGTH);
    this.pullback = cut ? target : THREE.MathUtils.damp(this.pullback, target, 4, dt);
    this.camera.fov = CHASE_FOV + 21 * this.pullback;
    this.camera.updateProjectionMatrix();
    const ahead = track.sample(centerS + 3 * this.pullback);
    this.center.x += .45 * p.tx + ahead.x - p.x;
    this.center.y += ahead.y - p.y;
    this.center.z += .45 * p.tz + ahead.z - p.z;

    const section = track.sections.find(s => centerS < s.end);
    const underpass = section?.name === 'Mono Bridge' || section?.name === 'Ecliptic Underpass';
    // Look along the lane as racers hug the near guard, and stay outside the corkscrew drum.
    const side = underpass ? 0 : track.id === 'timber' ? -1
      : .9 - 1.15 * THREE.MathUtils.smoothstep(lateral / track.halfWidth, .2, .85);
    const forward = underpass ? -1 : -.75 - .75 * this.pullback;
    this.offset.set(forward * p.tx + side * p.rx, underpass ? .34 : 1.25, forward * p.tz + side * p.rz).normalize();
    const smooth = cut ? 1 : 1 - Math.exp(-dt * 10);
    this.focus.lerp(this.center, smooth);
    this.sightLine.lerp(this.offset, smooth).normalize();
    const fit = fitDistance(this.camera, this.focus, this.sightLine, positions, track.radius, 5.2 + 4 * this.pullback);
    this.distance = cut ? fit : Math.max(fit, THREE.MathUtils.damp(this.distance, fit, 4, dt));
    this.camera.position.copy(this.focus).addScaledVector(this.sightLine, this.distance);
    this.camera.lookAt(this.focus);
  }
}
