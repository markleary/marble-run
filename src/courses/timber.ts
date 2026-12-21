import { buildCourse, clamp, ease, launchTrim, shoulderFraction, type CourseTrack, type PathPiece, type Profile } from '../courseGeometry'
import layout from './timber-layout.json'

const { apron, apronGrade, deckGrade } = layout.bridge
const { start, end } = layout.sections[5]
export const bridgeSpans = [
  { start, end: start + apron, left: 0, right: -1 },
  { start: start + apron, end: end - apron, left: -1, right: 1 },
  { start: end - apron, end, left: 1, right: 0 },
]

/** Positive tip travel lowers the entrance and raises the exit. Each apron
 * telescopes along its own slope to keep both hinge lines closed. */
export function bridgePose(track: CourseTrack, span: typeof bridgeSpans[number], tip: number) {
  const p = track.sample((span.start + span.end) / 2)
  const y0 = track.sample(span.start).y + span.left * tip
  const y1 = track.sample(span.end).y + span.right * tip
  const run = span.end - span.start
  const pitch = Math.atan2(y1 - y0, run), yaw = -Math.atan2(p.tz, p.tx)
  return { x: p.x, y: (y0 + y1) / 2, z: p.z, pitch, yaw, length: Math.hypot(run, y1 - y0) }
}

function corkscrewProfile(pieces: PathPiece[]): Profile {
  const helixStart = layout.sections[1].start
  const helixEnd = layout.sections[2].end
  const reeding = layout.sections[4]
  const helixGrade = layout.turnDrop / (2 * Math.PI * layout.drumRadius)
  const baseGrade = .082
  const divider = (s: number) => (1 - ease(4, helixStart, s))
    + .24 * ease(reeding.start, reeding.start + 2, s) * (1 - ease(reeding.end - 2, reeding.end, s))

  // Bend the bank about its high shoulder. This extra descent keeps a stopped
  // inside marble rolling forward as the curved deck unwinds into a straight.
  function bankHeight(s: number, lateral: number, start: number, end: number, slope: number, blend: number) {
    const entry = ease(start - blend, start + blend, s)
    const exit = ease(end - blend, end + blend, s)
    return slope * lateral * entry * (1 - exit) - Math.abs(slope) * layout.halfWidth * .66 * (entry + exit)
  }

  return {
    divider, layered: true, deflectors: [],
    wallHeight(s) {
      const switchback = ease(helixEnd - .5, helixEnd + 4, s) * (1 - ease(reeding.start - .5, reeding.start + 4, s))
      const exit = ease(reeding.start - 8, reeding.start - 3, s) * (1 - ease(end + 2, end + 7, s))
      return .88 + .50 * switchback + 1.4 * exit + .12 * ease(layout.finishS + .4, layout.sections[6].end, s)
    },
    spans: [{ start: 0, end: start, surface: 'wood' }, { start: end, end: layout.sections[6].end, surface: 'wood' }],
    height(s, lateral) {
      const distanceOnDrum = Math.max(0, Math.min(s, helixEnd) - helixStart)
      const drop = baseGrade * s + (helixGrade - baseGrade) * distanceOnDrum + 2.3 * (1 - Math.exp(-s / 6))
      const bank = bankHeight(s, lateral, helixStart, helixEnd, -.36, 5.5)
        + bankHeight(s, lateral, pieces[7].start, pieces[7].end, .17, 4)
        + bankHeight(s, lateral, pieces[9].start, pieces[9].end, -.16, 4)
      const trim = launchTrim(lateral / layout.halfWidth, layout.launchTrims)
      // Carry the pack across both reversals in one rounded trough.
      // Open it gradually onto the reeded run under the taller clear guards.
      const trough = 2.75 * shoulderFraction(lateral, layout.halfWidth) ** 2 * ease(helixEnd - 8, helixEnd + 4, s)
        * (1 - ease(reeding.start - 6, reeding.start + 7, s))
      // The fixed deck meets the flat moving plates without a raised lip.
      // Both aprons retain a downhill grade even at full travel.
      const aprons = clamp(s - start, 0, apron) + clamp(s - (end - apron), 0, apron)
      const deck = clamp(s - start - apron, 0, end - start - 2 * apron)
      const shoulder = .038 * Math.abs(lateral / layout.halfWidth) ** 5
        * ease(start - 2, start, s) * (1 - ease(end, end + 2, s))
      return 25.1 - drop + bank + trim * (1 - ease(2, helixStart, s)) + trough
        - (apronGrade - baseGrade) * aprons - (deckGrade - baseGrade) * deck - shoulder
    },
  }
}

export function buildTimberTrack() {
  // The space between the two fixed decks is occupied by moving wood.
  return { ...buildCourse('timber', layout, corkscrewProfile), takeoffs: [] }
}
