import { clamp, ease, type CollisionMesh, type CourseTrack } from '../courseGeometry'

export interface KickerJump {
  diveStart: number; rampStart: number; takeoff: number; landing: number; catchEnd: number
  dive: number; rise: number; drop: number
}

/** The airborne envelope is enclosed only on its two sides, through touchdown. */
export function kickerShield(track: CourseTrack, jump: KickerJump, side: number) {
  const lip = track.sample(jump.takeoff, side * track.halfWidth)
  const catchEnd = track.sample(jump.catchEnd, side * track.halfWidth)
  return [
    { x: lip.x, y: catchEnd.y - .3, z: lip.z },
    { x: lip.x, y: lip.y + 7, z: lip.z },
    { x: catchEnd.x, y: catchEnd.y - .3, z: catchEnd.z },
    { x: catchEnd.x, y: lip.y + 7, z: catchEnd.z },
  ]
}

export function kickerShieldCollision(track: CourseTrack, jump: KickerJump): CollisionMesh {
  const vertices = [-1, 1].flatMap(side => kickerShield(track, jump, side).flatMap(p => [p.x, p.y, p.z]))
  return {
    surface: 'lacquer', vertices: new Float32Array(vertices),
    indices: new Uint32Array([0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6]),
  }
}

export function kickerElevation(jumps: KickerJump[], s: number) {
  let height = 0
  for (const jump of jumps) {
    if (s < jump.diveStart) break
    // A steep downhill feeds a curved kicker. Its final tangent sends the
    // marble upward under Rapier gravity; only the sampling line spans the gap.
    height -= jump.dive * ease(jump.diveStart, jump.rampStart, s)
    const foot = clamp((s - jump.rampStart) / (jump.takeoff - jump.rampStart), 0, 1)
    const transfer = ease(jump.takeoff, jump.landing, s)
    height += jump.rise * foot ** 2.1 * (1 - transfer) - jump.drop * transfer
    // The receiving slope follows the falling trajectory, then rolls smoothly
    // back into the straight. A fast landing keeps its forward momentum.
    const catchLength = jump.catchEnd - jump.landing
    const catchFraction = clamp((s - jump.landing) / catchLength, 0, 1)
    height -= .085 * catchLength * (catchFraction - .5 * catchFraction ** 2)
  }
  return height
}
