import assert from 'node:assert/strict';
import { buildTrack } from '../src/track';
import type { CourseTrack, TrackSample } from '../src/track';
import { courseIds } from '../src/courses/catalog';
import timberLayout from '../src/courses/timber-layout.json';
import wireworksLayout from '../src/courses/wireworks-layout.json';
import { checkKeplerReceiver, measureKeplerTransfer } from './check-kepler';
import { checkWireworksContacts, watchWireworks } from './check-wireworks';
import { watchTimber } from './check-timber';
import { watchPace } from './check-pace';
import { checkPrismBanks } from './check-prism';
import { checkFrostline, watchCurlingStones } from './check-frostline';
import { checkMotorway } from './check-motorway';
import { checkCyber, watchCyber } from './check-cyber';
import { motorwayCars, motorwayJumps } from '../src/courses/motorway';
import { checkAfterglow } from './check-afterglow';
import { checkSantaObstacles } from './check-santa';
import { watchBreakfast } from './check-breakfast';
import { watchTilt } from './check-tilt';
import { watchMail } from './check-mail';
import { checkCheckpointKnockouts } from './check-checkpoints';
import { checkpointCount } from '../src/courses/checkpoints';
import { cruxJumps } from '../src/courses/crux';
import { checkSpectralMechanics, watchSpectralFan } from './check-spectral';
import { orreryJumps } from '../src/courses/orreryJumps';
import { checkOrreryCrossing } from './check-orrery';
import { checkCourseJumps, watchCourseJumps } from './check-jumps';
import { FIXED_DT, initPhysics, RaceSimulation } from '../src/simulation';
import type { MarbleState } from '../src/simulation';

const repetitions = Number(process.argv[2] ?? 100);
const firstSeed = Number(process.argv[3] ?? 1);
const courseFilter = process.argv[4];
const finishGapFailures: string[] = [];
assert.ok(Number.isSafeInteger(repetitions) && repetitions > 0, 'Pass a positive number of heats per field size.');
assert.ok(Number.isSafeInteger(firstSeed), 'Pass an integer starting seed.');
assert.ok(!courseFilter || courseIds.some(id => id === courseFilter), 'Specify one of ' + courseIds.join(', ') + '.');

function firstBranchAcrossExit(exit: TrackSample, marbles: MarbleState[], branches: Map<number, number>) {
  let firstFraction = Infinity;
  let leader: number | undefined;
  for (const marble of marbles) {
    const branch = branches.get(marble.id);
    if (branch === undefined) continue;
    const from = (marble.previousPosition.x - exit.x) * exit.tx + (marble.previousPosition.z - exit.z) * exit.tz;
    const to = (marble.position.x - exit.x) * exit.tx + (marble.position.z - exit.z) * exit.tz;
    if (from > 0 || to < 0 || to <= from) continue;
    // Compare marble centers at the physical merge when multiple racers cross in one tick.
    const fraction = -from / (to - from);
    if (fraction < firstFraction) {
      firstFraction = fraction;
      leader = branch;
    }
  }
  return leader;
}

/** A marble must cover the distance its velocity implies in each tick. A body held
 * at a predicted impact keeps its speed and stands almost still. A real impact does
 * that for one tick. A marble rolling under swept CCD repeats it many times a second. */
function heldMarbles(marbles: MarbleState[], speedBefore: number[]) {
  let held = 0;
  for (const marble of marbles) {
    const from = marble.previousPosition, to = marble.position;
    const travel = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    const expected = Math.min(speedBefore[marble.id], marble.speed) * FIXED_DT;
    // A pile-up in the catch tray can reverse a finished marble within one tick.
    if (marble.finishTime === null && expected > .02 && travel < .5 * expected) held++;
    speedBefore[marble.id] = marble.speed;
  }
  return held;
}

function summarizeFinishGaps(gaps: { seed: number; seconds: number }[]) {
  if (!gaps.length) return;
  gaps.sort((a, b) => a.seconds - b.seconds);
  const middle = (gaps.length - 1) / 2;
  const median = (gaps[Math.floor(middle)].seconds + gaps[Math.ceil(middle)].seconds) / 2;
  // Percentiles use nearest rank. Apply the cutoff to the original crossing times.
  const percentile = (p: number) => +gaps[Math.ceil(p * gaps.length) - 1].seconds.toFixed(2);
  const fractionWithin = (seconds: number) => gaps.filter(gap => gap.seconds <= seconds).length / gaps.length;
  const worst = gaps[gaps.length - 1];
  return {
    median: +median.toFixed(2), p90: percentile(.90), p95: percentile(.95),
    max: +worst.seconds.toFixed(2), worstSeed: worst.seed,
    fractionWithin10s: fractionWithin(10), fractionWithin15s: fractionWithin(15),
  };
}

function exerciseField(track: CourseTrack, count: number) {
  const wins = Array<number>(track.laneCount).fill(0);
  const starts = Array<number>(track.laneCount).fill(0);
  const durations: number[] = [];
  const transferSeconds: number[] = [], winnerSeconds: number[] = [];
  const finishGaps: { seed: number; seconds: number }[] = [];
  const shedExit = track.id === 'santa' ? track.sections[0].end : undefined;
  const shedExitSeconds: number[] = [];
  const sluice = track.sections.find(section => section.name === 'Twin Frond Sluice');
  const branchMidpoint = track.id === 'wireworks' ? (wireworksLayout.forkStart + wireworksLayout.forkEnd) / 2
    : sluice ? (sluice.start + sluice.end) / 2 : undefined;
  const branchCenter = branchMidpoint === undefined ? undefined : track.sample(branchMidpoint);
  const branchStarts = [0, 0], branchWins = [0, 0];
  const forkExit = track.id === 'wireworks' ? track.sample(wireworksLayout.forkEnd) : undefined;
  const mixed = { branches: ['slateLower', 'aquaUpper'], heats: 0, mergeLeads: [0, 0], wins: [0, 0] };
  const fullField = count === track.laneCount;
  const breakfast = fullField && track.id === 'breakfast' ? watchBreakfast(track) : undefined;
  const tilt = fullField && track.id === 'tilt' ? watchTilt(track) : undefined;
  const mail = fullField && track.id === 'mail' ? watchMail(track) : undefined;
  const cyber = fullField && track.id === 'cyber' ? watchCyber(track) : undefined;
  const wireworks = fullField && track.id === 'wireworks' ? watchWireworks(track) : undefined;
  const timber = fullField && track.id === 'timber' ? watchTimber(track) : undefined;
  const pace = fullField ? watchPace(track) : undefined;
  const curling = fullField && track.id === 'frostline' ? watchCurlingStones(track) : undefined;
  const ramps = !fullField ? undefined : track.id === 'motorway' ? motorwayJumps : track.id === 'orrery' ? orreryJumps : undefined;
  const flights = ramps?.map(() => [] as number[]);
  const carHits = fullField && track.id === 'motorway' ? motorwayCars.map(() => 0) : undefined;
  let fanCrossings = 0;
  let replayFinishTimes: (number | null)[] | undefined;

  for (let i = 0; i < repetitions; i++) {
    const seed = firstSeed + i;
    const race = new RaceSimulation(track, count, seed);
    try {
      for (const marble of race.marbles) {
        assert.ok(marble.slot >= 0 && marble.slot < track.laneCount);
        starts[marble.slot]++;
      }
      assert.equal(new Set(race.marbles.map(m => m.slot)).size, count);
      race.step();
      assert.equal(race.elapsed, 0, 'staging must not advance the clock');
      race.release();
      const branches = new Map<number, number>();
      let mergeLeader: number | undefined;
      const transfer = track.id === 'kepler' ? measureKeplerTransfer(race) : undefined;
      const fan = track.id === 'spectral' ? watchSpectralFan(track, race) : undefined;
      const jumps = ramps ? watchCourseJumps(track, race, ramps) : undefined;
      const speedBefore = Array<number>(count).fill(0);
      const showcase = (tilt ?? breakfast ?? cyber ?? mail ?? timber ?? wireworks)?.watch();
      let firstShedExit: number | undefined;
      let held = 0;
      while (!race.finished && !race.failure) {
        const impacts = race.step();
        showcase?.observe(race, impacts);
        jumps?.observe();
        pace?.observe(race.marbles);
        curling?.observe(race);
        if (carHits) for (const impact of impacts) {
          if (!impact.motorwayCar) continue;
          const s = race.marbles[impact.id].distance;
          const car = motorwayCars.findIndex(car => Math.abs(car.s - s) <= car.width / 2 + track.radius + .1);
          assert.ok(car >= 0, 'Die-cast impact occurred away from a car at ' + s);
          carHits[car]++;
        }
        if (shedExit !== undefined && firstShedExit === undefined && race.marbles.some(m => m.distance >= shedExit)) {
          firstShedExit = race.elapsed;
        }
        held += heldMarbles(race.marbles, speedBefore);
        transfer?.observe();
        fan?.observe();
        if (branchCenter && branchMidpoint !== undefined && branches.size < count) {
          for (const marble of race.marbles) {
            if (marble.distance < branchMidpoint || branches.has(marble.id)) continue;
            const { x, z } = marble.position;
            const lateral = (x - branchCenter.x) * branchCenter.rx + (z - branchCenter.z) * branchCenter.rz;
            const branch = lateral < 0 ? 0 : 1;
            branches.set(marble.id, branch);
            branchStarts[branch]++;
          }
        }
        if (forkExit && mergeLeader === undefined) {
          mergeLeader = firstBranchAcrossExit(forkExit, race.marbles, branches);
        }
      }
      assert.ok(held <= 5, `${track.id}, seed ${seed}, field ${count}: moving marbles stood still for ${held} ticks.`);
      if (race.failure) {
        console.error(JSON.stringify({
          course: track.id, count, seed, problem: race.failure, time: race.elapsed,
          marbles: race.marbles.map(m => ({ slot: m.slot, s: +m.distance.toFixed(2), speed: +m.speed.toFixed(2) })),
        }));
      } else {
        if (fan) fanCrossings += fan.verify();
        showcase?.finish(race);
        if (jumps && flights) jumps.seconds().forEach((times, i) => flights[i].push(...times));
        const finishers = [...race.marbles].sort((a, b) => a.finishTime! - b.finishTime!);
        for (const marble of finishers) {
          assert.ok(Number.isFinite(marble.finishTime) && marble.finishTime! > 0 && marble.finishTime! <= race.elapsed);
        }
        if (count === track.laneCount && i === 0) {
          replayFinishTimes = race.marbles.map(m => m.finishTime);
          const finishClock = race.elapsed;
          for (let frame = 0; frame < 120; frame++) race.coast();
          assert.equal(race.elapsed, finishClock, 'coasting must preserve the race clock');
          assert.deepEqual(race.marbles.map(m => m.finishTime), replayFinishTimes);
        }
        if (transfer) {
          const winnerTime = finishers[0].finishTime!;
          assert.ok(winnerTime >= 60, 'Kepler Relay must take at least 60 seconds from release to the first finisher.');
          winnerSeconds.push(winnerTime);
          transferSeconds.push(...transfer.seconds(seed));
        }
        if (track.id === 'tilt' || track.id === 'breakfast') {
          assert.equal(race.competition, undefined);
          winnerSeconds.push(finishers[0].finishTime!);
        }
        if (track.id === 'santa') {
          assert.equal(checkpointCount(track.id), 0);
          assert.ok(firstShedExit !== undefined && firstShedExit <= 9,
            `Santa's Balls, seed ${seed}, field ${count}: the leader must exit the Sleigh Shed within 9 seconds of release (got ${firstShedExit}s).`);
          shedExitSeconds.push(firstShedExit);
          const first = finishers[0].finishTime!, last = finishers[count - 1].finishTime!;
          assert.ok(first >= 60 && last <= 120,
            `Santa's Balls, seed ${seed}, field ${count}: finish times ${first}–${last} fell outside 60–120 seconds.`);
          winnerSeconds.push(first);
          finishGaps.push({ seed, seconds: last - first });
        }
        if (checkpointCount(track.id)) {
          const gates = race.competition!.gates;
          assert.equal(gates.length, checkpointCount(track.id));
          const previousSplit = Array<number>(count).fill(0);
          for (const gate of gates) {
            assert.equal(gate.arrivals.length, count);
            assert.equal(new Set(gate.arrivals.map(a => a.id)).size, count);
            let previousArrival = 0;
            for (const { id, time } of gate.arrivals) {
              assert.ok(time >= previousArrival && time > previousSplit[id] && time < race.marbles[id].finishTime!);
              previousArrival = previousSplit[id] = time;
            }
            assert.ok(!gate.cut);
            assert.equal(gate.phase, 'bypass');
            assert.equal(gate.releasedAt, null);
          }
          const winningTime = finishers[0].finishTime!;
          if (track.id === 'afterglow') {
            const last = finishers[count - 1].finishTime!;
            assert.ok(winningTime >= 60 && last <= 90, `Afterglow, seed ${seed}, field ${count}: finish times ${winningTime}–${last} fell outside 60–90 seconds.`);
          } else if (track.id === 'crux' || track.id === 'spectral') {
            assert.ok(winningTime >= 120, track.id + ' winner crossed before two minutes at seed ' + seed + ', field ' + count + ': ' + winningTime);
          }
          winnerSeconds.push(winningTime);
        }
        wins[finishers[0].slot]++;
        if (branchCenter) {
          assert.equal(branches.size, count);
          const winnerBranch = branches.get(finishers[0].id)!;
          branchWins[winnerBranch]++;
          if (forkExit) {
            assert.ok(mergeLeader !== undefined, 'A Wireworks finisher must first cross the fork exit.');
            if (new Set(branches.values()).size === 2) {
              mixed.heats++;
              mixed.mergeLeads[mergeLeader]++;
              mixed.wins[winnerBranch]++;
            }
          }
        }
        durations.push(finishers[count - 1].finishTime!);
      }
    } finally {
      race.dispose();
    }
  }
  const meanSeconds = durations.length ? durations.reduce((sum, seconds) => sum + seconds, 0) / durations.length : null;
  if (track.id === 'frostline' && repetitions >= 100) {
    assert.ok(meanSeconds !== null && meanSeconds < 38,
      `Frostline with ${count} marbles averaged ${meanSeconds}s. Check the downhill pace and recovery after impacts.`);
  }
  if (track.id === 'breakfast' && repetitions >= 100) {
    assert.ok(meanSeconds !== null && meanSeconds >= 90 && meanSeconds <= 110,
      `Breakfast with ${count} marbles averaged ${meanSeconds}s. Target 90–110 seconds.`);
  }
  if (track.id === 'motorway' && repetitions >= 100) {
    assert.ok(meanSeconds !== null && meanSeconds >= 105 && meanSeconds <= 135,
      `Motorway with ${count} marbles averaged ${meanSeconds}s. A heat should take about two minutes.`);
  }
  if (track.id === 'cyber' && repetitions >= 100) {
    assert.ok(meanSeconds !== null && meanSeconds >= 95 && meanSeconds <= 130,
      `Cyberpunk City with ${count} marbles averaged ${meanSeconds}s. Target 95–130 seconds.`);
  }
  if (track.id === 'mail' && repetitions >= 100) {
    assert.ok(meanSeconds !== null && meanSeconds >= 100 && meanSeconds <= 130, 'Midnight Mail should average 100–130 seconds.');
  }
  const finishGapSeconds = summarizeFinishGaps(finishGaps);
  if (finishGapSeconds && repetitions >= 100 && finishGapSeconds.fractionWithin15s < .90) {
    const percent = (100 * finishGapSeconds.fractionWithin15s).toFixed(1);
    finishGapFailures.push(`Santa's Balls, field ${count}: ${percent}% of heats finished within 15 seconds of their winner (minimum 90%). `
      + `Largest gap was ${finishGapSeconds.max}s at seed ${finishGapSeconds.worstSeed}.`);
  }
  console.log(JSON.stringify({
    course: track.id, count, heats: repetitions, finishes: durations.length, startingSlots: starts, winningSlots: wins,
    seconds: durations.length ? [Math.min(...durations), Math.max(...durations)].map(s => +s.toFixed(2)) : [],
    meanSeconds: meanSeconds === null ? null : +meanSeconds.toFixed(2),
    ...(finishGapSeconds && { finishGapSeconds }),
    ...(wireworks && { wireworks: wireworks.report(repetitions) }),
    ...(timber && { timber: timber.report(repetitions) }),
    ...(pace && { pace: pace.report(repetitions) }),
    ...(breakfast && { breakfast: breakfast.report(repetitions) }),
    ...(tilt && { tilt: tilt.report(repetitions) }),
    ...(mail && { mail: mail.report(repetitions) }),
    ...(cyber && { cyber: cyber.report(repetitions) }),
    ...curling?.report(repetitions),
    ...(flights && { carHits, jumps: flights.map(times => ({
      landings: times.length, airSeconds: [Math.min(...times), Math.max(...times)].map(s => +s.toFixed(2)),
    })) }),
    ...(shedExitSeconds.length && { firstShedExitSeconds: {
      mean: +(shedExitSeconds.reduce((sum, seconds) => sum + seconds, 0) / shedExitSeconds.length).toFixed(2),
      max: +Math.max(...shedExitSeconds).toFixed(2),
    } }),
    ...(winnerSeconds.length && {
      [track.id === 'crux' ? 'winningSeconds' : 'winnerSeconds']: [Math.min(...winnerSeconds), Math.max(...winnerSeconds)].map(s => +s.toFixed(2)),
    }),
    ...(branchCenter && { branchStarts, branchWins }),
    ...(track.id === 'spectral' && { fanCrossings }),
    ...(forkExit && { mixedBranchHeats: mixed }),
    ...(transferSeconds.length && {
      transfers: transferSeconds.length,
      jumpAirSeconds: [Math.min(...transferSeconds), Math.max(...transferSeconds)].map(s => +s.toFixed(2)),
    }),
  }));
  if (carHits && repetitions >= 100) assert.ok(carHits.every(hits => hits > 0), 'Every car must hit a marble during the soak.');
  if (forkExit && count === track.laneCount && repetitions >= 100) {
    assert.ok(mixed.heats >= .80 * repetitions, 'Both Wireworks branches must be used in at least 80% of full-field heats.');
    for (const [branch, name] of mixed.branches.entries()) {
      assert.ok(mixed.mergeLeads[branch] >= .30 * mixed.heats, name + ' must lead at least 30% of contested merges.');
      assert.ok(mixed.wins[branch] >= .30 * mixed.heats, name + ' must win at least 30% of contested heats.');
    }
  }
  if (replayFinishTimes) {
    const replay = new RaceSimulation(track, count, firstSeed);
    try {
      replay.release();
      while (!replay.finished && !replay.failure) replay.step();
      assert.deepEqual(replay.marbles.map(m => m.finishTime), replayFinishTimes);
    } finally {
      replay.dispose();
    }
  }
  return repetitions - durations.length;
}

function checkSectionStarts(track: CourseTrack) {
  // Every downstream section must let a pack accelerate again from rest.
  for (const section of track.sections.slice(1)) {
    // The uphill transfer lip needs the preceding gravity dive as its run-up.
    if (track.id === 'kepler' && section.name === 'Vacuum Transfer') continue;
    // Six grid slots cannot straddle the three upper wire pairs. The elevator
    // start tests the full pack reaching them in two separate loads.
    if (track.id === 'wireworks' && ['High Wire', 'Reverse Banks'].includes(section.name)) continue;
    // Stand fully on the receiving plate, clear of the lip or embedded rail ends.
    let startS = section.start;
    if (track.id === 'kepler' && section.name === 'Aurora Catch') startS += track.radius;
    if (track.id === 'wireworks' && section.name === 'Bobbin Run') startS += 1.5;
    const race = new RaceSimulation({ ...track, startS }, track.laneCount, firstSeed);
    try {
      race.release();
      while (!race.finished && !race.failure) race.step();
      assert.ok(race.finished, section.name + ' from rest, seed ' + firstSeed + ': ' + race.failure);
    } finally {
      race.dispose();
    }
  }
}

function checkTimberLevels(track: CourseTrack) {
  const upper = track.sections[1].start + timberLayout.drumRadius * Math.PI / 4;
  const lower = upper + 2 * Math.PI * timberLayout.drumRadius;
  for (const lateral of [-2, 0, 2]) {
    const top = track.sample(upper, lateral), bottom = track.sample(lower, lateral);
    assert.ok(Math.hypot(top.x - bottom.x, top.z - bottom.z) < 0.001 && top.y - bottom.y > 2 * track.radius);
    for (const [s, p] of [[upper, top], [lower, bottom]] as const) {
      for (const hint of [undefined, s - .2]) {
        const at = track.locate(p.x, p.z, hint, p.y + track.radius);
        assert.ok(Math.abs(at.s - s) < .01, 'Helix progress must pick the correct deck.');
      }
    }
  }
}

await initPhysics();
let failures = 0;
for (const id of courseIds) {
  if (courseFilter && id !== courseFilter) continue;
  const track = buildTrack(id);
  for (let count = 2; count <= track.laneCount; count++) failures += exerciseField(track, count);
  if (id === 'prism') checkPrismBanks(track);
  if (id === 'frostline') checkFrostline(track);
  if (id === 'afterglow') checkAfterglow(track);
  if (id === 'santa') checkSantaObstacles(track);
  if (id === 'motorway') checkMotorway(track);
  if (id === 'cyber') checkCyber(track);
  if (id === 'kepler') checkKeplerReceiver(track);
  if (checkpointCount(id)) checkCheckpointKnockouts(track, firstSeed, repetitions);
  if (id === 'crux') checkCourseJumps(track, firstSeed, cruxJumps);
  if (id !== 'prism') checkSectionStarts(track);
  if (id === 'spectral') checkSpectralMechanics(track, firstSeed);
  if (id === 'timber') checkTimberLevels(track);
  if (id === 'wireworks') checkWireworksContacts(track);
  if (id === 'orrery') checkOrreryCrossing(track);
}
assert.equal(failures, 0, failures + ' heats failed; see the courses and seeds above.');
assert.ok(!finishGapFailures.length, finishGapFailures.join('\n'));
