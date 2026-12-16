import { bankAt, buildCourse, ease, launchTrim, type CourseTrack, type PathPiece, type Profile } from '../courseGeometry'
import { bowlExit, butter, deckSlope, toasterLip, tray, traySample } from './breakfastObstacles'
import layout from './breakfast-layout.json'

const [, toaster, stack, alley, , pin, milk, , spatula] = layout.sections
function handleOffset(s: number) {
  if (s <= tray.start + 10 || s >= tray.end) return 0
  return 5.2 * Math.sin(Math.PI * (s - tray.start - 10) / (tray.end - tray.start - 10)) ** 2
}

function breakfastProfile(pieces: PathPiece[]): Profile {
  const bends = pieces.filter(piece => piece.curvature)
  const turn = (s: number) => bends.reduce((value, p) => value + bankAt(s, p, Math.sign(p.curvature), 7), 0)
  const spans: Profile['spans'] = [
    { start: 0, end: toaster.start, surface: 'wood' },
    { start: toaster.start, end: stack.start, surface: 'alloy' },
  ]
  let start = stack.start
  for (const patch of butter) {
    spans.push({ start, end: patch.start, surface: 'lacquer' }, { ...patch, surface: 'ice' })
    start = patch.end
  }
  spans.push({ start, end: alley.start, surface: 'lacquer' },
    { start: alley.start, end: pin.start, surface: 'alloy' },
    { start: pin.start, end: milk.start, surface: 'wood' },
    { start: milk.start, end: spatula.start, surface: 'glass' },
    { start: spatula.start, end: layout.sections.at(-1)!.end, surface: 'alloy' })
  return {
    spans, deflectors: [], roundedLaneDepth: .13,
    collisionResolution: { rowSpacing: .38, bandsPerLane: 8 },
    divider: s => 1 - ease(6, toaster.start, s),
    wallHeight: s => {
      if (s >= tray.start + 12 && s <= tray.end) return 1.02
      return (s >= toaster.start && s < stack.start) || s >= spatula.start ? 5.2 : 1.95
    },
    lateralShift: handleOffset,
    height(s, lateral) {
      const across = lateral / layout.halfWidth
      const launch = launchTrim(across, layout.launchTrims) * (1 - ease(2, toaster.start, s))
      const crumb = .29 * ease(toasterLip - 1.3, toasterLip, s) * (1 - ease(toasterLip, toaster.start + 22.2, s))
      // Roll up the cutting board's rounded edges instead of striking a
      // vertical wall after a glancing blow from the rolling pin.
      const board = ease(pin.start, pin.start + 10, s) * (1 - ease(pin.end - 10, pin.end, s))
      const curl = board * .71 * (Math.max(0, Math.abs(lateral) - 3.5) / 1.3) ** 2
      const bank = turn(s)
      const shoulder = Math.abs(bank) * (.48 * across ** 2 + .8 * across ** 6) - .31 * bank * lateral
      // On the last part of the bowl the high rim and the low drain become
      // separate channels. Taper the ridge away on the flat run to the flip.
      const fork = ease(bowlExit.start, bowlExit.start + 8, s) * (1 - ease(bowlExit.end - 8, bowlExit.end, s))
      const lip = .83 * (1 - ease(0, 1.23, Math.abs(lateral))) + .78 * (1 - ease(-1.5, 1.5, lateral))
      return 27 - deckSlope * s + 1.6 * Math.exp(-s / 7) + launch + crumb + curl + shoulder + fork * lip
    },
  }
}

export function buildBreakfastTrack(): CourseTrack {
  const base = buildCourse('breakfast', layout, breakfastProfile)
  // The upper route runs straight over the curved handle. Leave enough
  // clearance to roll underneath and let the shortcut drop onto the runout.
  const vertices: number[] = [], indices: number[] = []
  for (const s of [tray.start, tray.end]) {
    for (const side of [-1, 1]) {
      const { x, y, z } = traySample(base, s, side * tray.halfWidth)
      vertices.push(x, y + (side < 0 ? tray.rail : 0), z, x, y + (side > 0 ? tray.rail : 0), z)
    }
  }
  for (let i = 0; i < 3; i++) indices.push(i, i + 1, i + 4, i + 1, i + 5, i + 4)
  base.collisions.push({ surface: 'alloy', vertices: new Float32Array(vertices), indices: new Uint32Array(indices) })
  return {
    ...base,
    locate(x, z, hint, y) {
      const point = base.locate(x, z, hint, y)
      if (point.s >= tray.start && point.s <= tray.end && y !== undefined && y >= traySample(base, point.s).y) {
        point.lateral += handleOffset(point.s)
      }
      return point
    },
  }
}
