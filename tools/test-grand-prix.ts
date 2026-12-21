import assert from 'node:assert/strict'
import { checkpointCourseIds, courseIds, fieldSizes } from '../src/courses/catalog'
import {
  completeRound, parseCustomCup, parseGrandPrix, presets, rankCup, type Cup, type GrandPrix,
} from '../src/grandPrix'
import { liveries } from '../src/liveries'

const [sprint, chaos, midnight, knockout, world] = presets
assert.deepEqual(presets.map(c => c.title), [
  'Sprint Cup', 'Chaos Cup', 'Midnight Cup', 'Knockout Masters', 'World Championship',
])
assert.deepEqual(sprint.rounds.map(r => r.course), ['frostline', 'timber', 'wireworks', 'prism'])
assert.deepEqual(chaos.rounds.map(r => r.course), ['breakfast', 'tilt', 'santa', 'cyber'])
assert.deepEqual(midnight.rounds.map(r => r.course), ['orrery', 'afterglow', 'mail', 'cyber'])
assert.deepEqual(knockout.rounds.map(r => r.course), checkpointCourseIds)
assert(knockout.rounds.every(r => r.format === 'knockout'))
assert.deepEqual(world.rounds.map(r => r.course), courseIds)
assert(world.rounds.every(r => r.format === 'endurance'))
for (const cup of presets) assert.deepEqual(parseCustomCup(JSON.stringify(cup)), cup)

// A rematch on the same track can use a different format.
const custom: Cup = { title: 'Rivalry Night', rounds: [
  { course: 'mail', format: 'endurance' }, { course: 'mail', format: 'knockout' },
] }
assert.deepEqual(parseCustomCup(JSON.stringify(custom)), custom)

function start(cup: Cup, size: number): GrandPrix {
  const racers = [4, 2, 1, 0, 3, 5].slice(0, size).map((symbol, i) => ({
    id: 'marble-' + i, symbol, color: liveries[symbol].color, name: 'Player ' + i, marked: i === 1,
  }))
  return { ...cup, id: 'test-cup', racers, results: [] }
}

const gp = start(custom, 3)
const [a, b, c] = gp.racers.map(r => r.id)
assert.deepEqual(rankCup(gp).map(row => row.racer.id), [a, b, c])
for (const invalid of [[a, b], [a, b, b], [a, b, 'outsider'], [a, b, c, a]]) {
  assert.equal(completeRound(gp, 0, invalid), gp)
  assert.deepEqual(rankCup(gp, invalid), rankCup(gp))
}
assert.equal(completeRound(gp, 1, [a, b, c]), gp)
const order = [a, b, c]
const first = completeRound(gp, 0, order)
order.reverse()
assert.deepEqual(gp.results, [])
assert.deepEqual(first.results, [[a, b, c]])
assert.equal(completeRound(first, 0, order), first)

// Three-way points tie. Wins put A above B, then the last race puts C above A.
const projection = rankCup(first, order)
assert.deepEqual(projection.map(({ racer, points, wins }) => [racer.id, points, wins]), [
  [c, 4, 1], [a, 4, 1], [b, 4, 0],
])
assert.deepEqual(first.results, [[a, b, c]])
const final = completeRound(first, 1, order)
assert.deepEqual(rankCup(final), projection)
assert.equal(completeRound(final, 2, order), final)
assert.deepEqual(rankCup(final, [b, a, c]), projection)

// Fresh, in-progress and completed races all round-trip, even with shuffled colors.
for (const size of fieldSizes) {
  let series = start(world, size)
  const ids = series.racers.map(r => r.id)
  for (let i = 0; i < world.rounds.length; i++) {
    const restored = parseGrandPrix(JSON.stringify(series))
    assert.deepEqual(restored, series)
    const next = completeRound(restored, i, ids)
    assert.deepEqual(rankCup(restored, ids), rankCup(next))
    assert.equal(rankCup(next).reduce((sum, row) => sum + row.points, 0), (i + 1) * (size === 2 ? 5 : 6))
    series = next
    ids.push(ids.shift()!)
  }
  assert.deepEqual(parseGrandPrix(JSON.stringify(series)), series)
}

for (const value of [null, '', '{', 'null', '[]', 'true', '{}']) {
  assert.equal(parseCustomCup(value), undefined)
  assert.equal(parseGrandPrix(value), undefined)
}
const [round] = custom.rounds
for (const bad of [
  { title: '  ' }, { title: 'x'.repeat(33) }, { title: 42 }, { rounds: [] }, { rounds: [round] },
  { rounds: Array(17).fill(round) }, { rounds: [round, null] }, { rounds: [round, { ...round, course: 'missing' }] },
  { rounds: [round, { ...round, format: 'unknown' }] }, { rounds: [round, { course: 'prism', format: 'knockout' }] },
]) {
  const value = JSON.stringify({ ...first, ...bad })
  assert.equal(parseCustomCup(value), undefined)
  assert.equal(parseGrandPrix(value), undefined)
}
for (const bad of [
  { id: '' }, { racers: [] }, { racers: [gp.racers[0]] }, { results: null }, { results: [null] },
  { results: [[a, b]] }, { results: [[a, b, a]] }, { results: [order, order, order] },
]) assert.equal(parseGrandPrix(JSON.stringify({ ...first, ...bad })), undefined)
for (const bad of [
  { id: b }, { symbol: 99 }, { symbol: '4' }, { name: ' ' }, { name: null }, { marked: true },
  { color: 'untrusted' }, { symbol: gp.racers[1].symbol, color: gp.racers[1].color },
]) {
  const racers = [{ ...gp.racers[0], ...bad }, ...gp.racers.slice(1)]
  assert.equal(parseGrandPrix(JSON.stringify({ ...first, racers })), undefined)
}
console.log('Grand Prix presets, custom rounds, rankings, projections and saved progress passed.')
