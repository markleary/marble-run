import type { RaceCheckpoint } from './checkpointRace'
import type { RaceHighlights } from './highlights'
import { compareRacePosition } from './raceTiming'
import type { MarbleState } from './simulation'

const titles = {
  flyer: 'Frequent Flyer', comeback: 'Comeback Kid', cannonball: 'Human Cannonball',
  late: 'Fashionably Late', whisker: 'By a Whisker', front: 'Front Runner',
  untouchable: 'Untouchable', heartbreaker: 'Heartbreaker',
}

export type AwardKind = keyof typeof titles
export interface RaceAward {
  kind: AwardKind
  id: number // Entrant index, independent of the shuffled grid and chosen color.
  title: string
  detail: string
}

export const racing = (m: MarbleState) =>
  m.finishTime === null && m.cutAt === undefined && m.stagingAt === undefined

export function closestCut(gates: readonly RaceCheckpoint[]) {
  let closest: { gate: RaceCheckpoint; margin: number } | undefined
  for (const gate of gates) {
    if (!gate.cut || gate.arrivals.length !== gate.field) continue
    const margin = gate.arrivals.at(-1)!.time - gate.arrivals.at(-2)!.time
    if (margin > 0 && margin <= .25 && margin < (closest?.margin ?? Infinity)) closest = { gate, margin }
  }
  return closest
}

export const formatMargin = (gap: number) => gap < .001 ? '<1 ms' : gap.toFixed(3) + ' s'

/** Fixed-step observations for one heat. Never reorder the simulation field. */
export class RaceAwards {
  private readonly order: MarbleState[]
  private readonly stats
  private leader?: number
  private leadProgress = 0
  private lostLead?: { id: number; progress: number }
  private released = 0

  constructor(marbles: readonly MarbleState[], private readonly dt: number, private readonly seed: number,
    private readonly takeoffs: readonly number[]) {
    this.order = [...marbles]
    this.stats = marbles.map(m => ({
      id: m.id, worst: 0, led: 0, airtime: 0, flight: 0, falling: false, launchUntil: -1,
      impulse: 0, hits: 0, contacts: new Map<number, number>(),
    }))
  }

  impact(m: MarbleState, impulse: number, now: number, obstacle?: number, launched = false) {
    if (!racing(m)) return
    const stats = this.stats[m.id]
    stats.impulse = Math.max(stats.impulse, impulse)
    if (launched) stats.launchUntil = now + .15
    if (obstacle === undefined) return
    // Count one strike even if the same collider pushes back over several ticks.
    const previous = stats.contacts.get(obstacle) ?? -Infinity
    if (now - previous >= .12) stats.hits++
    stats.contacts.set(obstacle, now)
  }

  observe(now: number, supported: (m: MarbleState) => boolean, moments?: RaceHighlights) {
    const order = this.order.sort((a, b) => compareRacePosition(a, b) || a.id - b.id)
    moments?.observe(order, now)
    const loading = order[0].stagingAt !== undefined
    for (let index = 0; index < order.length; index++) {
      const m = order[index]
      const stats = this.stats[m.id]
      if (!racing(m)) {
        stats.flight = 0
        continue
      }
      // Ignore the initial grid and rack transfers. At equal distances both
      // racers share the better position, regardless of their entrant IDs.
      if (!loading && now - this.released >= 1) {
        let place = index
        while (place && compareRacePosition(order[place - 1], m) === 0) place--
        stats.worst = Math.max(stats.worst, place + 1)
      }

      // Begin only at a gap or on a confirmed paddle launch. A bounce off the
      // wall or the receiving deck isn't another jump.
      const rise = m.position.y - m.previousPosition.y
      if (!stats.flight) {
        if (rise <= .002) continue
        if (now > stats.launchUntil && !this.takeoffs.some(s => m.distance >= s && m.distance <= s + .5)) continue
        stats.falling = false
      }
      if (!supported(m)) {
        if (rise < -.002) stats.falling = true
        stats.flight++
      } else {
        if (stats.falling && stats.flight * this.dt >= .3) {
          stats.airtime += stats.flight
          moments?.land(m.id, now, stats.flight * this.dt)
        }
        stats.flight = 0
      }
    }

    const [first, second] = order
    if (loading) {
      this.leader = undefined
      this.released = now
      return
    }
    if (first.finishTime !== null && first.finishTime <= now - this.dt) return
    if (compareRacePosition(first, second) === 0) return
    if (this.leader !== undefined && this.leader !== first.id && this.leadProgress >= .9 &&
        this.leadProgress > (this.lostLead?.progress ?? 0)) {
      this.lostLead = { id: this.leader, progress: this.leadProgress }
    }
    this.leader = first.id
    this.leadProgress = first.progress
    this.stats[first.id].led += (first.finishTime ?? now) - (now - this.dt)
  }

  highlights(gates: readonly RaceCheckpoint[] = []): RaceAward[] {
    const choices: RaceAward[] = []
    const add = (kind: AwardKind, id: number, detail: string) =>
      choices.push({ kind, id, title: titles[kind], detail })
    const finishers = this.order.filter(m => m.finishTime !== null)
    const [winner] = finishers
    if (!winner) return []
    const last = finishers.at(-1)!
    const gap = last.finishTime! - winner.finishTime!

    // A photo cut or a late change for the win takes priority over routine stats.
    const escape = closestCut(gates)
    if (escape) add('whisker', escape.gate.arrivals.at(-2)!.id,
      formatMargin(escape.margin) + ' clear at CP ' + escape.gate.number)
    if (this.lostLead && this.lostLead.id !== winner.id) {
      add('heartbreaker', this.lostLead.id, 'Lost the lead at ' + Math.floor(this.lostLead.progress * 100) + '%')
    }
    const priority = choices.length

    // Break shared bests by race order. Compare obstacle counts only among
    // racers who ran the whole course, and never reward an all-equal field.
    const ranked = this.order.map(m => this.stats[m.id])
    const best = (stat: 'airtime' | 'impulse' | 'led') =>
      ranked.reduce((a, b) => a[stat] >= b[stat] ? a : b)
    const flyer = best('airtime')
    if (flyer.airtime) add('flyer', flyer.id, (flyer.airtime * this.dt).toFixed(2) + ' s airborne')
    const places = finishers.map((m, i) => this.stats[m.id].worst - i - 1)
    const gained = Math.max(...places)
    if (gained >= 2) add('comeback', finishers[places.indexOf(gained)].id, 'Gained ' + gained + ' places')
    const hit = best('impulse')
    if (hit.impulse >= 1.5) add('cannonball', hit.id, 'Hardest hit · ' + hit.impulse.toFixed(2) + ' N·s')
    if (gap >= 1) add('late', last.id, gap.toFixed(2) + ' s behind the winner')
    const hits = finishers.map(m => this.stats[m.id].hits)
    const least = Math.min(...hits)
    if (least < Math.max(...hits)) {
      add('untouchable', finishers[hits.indexOf(least)].id, least ? 'Fewest obstacle hits · ' + least : '0 obstacle hits')
    }
    const front = best('led')
    if (front.led > 0) add('front', front.id, 'Led for ' + front.led.toFixed(1) + ' s')

    // Vary the stories on rematches without consuming simulation randomness.
    if (!choices.length) return []
    const first = choices[(this.seed >>> 0) % (priority || choices.length)]
    const others = choices.filter(a => a.id !== first.id)
    if (!others.length) return [first]
    const otherPriority = choices.slice(0, priority).find(a => a.id !== first.id)
    const index = (Math.imul(this.seed, 2654435761) >>> 16) % others.length
    return [first, otherPriority ?? others[index]]
  }
}
