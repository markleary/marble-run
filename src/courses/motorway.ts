import { bankAt, buildCourse, clamp, ease, launchTrim, type CourseTrack, type PathPiece, type Profile } from '../courseGeometry'
import { kickerElevation, kickerShield, kickerShieldCollision } from './kickerJumps'
import layout from './motorway-layout.json'

export const motorwayJumps = layout.jumps
export const motorwayBoosts = layout.boosts
export const motorwayCars = layout.cars
export const motorwayJumpShield = kickerShield
export const motorwayDeckSpans: Profile['spans'] = [
  ...motorwayJumps.map((jump, i) => ({
    start: i ? motorwayJumps[i - 1].landing : 0, end: jump.takeoff, surface: 'lacquer' as const,
  })),
  { start: motorwayJumps.at(-1)!.landing, end: layout.sections.at(-1)!.end, surface: 'lacquer' },
]

export const motorwayCue = (seed: number) => (Math.imul(seed, 2654435761) >>> 0) / 0x100000000 * 69

export function motorwayCarLateral(car: typeof motorwayCars[number], seconds: number) {
  return car.center + car.travel * Math.sin(car.phase + seconds * 2 * Math.PI / car.period)
}

/** Cars drive across the racing line and back up without turning around. */
export function motorwayCarPose(track: CourseTrack, car: typeof motorwayCars[number], seconds: number) {
  const lateral = motorwayCarLateral(car, seconds)
  const p = track.sample(car.s, lateral)
  return { x: p.x, y: p.y, z: p.z, yaw: Math.atan2(p.rx * car.facing, p.rz * car.facing), lateral }
}

function motorwayProfile(pieces: PathPiece[]): Profile {
  const bends = pieces.filter(piece => piece.curvature !== 0)
  const grid = layout.sections[0]
  const traffic = layout.sections[4], bumper = layout.sections[10]
  const grade = .060
  // Give a marble knocked uphill enough grade to roll past the returning car.
  const carDrop = (s: number) => .27 * clamp(s - traffic.start + 12, 0, 49) + .14 * clamp(s - bumper.start, 0, 26)
  const top = 3 + grade * layout.finishS + 2.3 + 2.1 * bends.length
    + carDrop(layout.finishS) - kickerElevation(motorwayJumps, layout.finishS)
  return {
    roundedLaneDepth: .14,
    collisionResolution: { rowSpacing: .47, bandsPerLane: 5 },
    divider: s => 1 - ease(6, grid.end, s),
    spans: motorwayDeckSpans, deflectors: [],
    wallHeight(s) {
      const carGuard = (start: number, end: number) => ease(start - 5, start, s) * (1 - ease(end, end + 10, s))
      const crossTraffic = carGuard(traffic.start, traffic.start + 55) + carGuard(bumper.start, bumper.end)
      return 1.22 + 3.65 * crossTraffic + bends.reduce((height, bend) => height + bankAt(s, bend, 4.0, 6), 0)
    },
    height(s, lateral) {
      const across = lateral / layout.halfWidth
      let bank = 0, shoulder = 0, bendDrop = 0
      for (const bend of bends) {
        const enter = ease(bend.start - 7, bend.start + 7, s)
        const leave = ease(bend.end - 7, bend.end + 7, s)
        bank -= Math.sign(bend.curvature) * .42 * (enter - leave)
        shoulder += (enter - leave) * (.55 * across ** 2 + .65 * across ** 6)
        bendDrop += 1.05 * (enter + leave)
      }
      const launch = launchTrim(across, layout.launchTrims) * (1 - ease(2, grid.end, s))
      return top - grade * s - 2.3 * (1 - Math.exp(-s / 7.2)) - bendDrop - carDrop(s)
        + kickerElevation(motorwayJumps, s) + bank * lateral + shoulder + launch
    },
  }
}

export function buildMotorwayTrack() {
  const track = buildCourse('motorway', layout, motorwayProfile)
  for (const jump of motorwayJumps) track.collisions.push(kickerShieldCollision(track, jump))
  return track
}
