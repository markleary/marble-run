import prism from './courses/prism-layout.json'
import { buildFrostlineTrack } from './courses/frostline'
import { buildTimberTrack } from './courses/timber'
import { buildWireworksTrack } from './courses/wireworks'
import { buildOrreryTrack } from './courses/orrery'
import { buildKeplerTrack } from './courses/kepler'
import { buildTideglassTrack } from './courses/tideglass'
import { buildSpectralTrack } from './courses/spectral'
import { buildCruxTrack } from './courses/crux'
import { buildAfterglowTrack } from './courses/afterglow'
import { buildMotorwayTrack } from './courses/motorway'
import { buildSantaTrack } from './courses/santa'
import { buildBreakfastTrack } from './courses/breakfast'
import { buildTiltTrack } from './courses/tilt'
import { buildMailTrack } from './courses/mail'
import { buildCyberTrack } from './courses/cyber'
import type { CourseId } from './courses/catalog'

import { bankAt, buildCourse, ease, launchTrim } from './courseGeometry'
import type { PathPiece, Profile } from './courseGeometry'
export type { CourseTrack, CourseSurface, TrackSample } from './courseGeometry'
export type { CourseId } from './courses/catalog'

function prismProfile(pieces: PathPiece[]): Profile {
  const { banks, sections } = prism
  const divider = (s: number) => 1 - ease(pieces[3].end - 7, pieces[3].end + 4, s)
  const timber = sections[4].start + 1.8
  return {
    divider, roundedLaneDepth: prism.roundedLaneDepth, deflectors: [],
    spans: [{ start: 0, end: timber, surface: 'lacquer' }, { start: timber, end: sections[5].end, surface: 'wood' }],
    height(s, lateral) {
      const drop = 0.041 * s + 1.45 * (1 - Math.exp(-s / 8.5))
      const rollers = 0.115 * Math.sin((s - 4.5) * 2 * Math.PI / prism.rollerPitch) * ease(3, 8, s) * (1 - ease(19, 22, s))
      const bank = bankAt(s, pieces[1], banks.first) + bankAt(s, pieces[3], banks.second)
      const across = lateral / prism.halfWidth
      const launchGroove = banks.launchGrooveDepth * Math.exp(-(((across - 0.25) / banks.launchGrooveWidth) ** 2))
      const launchProfile = launchTrim(across, prism.launchTrims) + banks.launchTilt * across + banks.launchFlare * across ** 2 - launchGroove
        + banks.launchShoulder * (1 - ease(-0.49, 0.49, across))
      return 7.6 - drop + rollers + lateral * bank + (1 - ease(2, 20, s)) * launchProfile
    },
  }
}

export const buildPrismTrack = () => buildCourse('prism', prism, prismProfile)
export { buildFrostlineTrack }
const builders = {
  cyber: buildCyberTrack, mail: buildMailTrack,
  prism: buildPrismTrack, frostline: buildFrostlineTrack, timber: buildTimberTrack,
  wireworks: buildWireworksTrack, orrery: buildOrreryTrack, tideglass: buildTideglassTrack,
  kepler: buildKeplerTrack, crux: buildCruxTrack, spectral: buildSpectralTrack, afterglow: buildAfterglowTrack,
  santa: buildSantaTrack, motorway: buildMotorwayTrack, tilt: buildTiltTrack, breakfast: buildBreakfastTrack,
}
export const buildTrack = (id: CourseId) => builders[id]()
