import assert from 'node:assert/strict'
import { FIXED_DT, type MarbleState } from '../src/simulation'
import type { CourseTrack } from '../src/track'

// Maximum mean seconds per racer below two units/s on a full grid.
const freeRunning: Record<string, number> = {
  'Trestle Switchbacks': 1,
  'Timber Rollers': .5,
  'Skating Turn': .5,
  'Standing Wave Gallery': 2,
  'Solar Orbit': 1,
  'Semaphore Bend': .3,
  'Boiler Curve': .3,
  'Sorting Loop': .3,
  'Comet Skips': .3,
  'Induction Gallery': .2,
  'Polarity Inverter': .2,
  'Neon Narrows': .3,
  'Reactor Loop': .3,
  'Wind Tunnel': .3,
  'Circuit Switchbacks': .3,
  'Satellite Bend': .3,
}

// Phase and contact vary more around moving obstacles. Check recovery
// here on the long soak and report it on short reproductions.
const slowSeconds: Record<string, number> = {
  ...freeRunning,
  'Snowcap Slalom': 1,
  'Curling Run': .6,
  'Escapement Gallery': .6,
  'Flying Switch': 1,
  'Turntable': 1.2,
  'Baggage Claim': 1.5,
  'Crossfader Alley': 1.3,
  'Peppermint Pinwheels': 1,
  'Pop-Up Parcel Works': 1.5,
  'Bumper Run': 1.6,
  'Skycab Slalom': 1.2,
  'Rush Hour': 1.2,
  'Eggbeater Alley': 1.5,
  'The Rolling Pin': 1.2,
}

export function watchPace(track: CourseTrack) {
  const sections = track.sections.filter(section => section.name in slowSeconds)
    .map(section => ({ ...section, slow: 0, nearStop: 0, edgeLosses: 0 }))
  if (!sections.length) return
  const previous = Array<number>(track.laneCount).fill(0)
  return {
    observe(marbles: MarbleState[]) {
      for (const marble of marbles) {
        const s = marble.distance
        const section = sections.find(part => s >= part.start && s < part.end)
        if (!section || marble.finishTime !== null) {
          previous[marble.id] = 0
          continue
        }
        // Progress alone overstates speed on the inside of a bend. Measure
        // actual movement along the tangent and ignore sideways motion.
        const frame = track.sample(s)
        const { x, z } = marble.position
        const forward = ((x - marble.previousPosition.x) * frame.tx + (z - marble.previousPosition.z) * frame.tz) / FIXED_DT
        if (forward < 2) section.slow++
        if (forward < 1) section.nearStop++
        const before = previous[marble.id]
        const lateral = (x - frame.x) * frame.rx + (z - frame.z) * frame.rz
        if (before > 1.5 && forward < .55 * before && Math.abs(lateral) > track.halfWidth - .5) section.edgeLosses++
        previous[marble.id] = forward
      }
    },
    report(heats: number) {
      const racers = heats * track.laneCount
      return Object.fromEntries(sections.map(({ name, slow, nearStop, edgeLosses }) => {
        const seconds = slow * FIXED_DT / racers
        if (heats >= (name in freeRunning ? 4 : 100)) {
          assert.ok(seconds < slowSeconds[name], name + ': averaged ' + seconds + 's below two units/s.')
          assert.ok(edgeLosses < .1 * racers, name + ': ' + edgeLosses + ' abrupt speed losses near the guard in ' + racers + ' runs.')
        }
        return [name, { slowSeconds: +seconds.toFixed(2), nearStopSeconds: +(nearStop * FIXED_DT / racers).toFixed(2), edgeLosses }]
      }))
    },
  }
}
