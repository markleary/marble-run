import { bankAt, buildCourse, clamp, ease, launchTrim, shoulderFraction, type CourseTrack, type PathPiece, type Profile } from '../courseGeometry'
import layout from './frostline-layout.json'

const [gate, esses, timber, field, , curling, bridge] = layout.sections
export const stones = layout.stones
export const frostlineCue = (seed: number) => (Math.imul(seed, 2654435761) >>> 0) / 0x100000000 * 17

export function stonePose(track: CourseTrack, stone: typeof stones[number], seconds: number) {
  const lateral = stone.center + stone.travel * Math.sin(stone.phase + seconds * 2 * Math.PI / stone.period)
  return { ...track.sample(stone.s, lateral), lateral }
}

export const frostlineBelts = [
  { start: field.start - 2, end: field.end, targetSpeed: 5.4, traction: 5 },
  { start: curling.start, end: curling.end, targetSpeed: 6.2, traction: 5.6 },
]

function frostProfile(pieces: PathPiece[]): Profile {
  const [first, second, rollers, skate] = pieces.filter(piece => piece.curvature !== 0)
  // The guard stays high while the bank falls away beneath the fastest outside lines.
  const exitGuard = (s: number, bend: PathPiece) =>
    ease(bend.end - 10, bend.end - 3, s) * (1 - ease(bend.end + 5, bend.end + 10, s))
  return {
    wallHeight: s => 1 + 1.6 * (exitGuard(s, second) + exitGuard(s, skate)),
    divider: s => 1 - ease(5, gate.end, s),
    deflectors: layout.deflectors,
    spans: [
      { start: gate.start, end: gate.end, surface: 'wood' },
      { start: esses.start, end: esses.end, surface: 'ice' },
      { start: timber.start, end: timber.end, surface: 'wood' },
      { start: field.start, end: curling.end, surface: 'ice' },
      { start: bridge.start, end: bridge.end, surface: 'wood' },
    ],
    height(s, lateral) {
      // Work uphill from the catch tray so changes in grade leave the bridge above the brook.
      const slope = .11 * (bridge.end - s) + 1.85 * Math.exp(-s / 6.5)
      const fieldSlope = .08 * clamp(field.end - s, 0, field.end - field.start + 2)
      const launch = (1 - ease(1.8, 17, s)) * launchTrim(lateral / layout.halfWidth, layout.launchTrims)
      // Integrate a varying downhill grade: each crest can release a ball from rest.
      const phase = clamp((s - timber.start) / layout.rollerPitch, 0, 3) * 2 * Math.PI
      const waves = .059 * (6 * Math.PI - phase + Math.sin(phase))
      const approach = .85 * (1 - ease(timber.start - 1, field.start, s))
      const entry = bankAt(s, first, 1, 5.4), returnBend = bankAt(s, second, 1, 5.4)
      const turn = bankAt(s, rollers, 1, 5.6), final = bankAt(s, skate, 1, 5.6)
      const bank = -.12 * entry + .15 * returnBend - .27 * turn - .30 * final
      const shoulder = (.75 * (entry + returnBend) + 2.4 * turn + 1.3 * final)
        * shoulderFraction(lateral, layout.halfWidth) ** 4
      const crossfall = .018 * Math.sin((s - field.start) * .22) * ease(field.start - 2, field.start + 2, s)
        * (1 - ease(field.end - 2, field.end + 2, s))
      return 1.7 + slope + fieldSlope + launch + waves + approach + shoulder + lateral * (bank + crossfall)
    },
  }
}

export const buildFrostlineTrack = () => buildCourse('frostline', layout, frostProfile)
