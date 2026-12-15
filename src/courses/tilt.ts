import { bankAt, buildCourse, ease, launchTrim, type PathPiece, type Profile } from '../courseGeometry'
import layout from './tilt-layout.json'
import { jackpot } from './tiltObstacles'

function tiltProfile(pieces: PathPiece[]): Profile {
  const turns = pieces.filter(p => p.curvature)
  const launch = layout.sections[0]
  const bend = (s: number) => turns.reduce((bank, p) => bank + bankAt(s, p, Math.sign(p.curvature), 7), 0)
  return {
    divider: s => 1 - ease(5, launch.end - 2, s),
    roundedLaneDepth: .13,
    collisionResolution: { rowSpacing: .47, bandsPerLane: 8 },
    wallHeight: s => 1.6 + Math.abs(bend(s)) * .65,
    spans: [{ start: 0, end: layout.sections.at(-1)!.end, surface: 'lacquer' }],
    deflectors: [],
    height(s, lateral) {
      const across = lateral / layout.halfWidth
      const launchY = launchTrim(across, layout.launchTrims) * (1 - ease(2, launch.end, s))
      const bank = bend(s)
      const turn = Math.abs(bank) * (.48 * across ** 2 + .68 * across ** 6) - .31 * bank * lateral
      // The narrow raised ribbon and the outer bypasses form a single continuous mesh.
      const lift = ease(jackpot.start, jackpot.start + 10, s) * (1 - ease(jackpot.end - 10, jackpot.end, s))
      const crown = 1 - ease(jackpot.halfWidth, 1.85, Math.abs(lateral))
      const ramp = lift * crown * (1.35 + .1 * lateral ** 2)
      return 25.6 - .046 * s + 1.6 * Math.exp(-s / 7) + launchY + turn + ramp
    },
  }
}
export const buildTiltTrack = () => buildCourse('tilt', layout, tiltProfile)
