import assert from 'node:assert/strict'
import { orreryJumps } from '../src/courses/orreryJumps'
import { RaceHighlights, type HighlightKind } from '../src/highlights'
import { RaceRecording } from '../src/raceRecording'
import { ReplayClip, replayCall } from '../src/replay'
import { packs } from './commentary-lines.mjs'
import { compareRacePosition } from '../src/raceTiming'
import { FIXED_DT, initPhysics, RaceSimulation, type MarbleState } from '../src/simulation'
import { buildTrack, type CourseId } from '../src/track'
import { watchCourseJumps } from './check-jumps'

await initPhysics()

function pose(m: MarbleState) {
  const { position: p, previousPosition: a, rotation: q, previousRotation: b } = m
  return [p.x, p.y, p.z, q.x, q.y, q.z, q.w, a.x, a.y, a.z, b.x, b.y, b.z, b.w,
    m.distance, m.previousDistance, m.speed].map(Math.fround)
}

// Save independent live observations and check them in reverse order after
// the catch tray settles. Half ticks exercise interpolation across blocks.
function checkFrame(race: RaceSimulation, recording: RaceRecording) {
  const { elapsed, wireworks } = race
  const poses = race.marbles.map(pose)
  const gates = structuredClone(race.competition?.gates)
  const hits = race.tiltHits?.slice()
  const tip = race.timberTilt(.5)
  const lift = wireworks && [wireworks.height(.5), wireworks.charge(.5), wireworks.barrier(.5)]
  return () => {
    const frame = recording.sample(elapsed - FIXED_DT / 2)
    assert.equal(frame.elapsed, elapsed)
    assert(Math.abs(frame.alpha - .5) < 1e-8)
    assert.deepEqual(frame.marbles.map(pose), poses)
    assert.deepEqual(frame.gates, gates)
    assert.deepEqual(frame.drive.tiltHits, hits)
    if (tip !== undefined) assert(Math.abs(frame.drive.timberTilt?.(.5)! - tip) < 1e-6)
    if (lift) {
      const car = frame.drive.wireworks!
      const values = [car.height(.5), car.charge(.5), car.barrier(.5)]
      assert(values.every((value, i) => Math.abs(value - lift[i]) < 1e-6))
    }
  }
}

function play(course: CourseId, seed: number, count = 6, knockout = false) {
  const track = buildTrack(course)
  const race = new RaceSimulation(track, count, seed, knockout ? 'knockout' : 'endurance')
  const jumps = course === 'orrery' && watchCourseJumps(track, race, orreryJumps)
  const distances = () => race.marbles.map(m => m.distance)
  const history = [distances()]
  const recording = new RaceRecording(race)
  const checks: (() => void)[] = []
  try {
    race.release()
    assert.deepEqual(race.highlights(), [])
    while (!race.finished && !race.failure) {
      race.step()
      recording.record(race)
      if (history.length % 60 === 0) checks.push(checkFrame(race, recording))
      history.push(distances())
      if (jumps) jumps.observe()
    }
    assert.equal(race.failure, null)
    assert.equal(recording.duration, race.elapsed)
    const clips = race.highlights()
    const [winner, second] = [...race.marbles].sort(compareRacePosition)
    assert.equal(new Set(clips.map(c => c.kind)).size, clips.length)
    assert.equal(clips.some(c => c.kind === 'photo'), second.finishTime! - winner.finishTime! <= .18)
    for (const [i, clip] of clips.entries()) {
      const { kind, id, other, time, start } = clip
      assert(time > 0 && time <= race.elapsed && (!i || time >= clips[i - 1].time))
      assert.notEqual(id, other)
      const replay = new ReplayClip(i, clip, recording.duration)
      assert.equal(replay.current().trailing, kind === 'comeback')
      replay.elapsed = replay.reaction
      assert.equal(replay.current().time, kind === 'jump' ? start : time)
      assert.equal(replay.current().trailing, false)
      if (kind === 'photo') {
        replay.elapsed += .5
        assert.equal(replay.current().time, time)
        assert.equal(replay.current().rate, 0)
      }
      replay.elapsed = replay.duration
      assert(replay.current().time >= time && replay.current().time <= race.elapsed)
      if (kind === 'overtake' || kind === 'decisive' || kind === 'comeback') {
        assert(other !== undefined)
        const tick = Math.ceil(time / FIXED_DT)
        const before = history[tick - 1], after = history[tick]
        assert(before[id] <= before[other] && after[id] >= after[other])
        if (kind !== 'overtake') {
          assert.equal(id, winner.id)
          assert.equal(after[id], Math.max(...after))
        }
        if (kind === 'comeback') {
          assert(start !== undefined && start < time)
          const last = history[Math.round(start / FIXED_DT)]
          assert(last.every((s, j) => j === id || last[id] < s))
        }
      } else if (kind === 'jump') {
        assert(jumps && start !== undefined)
        const airtime = jumps.seconds()
        assert(Math.abs(time - start - Math.max(...airtime.flat())) < 1e-6)
        assert(airtime.some(ramp => Math.abs(time - start - ramp[id]) < 1e-6))
      } else if (kind === 'photo') {
        assert.equal(id, winner.id)
        assert.equal(other, second.id)
        assert.equal(time, winner.finishTime)
      } else if (kind === 'elimination') {
        const gate = race.competition?.gates.find(g => g.number === race.marbles[id].cutAt)
        assert(knockout && gate?.cut)
        assert.equal(gate.divertedAt, time)
        assert.equal(gate.arrivals.at(-2)!.id, other)
      }
    }
    for (let i = 0; i < 90; i++) race.coast()
    for (const check of checks.reverse()) check()
    assert.deepEqual(race.highlights(), clips, 'Catch-tray collisions cannot change a highlight')
    return clips
  } finally {
    race.dispose()
  }
}

// Apply the strict cutoff to the raw impulse, before rounding for display.
const track = buildTrack('prism')
const grid = new RaceSimulation(track, 2, 1)
for (const impulse of [1.99, 2, 2.001]) {
  const field = grid.marbles.map(m => ({ ...m }))
  const moments = new RaceHighlights(field, track.radius, FIXED_DT)
  moments.impact(field[0], 5, impulse, undefined, field[1])
  field[0].finishTime = 35
  field[1].finishTime = 36
  assert.equal(moments.select().some(c => c.kind === 'collision'), impulse > 2)
}
grid.dispose()
assert(!play('prism', 1).some(c => c.kind === 'collision'), 'Skip the 1.97 N·s opening bump')
assert.equal(play('prism', 4).find(c => c.kind === 'collision')?.detail, '2.03 N·s')

const rally = play('frostline', 2)
// Guard curated takes against changes in the recording scripts. An overtake
// can happen anywhere in the pack and a jump or hit needn't earn a medal.
const lines = Object.assign({}, ...Object.values(packs))
for (let color = 0; color < 6; color++) {
  const field = [{ symbol: color }, { symbol: (color + 1) % 6 }]
  for (const kind of ['jump', 'collision', 'overtake'] as const) {
    const { key, take } = replayCall({ kind, id: 0, other: 1, time: 10, detail: '' }, field)
    assert(take !== undefined)
    assert.doesNotMatch(lines[key][take], /Frequent Flyer|Human Cannonball|at the front/)
  }
}
assert.deepEqual(play('frostline', 2), rally)
assert.deepEqual(rally.map(c => [c.kind, c.id, c.other]), [
  ['overtake', 3, 4], ['decisive', 4, 3], ['collision', 1, undefined],
])
assert.equal(rally[2].obstacle, 'stone')
assert.equal(rally[2].detail, '9.08 N·s')
assert.equal(rally[2].time.toFixed(3), '26.767')

// Events on this tick exceed both the audio ceiling and the sound cooldown.
// The strongest was a marble pair, despite the nearby moving stone.
const hit = play('frostline', 64).find(c => c.kind === 'collision')!
assert.deepEqual([hit.id, hit.other, hit.obstacle, hit.detail], [3, 5, undefined, '27.93 N·s'])

const jump = play('orrery', 30).find(c => c.kind === 'jump')!
assert.deepEqual([jump.id, jump.detail], [3, '1.53 s airborne'])
const cut = play('afterglow', 17, 6, true).find(c => c.kind === 'elimination')!
assert.deepEqual([cut.id, cut.other, cut.detail], [0, 5, 'CP 3 · 0.185 s short'])
assert(!play('afterglow', 17).some(c => c.kind === 'elimination'))
const tilt = play('tilt', 22)
assert.equal(tilt.find(c => c.kind === 'comeback')?.id, 4)
assert.equal(tilt.find(c => c.kind === 'decisive')?.other, 0)
play('timber', 12)
play('wireworks', 429)
const kinds = (seed: number): HighlightKind[] => play('prism', seed, 2).map(c => c.kind)
assert.deepEqual(kinds(60), ['decisive', 'photo'])
assert.deepEqual(kinds(34), ['photo'], 'Avoid a second clip of the pass at the stripe')
assert.deepEqual(kinds(1), ['decisive'])
assert.deepEqual(kinds(5), [], 'A quiet race needs no filler')
console.log('All seven replay moments, empty reel, recorded poses, machinery and result locks passed.')
