import type { CourseTrack, TrackSample } from '../courseGeometry'
import layout from './tilt-layout.json'

const [, alley, , gallery, row, , ramp, bonus, , finale] = layout.sections
export const bumper = { radius: .72, height: 1.05 }
export const target = { width: 1.38, depth: .32, height: 1.12 }
export const targetDropSeconds = .15
export const sling = { points: [[-2, 0], [2, 0], [.45, -1.42]], height: .9 }
export const flipper = { length: 3.55, radius: .31, height: .78 }
export const jackpot = { start: ramp.start + 6, end: ramp.end - 4, halfWidth: 1.05 }

// Test the flat, raised part of the ramp. An entrant can roll off either edge.
export function onJackpot(track: CourseTrack, s: number, position: { x: number, y: number, z: number }) {
  if (s < jackpot.start + 10 || s > jackpot.end - 10) return false
  const p = track.sample(s)
  const lateral = (position.x - p.x) * p.rx + (position.z - p.z) * p.rz
  return Math.abs(lateral) < jackpot.halfWidth && position.y > p.y
}

export type TiltKind = 'bumper' | 'target' | 'sling' | 'flipper'
export interface TiltMachine {
  id: number
  kind: TiltKind
  s: number
  lateral: number
  side: number
  at: TrackSample
  yaw: number
}
export function tiltMachines(track: CourseTrack): TiltMachine[] {
  const list: TiltMachine[] = []
  function add(kind: TiltKind, s: number, lateral: number) {
    const at = track.sample(s, lateral)
    list.push({ id: list.length, kind, s, lateral, side: Math.sign(lateral) || 1, at, yaw: -Math.atan2(at.tz, at.tx) })
  }
  for (const [ds, lane] of [[9, -.65], [16, 2.6], [23, -2.85], [38, -1.75], [38, 1.75],
    [47, 0], [63, -2.55], [68, 2.6], [74, -.45]]) add('bumper', alley.start + ds, lane)
  for (const [ds, lanes] of [[9, [-3, -1, 1, 3]], [26, [-3.7, -1.85, 0, 1.85, 3.7]], [44, [-3, -.8, 1.4]]] as const) {
    for (const lane of lanes) add('target', gallery.start + ds, lane)
  }
  for (const [ds, side] of [[7, -1], [15, 1], [31, 1], [40, -1]]) add('sling', row.start + ds, side * 4.76)
  add('bumper', row.start + 23, .25)
  for (const side of [-1, 1]) {
    add('bumper', jackpot.start + 18, 4.03 * side)
    add('bumper', jackpot.end - 16, 4.03 * side)
    add('sling', bonus.start + 12, side * 4.76)
    add('target', bonus.start + 22, side * 2.65)
    add('bumper', bonus.start + 33, side * 1.45)
  }
  add('target', bonus.start + 22, 0)
  add('bumper', finale.start + 11, -.65)
  add('flipper', finale.start + 24, -4.28)
  add('flipper', finale.start + 48, 4.28)
  return list
}

// The rubber bat rests pointing downhill, then flicks across the outside lanes.
export const tiltCue = (seed: number) => (Math.imul(seed, 2654435761) >>> 0) / 0x100000000 * 19
export function flipperYaw(m: TiltMachine, seconds: number) {
  const cycle = .5 + .5 * Math.cos(seconds * (m.side > 0 ? 2.53 : 2.86) + m.side)
  return m.yaw + m.side * (.35 + 1.13 * cycle ** 2)
}
