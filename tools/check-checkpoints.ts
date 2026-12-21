import assert from 'node:assert/strict'
import { compareRacePosition } from '../src/raceTiming'
import { checkpointRack, checkpointRackSlot } from '../src/courses/checkpointRack'
import { FIXED_DT, RaceSimulation } from '../src/simulation'
import type { CourseTrack } from '../src/track'
import { watchSpectralFan } from './check-spectral'
import { watchMail } from './check-mail'

function checkPhotoCut(track: CourseTrack) {
  const race = new RaceSimulation(track, 6, 1, 'knockout')
  try {
    const competition = race.competition!
    const gate = competition.gates.find(gate => gate.cut)!
    function cross(id: number, s: number, fraction: number) {
      const marble = race.marbles[id]
      const { x, y, z, tx, tz } = track.sample(s)
      const before = track.radius + .08 * fraction
      marble.distance = s
      marble.previousPosition = { x: x - tx * before, y, z: z - tz * before }
      marble.position = { x: x - tx * (before - .08), y, z: z - tz * (before - .08) }
    }
    for (const open of competition.gates) {
      if (open === gate) break
      for (const marble of race.marbles) cross(marble.id, open.entryS, .5)
      competition.step(race.marbles, .5, FIXED_DT)
      assert.equal(open.arrivals.length, race.marbles.length)
      assert.ok(race.marbles.every(m => m.cutAt === undefined))
    }
    // 0 enters before 1. Neither has earned a place until they leave the funnel.
    for (const marble of race.marbles) cross(marble.id, gate.entryS, marble.id === 1 ? .9 : .8 - .1 * marble.id)
    competition.step(race.marbles, 1, FIXED_DT)
    assert.deepEqual(gate.arrivals, [])
    assert.ok(race.marbles.every(m => m.stagingAt === undefined && m.cutAt === undefined))

    for (let id = 2; id < 6; id++) cross(id, gate.s, .8 - .1 * id)
    competition.step(race.marbles, 3, FIXED_DT)
    assert.deepEqual(gate.arrivals.map(a => a.id), [5, 4, 3, 2])
    // 1 passes 0 at the throat within one tick, despite being iterated second.
    cross(0, gate.s, .8)
    cross(1, gate.s, .2)
    competition.step(race.marbles, 4, FIXED_DT)
    assert.deepEqual(gate.arrivals.map(a => a.id), [5, 4, 3, 2, 1, 0])
    assert.deepEqual(race.marbles.filter(m => m.cutAt !== undefined).map(m => m.id), [0])
    assert.equal(race.marbles[1].rackSlot, 4)
  } finally {
    race.dispose()
  }
}

function checkLoadingRacks(track: CourseTrack, race: RaceSimulation) {
  for (const gate of race.competition!.gates) {
    if (gate.releasedAt === race.elapsed) {
      for (const id of gate.seated) {
        const marble = race.marbles[id]
        assert.equal(marble.stagingAt, undefined)
        assert.equal(marble.rackSlot, undefined)
        assert.ok(Math.abs(marble.distance - gate.s - checkpointRack.seatOffset) < .16,
          'Every qualifier must restart from its pad on the release tick.')
      }
    }
    if (gate.phase !== 'loading') continue
    const capacity = gate.field - 1
    const qualifiers = gate.arrivals.slice(0, capacity).map(crossing => race.marbles[crossing.id])
    for (const [slot, marble] of qualifiers.entries()) {
      assert.equal(marble.stagingAt, gate.number)
      assert.equal(marble.rackSlot, slot)
      assert.ok(marble.distance < gate.s + checkpointRack.barOffset, 'A qualifier passed a closed release bar.')
      if (gate.seated.includes(marble.id)) {
        const seat = track.sample(gate.s + checkpointRack.seatOffset, checkpointRackSlot(capacity, slot))
        assert.ok(Math.hypot(marble.position.x - seat.x, marble.position.z - seat.z) < .16,
          'A seated marble must occupy its assigned physical pad.')
      }
    }
    assert.deepEqual([...qualifiers].sort(compareRacePosition), qualifiers)
  }
}

/** Measure each marble's first nose crossing at the funnel exit (cut) or entrance (open split). */
function watchCheckpointOrder(track: CourseTrack, race: RaceSimulation) {
  const records = race.competition!.gates.map(gate => {
    const s = gate.cut ? gate.entryS + checkpointRack.funnelLength : gate.entryS
    return { gate, s, stripe: track.sample(s), times: new Map<number, number>() }
  })
  const next = race.marbles.map(() => 0)
  return {
    observe() {
      for (const marble of race.marbles) {
        const record = records[next[marble.id]]
        if (!record || Math.abs(marble.distance - record.s) > 2 * track.radius) continue
        const { gate, stripe, times } = record
        const depth = (p: typeof marble.position) => (p.x - stripe.x) * stripe.tx + (p.z - stripe.z) * stripe.tz + track.radius
        const before = depth(marble.previousPosition), after = depth(marble.position)
        if (before > 0 || after < 0 || after <= before) continue
        const fraction = -before / (after - before)
        if (gate.cut) {
          const lateral = (p: typeof marble.position) => (p.x - stripe.x) * stripe.rx + (p.z - stripe.z) * stripe.rz
          const from = lateral(marble.previousPosition)
          const atThroat = from + fraction * (lateral(marble.position) - from)
          assert.ok(Math.abs(atThroat) <= checkpointRack.throatHalfWidth,
            `${track.id} seed ${race.seed}, CP ${gate.number}: marble ${marble.id} crossed outside the throat at ${atThroat}.`)
        }
        times.set(marble.id, race.elapsed - FIXED_DT * (1 - fraction))
        next[marble.id]++
      }
    },
    verify() {
      for (const { gate, times } of records) {
        assert.equal(times.size, gate.field)
        const observed = [...times].sort((a, b) => a[1] - b[1] || a[0] - b[0])
        assert.deepEqual(gate.arrivals.map(a => a.id), observed.map(([id]) => id))
        for (const { id, time } of gate.arrivals) assert.ok(Math.abs(time - times.get(id)!) < 1e-10)
        if (gate.cut) assert.equal(race.marbles[observed.at(-1)![0]].cutAt, gate.number)
      }
    },
  }
}

/** Follow the actual rolling body around the switch and into its pocket. */
function watchSidePockets(track: CourseTrack, race: RaceSimulation) {
  const cuts = race.competition!.gates.filter(g => g.cut).map(gate => ({
    gate, furthest: -Infinity, onBelt: false,
  }))
  let current = 0
  return () => {
    const cut = cuts[current]
    if (!cut || cut.gate.divertedAt === null) return
    const { gate } = cut
    const marble = race.marbles[gate.arrivals[gate.field - 1].id]
    const dx = marble.position.x - gate.line.x, dz = marble.position.z - gate.line.z
    const along = dx * gate.line.tx + dz * gate.line.tz, side = dx * gate.line.rx + dz * gate.line.rz
    const label = track.id + ' seed ' + race.seed + ' field ' + gate.field + ' CP ' + gate.number
    cut.furthest = Math.max(cut.furthest, along)
    // Allow ordinary sphere contact at the fork, but reject an upstream return.
    assert.ok(cut.furthest - along < track.radius, label + ' pulled the last marble back toward the throat.')
    for (const other of race.marbles) {
      if (other.cutAt !== undefined) continue
      const a = marble.position, b = other.position
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) >= 1.8 * track.radius,
        label + ' passed through another racer on the switch belt.')
    }
    if (!cut.onBelt && side < -checkpointRack.throatHalfWidth && race.rollingSurface(marble, 'support')) cut.onBelt = true
    if (gate.pocketAt === null) {
      assert.ok(race.elapsed - gate.divertedAt! < 8, label + ' did not collect the last marble.')
      return
    }
    const cup = track.sample(gate.s + checkpointRack.pocketOffset, -track.halfWidth + checkpointRack.pocketSideInset)
    assert.ok(cut.onBelt, label + ' must roll sideways on the deck into the trap.')
    assert.ok(Math.hypot(marble.position.x - cup.x, marble.position.z - cup.z) < .27
      && Math.abs(marble.position.y - cup.y - track.radius) < .12, label + ' missed the ground-level pocket.')
    current++
  }
}

export function checkCheckpointKnockouts(track: CourseTrack, firstSeed: number, repetitions: number) {
  checkPhotoCut(track)
  // These two six-wide approaches previously carried a racer over CP1's outer rail.
  for (const seed of track.id === 'crux' ? [295, 375] : []) {
    const race = new RaceSimulation(track, 6, seed, 'knockout')
    try {
      const crossings = watchCheckpointOrder(track, race)
      race.release()
      while (!race.failure && !race.finished && race.competition!.gates[0].pocketAt === null) {
        race.step()
        crossings.observe()
      }
      assert.ok(race.competition!.gates[0].pocketAt !== null, `CP1 must load the six-marble grid at seed ${seed}.`)
    } finally {
      race.dispose()
    }
  }
  for (let count = 2; count <= track.laneCount; count++) {
    const winners: number[] = []
    const wins = Array<number>(track.laneCount).fill(0)
    const finalGaps: number[] = []
    const winsFromPad = [0, 0]
    let matchingClocks = 0
    let fanCrossings = 0
    let bothHitFaders = 0
    const mail = track.id === 'mail' && count === track.laneCount ? watchMail(track) : undefined
    for (let seed = firstSeed; seed < firstSeed + repetitions; seed++) {
      const race = new RaceSimulation(track, count, seed, 'knockout')
      try {
        const lastGate = race.competition!.gates.at(-1)!
        const crossings = watchCheckpointOrder(track, race)
        const checkPocket = watchSidePockets(track, race)
        const yard = mail?.watch()
        const fan = track.id === 'spectral' ? watchSpectralFan(track, race) : undefined
        const faderHits = track.id === 'afterglow' && lastGate.cut ? new Set<number>() : undefined
        race.release()
        while (!race.finished && !race.failure) {
          const impacts = race.step()
          yard?.observe(race, impacts)
          crossings.observe()
          fan?.observe()
          checkPocket()
          // The crossfaders are the only moving obstacles downstream of the final rack.
          if (faderHits && lastGate.releasedAt !== null && faderHits.size < 2) {
            for (const id of lastGate.seated) {
              const marble = race.marbles[id]
              if (!faderHits.has(id) && marble.finishTime === null && race.hitMovingObstacle(marble)) faderHits.add(id)
            }
          }
          if (seed === firstSeed || lastGate.releasedAt === race.elapsed) checkLoadingRacks(track, race)
        }
        assert.ok(race.finished, `${track.id} knockout with ${count} racers, seed ${seed}: ${race.failure}`)
        crossings.verify()
        yard?.finish(race)
        if (fan) fanCrossings += fan.verify()
        const order = [...race.marbles].sort(compareRacePosition)
        const cuts = Math.min(count - 2, race.competition!.gates.length)
        assert.equal(order.filter(m => m.finishTime !== null).length, count - cuts)
        assert.ok(order[0].finishTime! > 0 && order[0].finishTime! <= order[1].finishTime!)
        if (track.id === 'crux' || track.id === 'spectral') assert.ok(order[0].finishTime! >= 120)
        winners.push(order[0].finishTime!)
        wins[order[0].slot]++
        if (lastGate.cut && lastGate.field === 3) {
          const first = order[0].finishTime!, second = order[1].finishTime!
          finalGaps.push(second - first)
          if (faderHits?.size === 2) bothHitFaders++
          // The results clock truncates each crossing to hundredths.
          if (Math.floor(first * 100) === Math.floor(second * 100)) matchingClocks++
          const pad = lastGate.arrivals.findIndex(entrant => entrant.id === order[0].id)
          assert.ok(pad === 0 || pad === 1)
          winsFromPad[pad]++
        }
        const stillRacing = new Set(race.marbles.map(m => m.id))
        assert.equal(race.competition!.gates.filter(gate => gate.cut).length, cuts)
        for (const [i, gate] of race.competition!.gates.entries()) {
          assert.equal(gate.field, stillRacing.size)
          assert.equal(gate.arrivals.length, gate.field)
          assert.deepEqual(new Set(gate.arrivals.map(a => a.id)), stillRacing)
          assert.deepEqual(gate.arrivals, [...gate.arrivals].sort((a,b) => a.time - b.time || a.id - b.id))
          if (gate.cut) {
            const last = gate.arrivals.at(-1)!
            assert.equal(gate.phase, 'released')
            assert.ok(gate.releasedAt !== null && gate.releasedAt > last.time)
            assert.equal(gate.divertedAt, last.time)
            assert.ok(gate.pocketAt !== null && gate.pocketAt >= gate.divertedAt)
            assert.ok(gate.pocketAt !== null && gate.releasedAt >= gate.pocketAt + checkpointRack.releaseDelay)
            assert.deepEqual(new Set(gate.seated), new Set(gate.arrivals.slice(0, -1).map(a => a.id)))
            assert.equal(order[gate.field - 1].id, last.id)
            assert.equal(order[gate.field - 1].cutAt, i + 1)
            assert.equal(order[gate.field - 1].finishTime, null)
            stillRacing.delete(last.id)
          } else {
            assert.equal(gate.phase, 'bypass')
            assert.equal(gate.releasedAt, null)
            assert.deepEqual(gate.seated, [])
          }
        }
        assert.deepEqual(stillRacing, new Set(order.slice(0, count - cuts).map(m => m.id)))
      } finally {
        race.dispose()
      }
    }
    finalGaps.sort((a, b) => a - b)
    const middle = Math.floor(finalGaps.length / 2)
    const median = finalGaps.length ? (finalGaps[middle] + finalGaps[Math.floor((finalGaps.length - 1) / 2)]) / 2 : 0
    const underHundredth = finalGaps.filter(gap => gap < .01).length
    const withinHalfSecond = finalGaps.filter(gap => gap <= .5).length
    console.log(JSON.stringify({ course: track.id, format: 'knockout', count, heats: repetitions, winningSlots: wins,
      ...(finalGaps.length && { finalRack: {
        matchingClocks, underHundredth, winsFromPad,
        ...(track.id === 'afterglow' && { bothHitFaders, withinHalfSecond }),
        minGapSeconds: +finalGaps[0].toFixed(3), medianGapSeconds: +median.toFixed(3),
        maxGapSeconds: +finalGaps[finalGaps.length - 1].toFixed(3),
      } }),
      ...(track.id === 'spectral' && { fanCrossings }),
      ...(mail && { mail: mail.report(repetitions) }),
      winningSeconds: [Math.min(...winners), Math.max(...winners)].map(t => +t.toFixed(2)) }))
    const label = `${track.id}, ${count} entrants, seeds ${firstSeed}–${firstSeed + repetitions - 1}`
    if (finalGaps.length >= 4) {
      assert.ok(underHundredth < finalGaps.length, label + ': every final-rack finish was within one hundredth.')
    }
    if (finalGaps.length >= 100) {
      assert.ok(underHundredth <= finalGaps.length * .05, label + ': more than 5% of finals were within one hundredth.')
      assert.ok(median > .15, label + ': the median final-rack gap must exceed 0.15 seconds.')
      assert.ok(winsFromPad.every(padWins => padWins >= .35 * finalGaps.length),
        `${label}: each final pad must win at least 35% of heats (pad wins: ${winsFromPad.join(', ')}).`)
      if (track.id === 'afterglow') {
        assert.ok(bothHitFaders >= .5 * finalGaps.length, label + ': both finalists must hit a crossfader in at least half the heats.')
        assert.ok(withinHalfSecond >= .15 * finalGaps.length, label + ': at least 15% of finals must finish within half a second.')
      }
    }
  }
}
