import type { CourseTrack } from '../courseGeometry'
import { faders } from './afterglow'
import { motorwayBoosts, motorwayCars } from './motorway'
import { pendulums } from './orrery'
import { santaBelts } from './santaObstacles'

export interface Belt {
  start: number
  end: number
  targetSpeed: number
  traction: number
  brake?: boolean
}

// Extend slightly uphill of the first obstacle to catch a rebounding marble.
// Leave the launchers, knockout funnels and the final mixer duel independent.
function recovery(first: number, last: number): Belt {
  return { start: first - 4, end: last + 2, targetSpeed: 3.5, traction: 3.3 }
}

export function courseBelts(track: CourseTrack): readonly Belt[] {
  switch (track.id) {
    case 'frostline': return [recovery(track.deflectors[0].s, track.deflectors.at(-1)!.s)]
    case 'orrery': return [recovery(pendulums[0].s, pendulums.at(-1)!.s)]
    case 'afterglow': return [recovery(faders[0].s, faders[2].s)]
    case 'motorway': return [
      ...motorwayBoosts,
      recovery(motorwayCars[3].s, motorwayCars[4].s),
    ]
    case 'santa': return santaBelts
    default: return []
  }
}
