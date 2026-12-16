import type { CourseTrack } from '../courseGeometry'
import layout from './breakfast-layout.json'

const [, toaster, stack, alley, , pin, , bowl, spatula] = layout.sections
export const breakfastCue = (seed: number) => (Math.imul(seed, 2654435761) >>> 0) / 0x100000000 * 31
export const toasterLip = toaster.start + 20.4
export const butter = [9, 32, 51].map(d => ({ start: stack.start + d, end: stack.start + d + 7 }))
export const bowlExit = { start: bowl.start + 42, end: bowl.end + 4 }
export const beaters = [-1.45, 1.45, -.6].map((lateral, i) => ({
  s: alley.start + 16 * (i + 1), lateral, rate: [2.45, -2.73, 2.18][i],
  reach: 1.18, radius: .51, height: 1.05,
}))
// A pair of upright whisks orbit a common spindle. Yaw is in world coordinates,
// with each whisk centered at local (+/-reach, 0, 0).
export const beaterYaw = (beater: typeof beaters[number], seconds: number) => beater.rate * seconds
export const rollingPin = { s: pin.start + 25, width: 3, radius: .65, handle: .39 }
export const pinOffset = (seconds: number) => 1.92 * Math.sin(1.34 * seconds)
export const paddles = [
  ...[-1, 1].map(side => ({
    kind: 'toaster' as const, s: toaster.start + 17, lateral: side * 2.35, length: 4.2, width: 4.5,
    period: 2, phase: side < 0 ? 1 : 0, speed: 3.35,
  })),
  { kind: 'spatula' as const, s: spatula.start + 16, lateral: 0, length: 5.2, width: 5.6,
    period: 1.62, phase: 0, speed: 4.25 },
]
export const deckSlope = .046
// Height of the upper face relative to the sloping bed. A quick upstroke
// launches a marble, then the plate retreats before the next cycle.
export function paddleLift(plate: typeof paddles[number], seconds: number) {
  const t = (seconds + plate.phase) % plate.period
  return Math.max(-.13, Math.min(t * plate.speed - .13, .68 - t * 1.35))
}

export const tray = { start: spatula.start + 20, end: spatula.start + 56, halfWidth: 2.95, lift: 1.34, rail: 1.45 }
export function traySample(track: CourseTrack, s: number, lateral = 0) {
  const at = track.sample(tray.start)
  const ds = s - tray.start
  return { ...at, x: at.x + at.tx * ds + at.rx * lateral, z: at.z + at.tz * ds + at.rz * lateral,
    y: at.y - deckSlope * ds + tray.lift }
}
