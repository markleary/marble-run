import type { CourseTrack } from '../courseGeometry'
import { frostlineBelts } from './frostline'
import { bobbins, liftInlet } from './wireworks'
import wireworks from './wireworks-layout.json'
import { faders } from './afterglow'
import { motorwayBoosts, motorwayCars } from './motorway'
import { pendulums } from './orrery'
import { santaBelts } from './santaObstacles'
import { express, points, train, turntable, suitcases } from './mail'

export interface Belt {
  start: number
  end: number
  targetSpeed: number
  traction: number
  brake?: boolean
  side?: -1 | 1
}

// Extend slightly uphill of the first obstacle to catch a rebounding marble.
// Leave the launchers, knockout funnels and the final mixer duel independent.
function recovery(first: number, last: number): Belt {
  return { start: first - 4, end: last + 2, targetSpeed: 3.5, traction: 3.3 }
}

export function courseBelts(track: CourseTrack): readonly Belt[] {
  switch (track.id) {
    case 'frostline': return frostlineBelts
    case 'wireworks': return [
      // A standing ball on the inside lip needs help as the banks flatten.
      ...[wireworks.sections[4], wireworks.sections[6]].map(turn => ({
        start: turn.end - 6.5, end: Math.min(turn.end + 6.5, liftInlet), targetSpeed: 1.1, traction: 2.4,
      })),
      // The receiving rollers stop a rebound going back over the open edge.
      { start: wireworks.upperEnd, end: bobbins[0].s - 1.5, targetSpeed: 3, traction: 8 },
      { ...recovery(bobbins[0].s, bobbins[1].s), targetSpeed: 2.6, traction: 2.4 },
    ]
    case 'mail': return [
      recovery(points.s - 3, points.s + 8),
      { ...recovery(train.s - 7, train.s + 5), targetSpeed: 4.6 },
      { ...recovery(turntable.s - 3, turntable.s + 11), targetSpeed: 4.7 },
      // A low-speed feeder clears the low side of the bank as it unwinds.
      { start: express.entry - 21, end: express.entry + 4, targetSpeed: 2.8, traction: 3.3 },
      { start: express.entry + 4, end: express.merge - 6, side: -1, targetSpeed: 9.1, traction: 2.1 },
      { start: express.merge - 14, end: express.merge - 2, side: 1, targetSpeed: 5.1, traction: 2, brake: true },
      { ...recovery(suitcases[0].s, suitcases.at(-1)!.s + 6), targetSpeed: 5.8, traction: 5.5 },
    ]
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
