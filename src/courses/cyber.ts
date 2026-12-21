import { buildCourse, ease, type CourseTrack, type PathPiece, type Profile } from '../courseGeometry'
import layout from './cyber-layout.json'

export const { skyCabs, pulseLanes, sideJets } = layout
export const cyberCue = (seed: number) => (Math.imul(seed, 2654435761) >>> 0) / 0x100000000 * 47
const angle = (timing: { period: number; phase: number }, seconds: number) =>
  timing.phase + seconds * 2 * Math.PI / timing.period

/** One clock drives the road lights, ventilation shutters, flight paths and physics. */
export const activeLane = (lane: typeof pulseLanes[number], seconds: number) =>
  Math.sin(angle(lane, seconds)) > 0 ? 1 : -1
export const jetPressure = (jet: typeof sideJets[number], seconds: number) =>
  Math.sin(angle(jet, seconds))

/** Cabs hover just above the deck in figure eights. The rear can drift
 * toward an approaching marble, but both outside lanes stay open. */
export function skyCabPose(track: CourseTrack, cab: typeof skyCabs[number], seconds: number) {
  const t = angle(cab, seconds)
  const lateral = cab.travel * Math.sin(t)
  const p = track.sample(cab.s + cab.drift * Math.sin(2 * t), lateral)
  return { x: p.x, y: p.y + .19 + .06 * Math.cos(2 * t), z: p.z, lateral, yaw: Math.atan2(p.tx, p.tz) }
}

function cyberProfile(pieces: PathPiece[]): Profile {
  const bends = pieces.filter(p => p.curvature !== 0)
  const grade = .046
  const top = 5 + grade * layout.finishS + 2.3 + bends.length * 2.2
  return {
    roundedLaneDepth: .15,
    collisionResolution: { rowSpacing: .47, bandsPerLane: 5 },
    divider: s => 1 - ease(6, layout.sections[0].end, s),
    spans: [{ start: 0, end: layout.sections.at(-1)!.end, surface: 'alloy' }],
    deflectors: [],
    wallHeight(s) {
      const tall = bends.some(bend => s >= bend.start - 8 && s <= bend.end + 8)
        || skyCabs.some(cab => Math.abs(s - cab.s) < 10)
      return tall ? 3.4 : 1.5
    },
    height(s, lateral) {
      const across = lateral / layout.halfWidth
      const shoulder = .55 * across ** 2 + .68 * across ** 6
      let height = top - grade * s - 2.3 * (1 - Math.exp(-s / 7.2))
      for (const bend of bends) {
        // Blend the shoulders across adjoining S-bends, reversing the crossfall
        // through the middle without flattening the retaining lips.
        const enter = ease(bend.start - 7, bend.start + 7, s)
        const leave = ease(bend.end - 7, bend.end + 7, s)
        const bank = -.42 * Math.sign(bend.curvature) * lateral
        height += (bank + shoulder) * (enter - leave) - 1.1 * (enter + leave)
      }
      return height
    },
  }
}

export const buildCyberTrack = () => buildCourse('cyber', layout, cyberProfile)
