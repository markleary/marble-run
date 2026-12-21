import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { RaceCommentary } from '../src/commentary'
import { liveries } from '../src/liveries'
import { Standings } from '../src/standings'
import { buildTrack } from '../src/track'
import { courseIds, checkpointCourseIds, type CourseId } from '../src/courses/catalog'
import { initPhysics, RaceSimulation } from '../src/simulation'
import { compareRacePosition } from '../src/raceTiming'
import { finishContenders } from '../src/finishContenders'
import { jackpot } from '../src/courses/tiltObstacles'
import index from '../src/viraj.json'

const lines = new Map(Object.values(index).flatMap(pack => Object.entries(pack.lines)))
const colors = [3, 2, 5, 0, 4, 1] // shuffled liveries, distinct from the randomized starting grid
await initPhysics()

function checkSessionCalls() {
  const palette = liveries.map(l => l.color)
  const standings = new Standings(palette)
  const azure = { name: 'Sky Blue', color: palette[3] }
  const red = { name: 'Red', color: palette[0] }
  const field = [red, azure]
  const track = buildTrack('prism')
  function opener(seed: number, racers = field) {
    const booth = new RaceCommentary(track, racers.map(r => palette.indexOf(r.color)))
    const key = booth.start(seed, standings.sessionForm(racers))
    assert(lines.has(key), 'Missing opener ' + key)
    return key
  }
  const ordinary = /^start(\/2)?$/
  assert.match(opener(1), ordinary)
  standings.record('z', [azure, red])
  standings.record('z', [azure, red])
  assert.equal(opener(1), 'defend/3')
  assert.equal(opener(2), 'runnerUp/0')
  assert.match(opener(4), ordinary)
  standings.record('a', [{ ...azure, name: ' sky   BLUE ' }, red])
  assert.equal(opener(1), 'double/3')
  assert.match(opener(7), ordinary)
  // A new name or a new color breaks the match, even in the same slot.
  const newcomer = { ...azure, name: 'New player' }
  assert.equal(opener(1, [red, newcomer]), 'runnerUp/0')
  assert.match(opener(1, [newcomer, { ...azure, color: palette[4] }]), ordinary)
  standings.record('b', [azure, red])
  assert.equal(opener(1), 'streak/3')
  standings.record('c', [azure, red])
  assert.equal(opener(1), 'streak/3')
  standings.record('d', [red, azure])
  assert.equal(opener(1), 'defend/0')
  standings.record('e', [azure, red])
  assert.equal(opener(1), 'defend/3')
  standings.reset('session')
  assert.match(opener(1), ordinary)
  assert.equal(standings.totals('all-time')[0].wins, 5)
}
checkSessionCalls()

function checkGrandPrixCalls() {
  const track = buildTrack('prism')
  const race = new RaceSimulation(track, colors.length, 1)
  const cup = { round: 4, total: 4, leader: 5, tied: false, projected: 5 }
  const booth = new RaceCommentary(track, colors)
  // Even a returning streak must give way to the championship opener.
  const previous = { winner: 1, streak: 3 }
  function opener(round: number, tied = false, seed = 1) {
    const key = booth.start(seed, previous, { ...cup, round, tied })
    assert(lines.has(key), 'Missing cup opener ' + key)
    return key
  }
  try {
    assert.equal(opener(1, true), 'cupStart')
    assert.equal(opener(2), 'cupLeader/5')
    assert.equal(opener(2, false, 4), 'cupRound')
    assert.equal(opener(3, true), 'cupTied')
    // Feed the booth a changing title projection, independent of who leads
    // on track. Ignore brief changes, repeat calls and non-final rounds.
    const sample = (elapsed: number, projected: number, speaking: boolean, round = 4) =>
      booth.update({ seed: 1, elapsed, marbles: race.marbles, mailRoutes: undefined },
        false, speaking, { ...cup, round, projected })
    sample(6, 1, true, 3)
    assert(!sample(9, 1, false, 3)?.startsWith('cupProjection/'))
    assert.equal(opener(4, true), 'cupFinalTied')
    assert.equal(opener(4), 'cupFinal')
    sample(6, 1, true)
    sample(7, 5, true)
    assert.equal(sample(8, 5, true), undefined)
    assert.equal(sample(9, 5, false), 'cupProjection/5')
    sample(10, 3, true)
    assert(!sample(12, 3, false)?.startsWith('cupProjection/'))
    assert.equal(sample(26, 3, false), 'cupProjection/3')
    assert(!sample(44, 3, false)?.startsWith('cupProjection/'))
    for (const color of colors) {
      assert(lines.has('cupProjection/' + color))
      assert(lines.has('champion/' + color))
    }
  } finally { race.dispose() }
}
checkGrandPrixCalls()

function run(id: CourseId, seed: number, count: number, knockout = false, toggleAt = Infinity) {
  const track = buildTrack(id)
  const race = new RaceSimulation(track, count, seed, knockout ? 'knockout' : 'endurance')
  const booth = { lastAside: -Infinity }
  let commentator = new RaceCommentary(track, colors.slice(0, count), booth)
  const calls: string[] = []
  const contacts = new Map<string, number>()
  const beaterLeaders = new Map<string, number>()
  const trailed = new Set<number>()
  let busyUntil = 0
  let lastAside = -Infinity
  function record(key: string) {
    const takes = lines.get(key)
    assert(takes, 'Missing line ' + key)
    // Use the longest take to exercise busy periods at normal speed.
    const duration = Math.max(...takes.map(t => Number(t[1]))) / 8000
    if (key === 'story' || key === 'quip') {
      assert(duration <= (key === 'quip' ? 4.6 : 6.2), 'Update the forecast for longer takes')
      assert(race.elapsed - busyUntil >= 1.4, 'Leave a pause after the previous call')
      assert(race.elapsed >= 10 && race.elapsed - lastAside > 55)
      assert(!race.competition?.gates.some(g => g.phase === 'loading'))
      if (key === 'quip') assert(!calls.includes('quip'))
      lastAside = race.elapsed
    }
    busyUntil = race.elapsed + duration
    calls.push(key)
  }
  try {
    record(commentator.start(seed))
    assert(['start', 'start/' + count].includes(calls[0]))
    race.release()
    let tick = 0
    while (!race.finished) {
      for (const impact of race.step()) {
        commentator.contact(impact, race)
        if (impact.obstacle) {
          const key = 'hit/' + impact.obstacle + '/' + colors[impact.id]
          contacts.set(key, race.elapsed)
          if (impact.obstacle === 'eggbeater') {
            const prior = [...race.marbles].sort((a, b) => b.previousDistance - a.previousDistance)
            if (prior[0].id === impact.id && prior[0].previousDistance > prior[1].previousDistance) {
              beaterLeaders.set(key, race.elapsed)
            }
          }
        }
      }
      assert(!race.failure, race.failure ?? '')
      if (++tick % 5 && !race.finished) continue
      if (race.elapsed >= toggleAt) {
        commentator = new RaceCommentary(track, colors.slice(0, count), booth)
        busyUntil = race.elapsed
        toggleAt = Infinity
      }
      const photo = finishContenders(race.marbles, track, 1 / 60).length > 0
      const order = [...race.marbles].sort(compareRacePosition)
      if (race.elapsed > 7) trailed.add(colors[order.at(-1)!.id])
      const line = commentator.update(race, photo, race.elapsed < busyUntil)
      if (!line) continue
      const [topic, a, b] = line.split('/')
      if (topic === 'win' || topic === 'narrow') {
        assert.notEqual(order[0].finishTime, null)
        assert.equal(Number(a), colors[order[0].id])
        if (topic === 'narrow') assert(order[1].finishTime! - order[0].finishTime! <= .18)
      } else {
        assert(race.elapsed >= busyUntil)
        assert.equal(order[0].finishTime, null)
        if (topic === 'story' || topic === 'quip') {
          assert(!photo)
          assert(order[0].distance - order[1].distance >= 1.6 * track.radius)
        }
        if (['early', 'lead', 'retake', 'pass', 'hold', 'clear', 'comeback'].includes(topic)) assert.equal(Number(a), colors[order[0].id])
        if (topic === 'comeback') assert(trailed.has(Number(a)))
        if (topic === 'advantage') {
          const hit = calls.at(-1)!
          assert.match(hit, /^hit\/eggbeater\//)
          assert(race.elapsed - beaterLeaders.get(hit)! < 5)
          assert.notEqual(hit, 'hit/eggbeater/' + a)
          assert.equal(Number(a), colors[order[0].id])
        }
        if (topic === 'pulse') assert(race.marbles[colors.indexOf(Number(a))].pulseBoost)
        if (topic === 'express' || topic === 'siding') {
          const route = race.mailRoutes![colors.indexOf(Number(a))]!
          assert.equal(route.route, topic)
          assert(route.enteredAt <= race.elapsed && route.mergedAt === undefined)
        }
        if (topic === 'merge') {
          const [first, second] = race.mailRoutes!.filter(r => r?.mergedAt !== undefined)
            .sort((a, b) => a!.mergedAt! - b!.mergedAt!)
          assert.equal(colors[first!.id], Number(a))
          assert.notEqual(first!.route, second!.route)
          const gap = second!.mergedAt! - first!.mergedAt!
          assert(gap > 0 && gap <= .18)
        }
        if (topic === 'jackpot') {
          const m = race.marbles[colors.indexOf(Number(a))]
          assert(m.distance > jackpot.start && m.distance < jackpot.end)
          assert(Math.abs(track.locate(m.position.x, m.position.z, m.distance).lateral) < jackpot.halfWidth)
        }
        if (topic === 'chase') assert.equal(Number(a), colors[order[1].id])
        if (topic === 'duel') assert.deepEqual([Number(a), Number(b)], order.slice(0, 2).map(m => colors[m.id]).sort())
        if (topic === 'hit') assert(race.elapsed - contacts.get(line)! < 1)
        if (topic === 'cut') assert(order.some(m => m.cutAt && colors[m.id] === Number(a)))
        if (topic === 'course') assert.equal(a, id)
      }
      record(line)
    }
    assert.equal(calls.filter(s => /^(win|narrow)\//.test(s)).length, 1)
    assert(calls.length >= 4)
    if (id === 'breakfast' && seed === 1 && count === 6) {
      // On this grid entrant six leads into a whisk, then entrant four passes.
      const reaction = calls.indexOf('hit/eggbeater/' + colors[5])
      assert(reaction > 0)
      assert.equal(calls[reaction + 1], 'advantage/' + colors[3])
    }
    if (['breakfast', 'mail', 'cyber', 'wireworks', 'timber'].includes(id) && seed === 1 && count === 6) {
      const silent = new RaceSimulation(track, count, seed, knockout ? 'knockout' : 'endurance')
      try {
        silent.release()
        while (!silent.finished && !silent.failure) silent.step()
        assert.equal(silent.failure, race.failure)
        assert.deepEqual(silent.marbles.map(m => m.finishTime), race.marbles.map(m => m.finishTime))
        assert.deepEqual(silent.marbles.map(m => m.cutAt), race.marbles.map(m => m.cutAt))
      } finally { silent.dispose() }
    }
    if (knockout) assert(calls.some(s => s.startsWith('cut/')))
    return calls
  } finally { race.dispose() }
}

for (const id of courseIds) {
  const calls = run(id, 1, 6)
  if (id === 'santa') {
    assert.equal(calls.at(-1), 'win/1')
    assert(calls.some(key => key.startsWith('hit/')))
  }
  if (id === 'crux') assert(calls.filter(key => key === 'story').length >= 2)
  console.log(id, calls.length, 'calls')
}
for (const id of checkpointCourseIds) run(id, 1, 6, true)
// Pin the opener and overtake variants so their different durations cannot
// move this particular coverage fixture into the next call's time slot.
const take = mock.method(Math, 'random', () => .2)
assert(run('timber', 12, 6).includes('course/timber/Seesaw Bridge'))
const lift = run('wireworks', 99, 6)
assert(lift.includes('course/wireworks/Freight Elevator'))
assert(lift.includes('hit/bobbin/' + colors[1]))
assert(run('wireworks', 9, 6).includes('hit/liftGate/' + colors[4]))
assert(run('wireworks', 5, 6).includes('course/wireworks/Bobbin Run'))
const pinball = run('tilt', 22, 6)
const rail = run('mail', 42, 6)
for (const key of ['express/1', 'siding/3', 'merge/1']) assert(rail.includes(key), 'Missing Midnight Mail call ' + key)
const city = run('cyber', 1, 6)
for (const key of ['hit/skyCab/', 'pulse/', 'course/cyber/']) {
  assert(city.some(line => line.startsWith(key)), 'Missing Cyberpunk City call ' + key)
}
take.mock.restore()
for (const key of ['hit/bumper/', 'hit/target/', 'hit/sling/', 'hit/flipper/', 'comeback/', 'jackpot/', 'course/tilt/']) {
  assert(pinball.some(line => line.startsWith(key)), 'Missing Tilt City call ' + key)
}
assert.equal(pinball.at(-1), 'win/4')
assert(run('kepler', 5, 6).includes('quip'))
// Muting and unmuting just after the first quip must preserve its cooldown.
const resumed = run('crux', 5, 6, false, 18)
assert(resumed.includes('quip') && resumed.includes('story'))
assert.match(run('prism', 34, 2).at(-1)!, /^narrow\//)
for (const count of [3, 4, 5]) run('frostline', 2, count)
