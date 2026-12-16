import type { RaceSimulation } from '../src/simulation'

// Ignore the launch and fleeting leads between touching marbles. Stop the
// count at the first finish, even when the chase group keeps racing.
export function watchLeaders() {
  const seen = new Set<number>()
  let candidate = -1, since = 0, confirmed = -1, changes = 0
  return {
    observe({ elapsed, marbles }: RaceSimulation) {
      if (elapsed < 4 || marbles.some(m => m.finishTime !== null)) return
      const first = marbles.reduce((a, b) => a.distance >= b.distance ? a : b)
      if (candidate !== first.id) {
        candidate = first.id
        since = elapsed
      }
      if (elapsed - since < 2 || confirmed === candidate) return
      if (confirmed !== -1) changes++
      confirmed = candidate
      seen.add(confirmed)
    },
    get changes() { return changes },
    get leaders() { return seen.size },
  }
}
