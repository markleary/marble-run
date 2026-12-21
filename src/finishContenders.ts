import type { CourseTrack } from './courseGeometry'
import type { MarbleState } from './simulation'

const APPROACH_SECONDS = 1
export const CLOSE_SECONDS = 0.18

/** Identify the next group crossing the stripe, using forward travel on the finish straight. */
export function finishContenders(
  marbles: readonly MarbleState[], track: Pick<CourseTrack, 'finishS' | 'radius'>, stepSeconds: number,
): number[] {
  const running = marbles.filter(m => m.finishTime === null && m.cutAt === undefined && m.stagingAt === undefined)
  if (running.length < 2) return []
  const leader = running.reduce((first, m) => m.distance > first.distance ? m : first)
  const arrivals: { id: number; seconds: number }[] = []
  for (const marble of running) {
    // Require a visible contest within two marble diameters as well as a close projected time.
    if (leader.distance - marble.distance > 4 * track.radius) continue
    const remaining = track.finishS - marble.distance - track.radius
    const forward = marble.distance - marble.previousDistance
    if (remaining <= 0 || forward <= 0) continue
    const seconds = remaining * stepSeconds / forward
    arrivals.push({ id: marble.id, seconds })
  }
  arrivals.sort((a, b) => a.seconds - b.seconds)
  if (arrivals.length < 2 || arrivals[1].seconds > APPROACH_SECONDS) return []
  const group = arrivals.filter(a => a.seconds - arrivals[0].seconds <= CLOSE_SECONDS).map(a => a.id)
  return group.length >= 2 && group.includes(leader.id) ? group : []
}
