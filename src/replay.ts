import type { Highlight } from './highlights'

// The speaking roles follow the entrants, independently of the grid. Pick
// only stand-alone jokes from the awards pack. A clip doesn't confer a medal.
export function replayCall(moment: Highlight, field: readonly { symbol: number }[]) {
  const color = field[moment.id].symbol
  switch (moment.kind) {
    case 'collision': return moment.obstacle
      ? { key: 'hit/' + moment.obstacle + '/' + color }
      : { key: 'award/cannonball/' + color, take: [0, 1, 0, 1, 0, 1][color] }
    case 'jump': return { key: 'award/flyer/' + color, take: [0, 0, 1, 0, 0, 1][color] }
    case 'elimination': return { key: 'cut/' + color }
    case 'photo': return { key: 'narrow/' + color }
    case 'comeback': return { key: 'comeback/' + color }
    case 'decisive': return { key: 'lead/' + color }
    // The third pass take explicitly claims the lead changed.
    case 'overtake': return { key: 'pass/' + color + '/' + field[moment.other!].symbol, take: 0 }
  }
}

interface Shot {
  at: number // seconds into the clip
  time: number // original race time
  rate: number
  trailing: boolean
}

/** A short run-up, slow motion around the action, and room for the reaction.
 * All cuts and changes of speed are functions of elapsed playback time. */
export class ReplayClip {
  private readonly shots: Shot[] = []
  readonly duration: number
  readonly reaction: number
  elapsed = 0
  paused = false

  constructor(readonly index: number, readonly moment: Highlight, private readonly end: number) {
    const { kind, time, start } = moment
    let at = 0
    const shot = (from: number, rate: number, duration: number, trailing = false) => {
      this.shots.unshift({ at, time: from, rate, trailing })
      at += duration
    }
    if (kind === 'comeback') shot(start! - 1, .5, 2, true)
    const action = kind === 'jump' ? start! : time
    const rate = kind === 'photo' ? .25 : kind === 'jump' ? .5 : .3
    const approach = Math.min(action, 1.4)
    const slow = Math.min(approach, .45)
    shot(action - approach, 1, approach - slow)
    shot(action - slow, rate, slow / rate)
    this.reaction = at
    if (kind === 'photo') {
      shot(time, 0, 1.2)
      shot(time, rate, 2.6)
    } else if (kind === 'jump') {
      shot(action, rate, (time - action) / rate)
      shot(time, .75, 1.7)
    } else if (kind === 'elimination') {
      shot(time, rate, 1.7)
      shot(time + rate * 1.7, 1, 2.6)
    } else {
      shot(time, rate, kind === 'comeback' ? 5.5 : 4.4)
    }
    this.duration = at
  }

  current() {
    const { at, time, rate, trailing } = this.shots.find(s => s.at <= this.elapsed)!
    const raceTime = time + (Math.min(this.duration, this.elapsed) - at) * rate
    return {
      time: Math.min(this.end, raceTime), trailing,
      progress: Math.min(1, this.elapsed / this.duration),
      rate: raceTime >= this.end || this.elapsed >= this.duration ? 0 : rate,
    }
  }
}
