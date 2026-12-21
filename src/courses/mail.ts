import { buildCourse, clamp, ease, launchTrim, type CourseTrack, type PathPiece, type Profile } from '../courseGeometry'
import layout from './mail-layout.json'

export const { points, train, turntable, suitcases, express } = layout
export const mailCue = (seed: number) => (Math.imul(seed, 2654435761) >>> 0) / 0x100000000 * 60

type Equipment = typeof points | typeof train | typeof turntable | typeof suitcases[number]

/** World frame shared by the yard machinery and its colliders. Local +X points
 * downhill and the locomotive faces local -Z, with the wagon coupled behind. */
export function mailPose(track: CourseTrack, item: Equipment, seconds: number) {
  const phase = item.phase + seconds * 2 * Math.PI / item.period
  const angle = item.kind === 'points' ? .39 * Math.sin(phase) : 0
  const half = points.length / 2
  const lateral = 'travel' in item ? item.travel * Math.sin(phase)
    : item.kind === 'train' ? 2.75 + 3.6 * Math.cos(phase) : half * Math.sin(angle)
  // The heel of the switch rail is fixed to the nose of the fork.
  const s = item.s + half * (1 - Math.cos(angle))
  const p = track.sample(s, lateral)
  const yaw = -Math.atan2(p.tz, p.tx) + (item.kind === 'turntable' ? phase : angle)
  const y = item.kind === 'turntable' ? p.y + .21 : item.kind === 'train' ? track.sample(s).y : p.y
  const warning = item.kind === 'train' && (lateral - train.width / 2 < track.halfWidth || Math.sin(phase) > 0)
  return { x: p.x, y, z: p.z, yaw, warning }
}

const band = (s: number, start: number, end: number, blend: number) =>
  ease(start - blend, start + blend, s) - ease(end - blend, end + blend, s)

function mailProfile(pieces: PathPiece[]): Profile {
  const bends = pieces.filter(piece => piece.curvature !== 0)
  const [grid, , , , , , , junction, , baggage, sprint] = layout.sections
  return {
    roundedLaneDepth: .15,
    collisionResolution: { rowSpacing: .45, bandsPerLane: 6 },
    divider: s => 1 - ease(9, grid.end, s),
    spans: [{ start: 0, end: sprint.end, surface: 'alloy' }],
    deflectors: [],
    widthScale: s => 1 + .4 * band(s, junction.start + 12, junction.end - 4, 10),
    wallHeight: s => 1.3 + 2.25 * (band(s, points.s - 6, points.s + 12, 4)
      + band(s, train.s - 7, train.s + 9, 4) + band(s, turntable.s - 6, turntable.s + 10, 4)
      + band(s, baggage.start, sprint.start + 4, 4) + bends.reduce((n, bend) => n + band(s, bend.start, bend.end, 9), 0)),
    height(s, lateral) {
      const across = lateral / layout.halfWidth
      const launch = launchTrim(across, layout.launchTrims) * (1 - ease(2, grid.end, s))
      let y = 43 - .052 * s - 2.2 * (1 - Math.exp(-s / 7)) + launch
      for (const bend of bends) {
        const enter = ease(bend.start - 8, bend.start + 8, s)
        const leave = ease(bend.end - 8, bend.end + 8, s)
        y -= 1.1 * (enter + leave)
        const bank = -.38 * Math.sign(bend.curvature) * lateral + .48 * across ** 2 + .65 * across ** 6
        y += bank * (enter - leave)
      }
      // The points direct each marble into one of two molded sidings.
      const fork = band(s, points.s + 6, points.s + 18, 4)
      y += fork * (.6 * (2 * Math.abs(across) - 1) ** 2)
      // The rotating rail bed is higher than the surrounding catch deck.
      // Three grooves receive rollers stepping off either end of the table.
      y -= .28 * band(s, turntable.s - 3, turntable.s + 4, 1.4)
      y -= .12 * Math.cos(3 * Math.PI * across) * band(s, turntable.s + 8, turntable.s + 17, 4)
      // A raised spine divides the sweeping bank from the short inner siding.
      const tip = band(s, junction.start - 10, junction.start + 4, 6)
      y += .44 * lateral * tip
      const split = band(s, express.entry - 4, express.merge - 1.5, 4)
      const ridge = 3.25 * (1 - ease(0, .26, Math.abs(across)))
      const chicane = across > 0 ? .56 * (across - .55) * Math.sin((s - express.entry) * .5) : 0
      y += (ridge + chicane) * split
      return y - .12 * clamp(s - baggage.start, 0, layout.finishS - baggage.start)
    },
  }
}

export const buildMailTrack = () => buildCourse('mail', layout, mailProfile)
