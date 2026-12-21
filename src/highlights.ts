import { closestCut, formatMargin, racing } from './awards'
import type { RaceCheckpoint } from './checkpointRace'
import { CLOSE_SECONDS } from './finishContenders'
import { compareRacePosition } from './raceTiming'
import type { MarbleState, Obstacle } from './simulation'

export type HighlightKind = 'overtake' | 'collision' | 'jump' | 'elimination' | 'comeback' | 'decisive' | 'photo'
export interface Highlight {
  kind: HighlightKind
  time: number
  id: number
  other?: number
  detail: string
  obstacle?: Obstacle
  start?: number
}

interface Pass {
  id: number
  other: number
  time: number
  spacing: number
  progress: number
}

interface Pair {
  a: MarbleState
  b: MarbleState
  ahead?: number
  pending?: Pass
}

const eligible = (m: MarbleState, tickStart: number) => m.cutAt === undefined && m.stagingAt === undefined &&
  m.liftOrder === undefined && (m.finishTime === null || m.finishTime > tickStart)

// Interpolate both centers at equal course progress. Measuring at the
// closest approach anywhere could select a rear-end collision.
function crossing(a: MarbleState, b: MarbleState, now: number, dt: number): Pass {
  const from = b.previousDistance - a.previousDistance
  const fraction = from / (from + a.distance - b.distance)
  const gap = (axis: 'x' | 'y' | 'z') => (1 - fraction) * (a.previousPosition[axis] - b.previousPosition[axis])
    + fraction * (a.position[axis] - b.position[axis])
  return {
    id: a.id, other: b.id, time: now - dt * (1 - fraction),
    spacing: Math.hypot(gap('x'), gap('y'), gap('z')), progress: a.progress,
  }
}

/** Keep only candidate events, measured on the fixed-step race clock. */
export class RaceHighlights {
  private readonly pairs: Pair[]
  private closest?: Pass
  private leader?: number
  private decisive?: Pass
  private last?: number
  private lastSince = 0
  private readonly trailed: number[] = []
  private readonly comebacks: Highlight[] = []
  private released = 0
  private collision?: Highlight
  private impulse = 0
  private jump?: Highlight
  private airtime = 0

  constructor(private readonly field: readonly MarbleState[], private readonly radius: number, private readonly dt: number) {
    this.pairs = field.flatMap((a, i) => field.slice(i + 1).map(b => ({ a, b })))
  }

  impact(m: MarbleState, time: number, impulse: number, obstacle?: Obstacle, other?: MarbleState) {
    if (impulse < 1.5 || impulse <= this.impulse || !racing(m) || (other && !racing(other))) return
    this.impulse = impulse
    this.collision = { kind: 'collision', time, id: m.id, other: other?.id, obstacle, detail: impulse.toFixed(2) + ' N·s' }
  }

  land(id: number, time: number, seconds: number) {
    if (seconds <= this.airtime) return
    this.airtime = seconds
    this.jump = { kind: 'jump', id, time, start: time - seconds, detail: seconds.toFixed(2) + ' s airborne' }
  }

  observe(order: readonly MarbleState[], now: number) {
    if (now < 3) return
    const first = order[0], last = order.at(-1)!
    // The rack erases an advantage. Keep watching pairs still racing
    // to the cut, but never carry a lead or deficit through a restart.
    const loading = first.stagingAt !== undefined || first.liftOrder !== undefined
    if (loading) {
      this.released = now
      this.leader = undefined
      this.decisive = undefined
      this.trailed.length = 0
    } else if (now - this.released < 1) return

    // Require a full second in outright last, at least two diameters
    // behind the leader, with the original field still racing.
    if (!loading && order.length >= 3 && racing(last) && racing(first) && last.liftOrder === undefined &&
        last.distance < order[order.length - 2].distance && first.distance - last.distance > 4 * this.radius) {
      if (this.last !== last.id) this.lastSince = now
      this.last = last.id
      if (now - this.lastSince >= 1) this.trailed[last.id] = now
    } else this.last = undefined

    const clearLead = !loading && compareRacePosition(first, order[1]) < 0
    if (clearLead && this.leader !== first.id) this.decisive = undefined
    for (const pair of this.pairs) {
      const { a, b } = pair
      if (!eligible(a, now - this.dt) || !eligible(b, now - this.dt)) {
        pair.ahead = undefined
        pair.pending = undefined
        continue
      }
      if (a.distance === b.distance) continue
      const front = a.distance > b.distance ? a : b
      const back = front === a ? b : a
      const clear = front.distance - back.distance >= .25 * this.radius
      if (front.id === pair.ahead) {
        pair.pending = undefined
        continue
      }
      if (pair.ahead !== undefined && front.previousDistance <= back.previousDistance &&
          front.distance > front.previousDistance) {
        const pass = crossing(front, back, now, this.dt)
        if (pass.time <= (front.finishTime ?? Infinity) && pass.time <= (back.finishTime ?? Infinity)) {
          pair.pending = pass
          if (clearLead && first === front && this.leader === back.id) this.decisive = pass
        }
      }
      // Require a visible lead on both sides of a pass. A crossing confirmed
      // by the timing stripe counts even if the noses stay close together.
      if (!clear && front.finishTime === null) continue
      const pass = pair.pending
      if (pass && pass.spacing < (this.closest?.spacing ?? Infinity)) this.closest = pass
      pair.ahead = front.id
      pair.pending = undefined
    }
    if (clearLead) this.leader = first.id
    // A winner can climb from last, lose the lead again, and retake
    // it down the road. Keep the first sustained recovery separately.
    if (clearLead && this.decisive && !this.comebacks[first.id]) {
      const { id, time, other } = this.decisive
      const start = this.trailed[id]
      if (start !== undefined && start < time && (first.finishTime !== null || now - time >= .55)) {
        this.comebacks[id] = { kind: 'comeback', id, other, start, time, detail: 'Gained ' + (order.length - 1) + ' places' }
      }
    }
  }

  select(gates: readonly RaceCheckpoint[] = []): Highlight[] {
    const [winner, second] = [...this.field].sort(compareRacePosition)
    if (winner.finishTime === null || second.finishTime === null) return []
    const clips: Highlight[] = []
    if (this.collision) clips.push(this.collision)
    if (this.jump) clips.push(this.jump)
    const cut = closestCut(gates)
    if (cut) {
      const { gate, margin } = cut
      const { id, time } = gate.arrivals.at(-1)!
      if (this.field[id].cutAt === gate.number) clips.push({
        kind: 'elimination', id, other: gate.arrivals.at(-2)!.id, time,
        detail: 'CP ' + gate.number + ' · ' + formatMargin(margin) + ' short',
      })
    }
    const gap = second.finishTime - winner.finishTime
    if (gap > 0 && gap <= CLOSE_SECONDS) clips.push({
      kind: 'photo', id: winner.id, other: second.id, time: winner.finishTime, detail: 'Won by ' + formatMargin(gap),
    })
    const comeback = this.comebacks[winner.id]
    if (comeback) clips.push(comeback)
    if (this.decisive?.id === winner.id) {
      const { id, other, time, progress } = this.decisive
      if ((!comeback || time - comeback.time > .75) && (gap > CLOSE_SECONDS || winner.finishTime - time > .75)) {
        clips.push({ kind: 'decisive', id, other, time, detail: 'Took the lead at ' + Math.floor(100 * progress) + '%' })
      }
    }
    if (this.closest) {
      const { id, other, time, progress } = this.closest
      // Don't play a second copy of the deciding move or a pass during
      // the same collision, cut or touchdown.
      if (!clips.some(c => Math.abs(c.time - time) < .75 && [c.id, c.other].some(x => x === id || x === other))) {
        clips.push({ kind: 'overtake', id, other, time, detail: 'Passed at ' + Math.floor(100 * progress) + '%' })
      }
    }
    return clips.sort((a, b) => a.time - b.time)
  }
}
