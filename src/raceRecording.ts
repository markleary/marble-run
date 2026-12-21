import { FIXED_DT, type MarbleState, type RaceSimulation } from './simulation'
import type { RaceCheckpoint } from './checkpointRace'
import type { BroadcastDrive } from './broadcast'

// Store the original fixed steps, including the step before each impact. A
// six-marble, four-minute race uses about 3 MiB, reclaimed on the next grid.
const framesPerBlock = 300
const stride = 9 // center, quaternion, distance and speed

export class RaceRecording {
  private readonly blocks: Float32Array[] = []
  private readonly width: number
  private frames = 0
  private readonly marbles: MarbleState[]
  private readonly finish: (number | null)[]
  private readonly stations: { tick: number; gates: RaceCheckpoint[] }[] = []
  private readonly switches: { tick: number; hits: number[] }[] = []

  constructor(heat: RaceSimulation) {
    this.width = heat.marbles.length * stride + 3
    this.marbles = heat.marbles.map(m => ({
      ...m, position: { ...m.position }, previousPosition: { ...m.position },
      rotation: { ...m.rotation }, previousRotation: { ...m.rotation },
    }))
    this.finish = this.marbles.map(() => null)
    this.record(heat)
  }

  get duration() { return (this.frames - 1) * FIXED_DT }

  record(heat: RaceSimulation) {
    const tick = this.frames++
    const index = tick % framesPerBlock
    if (!index) this.blocks.push(new Float32Array(framesPerBlock * this.width))
    const block = this.blocks.at(-1)!
    let i = index * this.width
    for (const m of heat.marbles) {
      const p = m.position, q = m.rotation
      block[i++] = p.x
      block[i++] = p.y
      block[i++] = p.z
      block[i++] = q.x
      block[i++] = q.y
      block[i++] = q.z
      block[i++] = q.w
      block[i++] = m.distance
      block[i++] = m.speed
      this.finish[m.id] = m.finishTime
    }
    const lift = heat.wireworks
    if (lift) {
      block[i++] = lift.height(1)
      block[i++] = lift.charge(1)
      block[i] = lift.barrier(1)
    } else {
      block[i] = heat.timberTilt(1) ?? 0
    }

    // Clock-driven obstacles need only the original seed and display time.
    // Keep sparse snapshots of switches and racks that depend on actual hits.
    const gates = heat.competition?.gates, previous = this.stations[0]?.gates
    if (gates && (!previous || gates.some((g, j) => {
      const last = previous[j]
      return g.arrivals.length !== last.arrivals.length || g.seated.length !== last.seated.length ||
        g.releasedAt !== last.releasedAt || g.pocketAt !== last.pocketAt
    }))) {
      this.stations.unshift({ tick, gates: gates.map(g => ({ ...g, arrivals: [...g.arrivals], seated: [...g.seated] })) })
    }
    const hits = heat.tiltHits, latest = this.switches[0]?.hits
    if (hits && (!latest || hits.some((t, j) => t !== latest[j]))) this.switches.unshift({ tick, hits: [...hits] })
  }

  // The renderer consumes two adjacent poses and interpolates exactly as it
  // does live. Only reuse scratch marbles here, never mutate the finished heat.
  sample(time: number) {
    const frame = Math.min(this.frames - 1, Math.max(0, time / FIXED_DT))
    const tick = Math.ceil(frame), before = Math.max(0, tick - 1)
    const alpha = frame - before
    const a = this.blocks[Math.floor(before / framesPerBlock)], b = this.blocks[Math.floor(tick / framesPerBlock)]
    let i = before % framesPerBlock * this.width, j = tick % framesPerBlock * this.width
    const gates = this.stations.find(s => s.tick <= tick)?.gates
    for (const m of this.marbles) {
      const p = m.previousPosition, q = m.previousRotation
      p.x = a[i]; p.y = a[i+1]; p.z = a[i+2]
      q.x = a[i+3]; q.y = a[i+4]; q.z = a[i+5]; q.w = a[i+6]
      m.previousDistance = a[i+7]
      m.position.x = b[j]; m.position.y = b[j+1]; m.position.z = b[j+2]
      m.rotation.x = b[j+3]; m.rotation.y = b[j+4]; m.rotation.z = b[j+5]; m.rotation.w = b[j+6]
      m.distance = b[j+7]
      m.speed = b[j+8]
      const finish = this.finish[m.id]
      m.finishTime = finish !== null && finish <= time ? finish : null
      m.cutAt = gates?.find(g => g.divertedAt !== null && g.arrivals.at(-1)?.id === m.id)?.number
      i += stride
      j += stride
    }
    const mix = (k: number) => a[i+k] + alpha * (b[j+k] - a[i+k])
    const drive: BroadcastDrive = {
      tiltHits: this.switches.find(s => s.tick <= tick)?.hits,
      timberTilt: () => mix(0),
      wireworks: { height: () => mix(0), charge: () => mix(1), barrier: () => mix(2) },
    }
    return { marbles: this.marbles, gates, drive, elapsed: tick * FIXED_DT, alpha }
  }
}
