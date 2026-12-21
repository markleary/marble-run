import type { CourseTrack } from './courseGeometry';
import type { Impact, RaceSimulation } from './simulation';
import type { SessionForm } from './standings';
import { compareRacePosition } from './raceTiming';
import { courseCallsAvailable } from './viraj';
import { onJackpot } from './courses/tiltObstacles';
import { beaters } from './courses/breakfastObstacles';
import { courses } from './courses/catalog';

type RaceState = Pick<RaceSimulation, 'elapsed' | 'marbles' | 'competition' | 'seed' | 'mailRoutes'>;
type Snapshot = { at: number; order: number[]; gap: number };

// Round numbers start at one. Both leaders use the official livery indices.
export type GrandPrixCall = { round: number; total: number; leader: number; tied: boolean; projected: number };

// Leave the microphone free for impacts even when the order is steady.
const obstacleSections = new Set([
  'Seesaw Bridge', 'Freight Elevator', 'Bobbin Run',
  'Flying Switch', 'Railroad Crossing', 'Turntable', 'Express Line', 'Baggage Claim',
  'Pulse Boulevard', 'Skycab Slalom', 'Wind Tunnel', 'Rush Hour', 'Overdrive',
  'Curling Run', 'Escapement Gallery', 'Halo Carousel', 'Crossfader Alley', 'Sign-Off Sprint',
  'Peppermint Pinwheels', 'Pop-Up Parcel Works', 'Cross Traffic', 'Bumper Run',
  'The Toaster', 'Eggbeater Alley', 'The Rolling Pin', 'The Spatula',
  'Bumper Alley', 'Drop Target Gauntlet', 'Slingshot Row', 'Jackpot Ramp', 'Bonus Bank', 'Flipper Finale',
]);

// Observe the same positions as the HUD. Sample on its clock but collect impacts
// every tick, since Rapier clears them on the next step.
export class RaceCommentary {
  private lastCall = -Infinity;
  private lastSpeech = -Infinity;
  private lastByTopic = new Map<string, number>();
  private candidate = -1;
  private since = 0;
  private leader = -1;
  private leaders = new Set<number>();
  private trailed = new Set<number>();
  private changes: number[] = [];
  private history: Snapshot[] = [];
  private hit?: { key: string; at: number; strength: number; scrambled?: number };
  private scramble?: { color: number; at: number };
  private sections = new Set<string>();
  private gates = new Set<string>();
  private winner = false;
  private projection?: { color: number; since: number };
  private lastProjection?: number;

  constructor(private track: CourseTrack, private colors: number[], private booth = { lastAside: -Infinity }) {}

  start(seed: number, previous?: SessionForm, cup?: GrandPrixCall) {
    this.lastCall = 0;
    if (cup) {
      if (cup.round === 1) return 'cupStart';
      if (cup.round === cup.total) return cup.tied ? 'cupFinalTied' : 'cupFinal';
      if (cup.tied) return 'cupTied';
      return seed % 4 === 0 ? 'cupRound' : 'cupLeader/' + cup.leader;
    }
    // Use one opener at release. Give a returning streak more airtime than
    // an ordinary rematch without crowding out the first live race calls.
    if (previous) {
      const { winner, runnerUp, streak } = previous;
      const slot = seed % 8;
      if (winner !== undefined && streak >= 2 && slot < 6) {
        return (streak === 2 ? 'double/' : 'streak/') + winner;
      }
      if (slot < 3) {
        if (runnerUp !== undefined && (winner === undefined || slot === 2)) return 'runnerUp/' + runnerUp;
        if (winner !== undefined) return 'defend/' + winner;
      }
    }
    return Math.random() < .6 ? 'start/' + this.colors.length : 'start';
  }

  contact(impact: Impact, { marbles, elapsed: at }: RaceState) {
    if (!impact.obstacle || impact.strength < .17) return;
    // Read the tick before impact. The pack can trade places between HUD updates.
    const color = this.colors[impact.id];
    const scrambled = impact.obstacle === 'eggbeater' &&
      marbles.every(m => m.id === impact.id || m.previousDistance < marbles[impact.id].previousDistance)
      ? color : undefined;
    if (this.hit && at - this.hit.at < .6 && scrambled === undefined
        && (this.hit.scrambled !== undefined || this.hit.strength > impact.strength)) return;
    this.hit = { key: 'hit/' + impact.obstacle + '/' + color, at, strength: impact.strength, scrambled };
  }

  private landmark(distance: number, speed: number, seed: number) {
    const { sections, id } = this.track;
    const i = sections.findIndex(s => s.start <= distance && s.end > distance);
    const section = sections[i];
    if (!section || this.sections.has(section.name) || distance - section.start > Math.max(2, speed * 1.6)) return;
    const key = 'course/' + id + '/';
    this.sections.add(section.name);
    if (!courseCallsAvailable(key + section.name)) return;
    // Alternate between adjacent landmarks, e.g. the Catch Deck and Tower Fork.
    const next = sections[i + 1];
    if (next && seed % 2 === 0 && next.start - distance < speed * 5 && courseCallsAvailable(key + next.name)) return;
    return key + section.name;
  }

  private aside({ competition, seed, elapsed }: RaceState, distance: number, speed: number) {
    if (elapsed - this.booth.lastAside <= 55) return;
    const { id, sections, startS, finishS, radius } = this.track;
    // The seed keeps the choice stable while waiting for an opening.
    const quip = seed % 5 === 0 && this.booth.lastAside === -Infinity;
    const duration = quip ? 4.6 : 6.2;
    // Allow for acceleration out of a turn and leave the sprint to the race calls.
    const pace = Math.max(speed, (finishS - startS) / courses[id].averageSeconds);
    const end = distance + radius + pace * duration;
    if (finishS - end < pace * 5) return;
    if (competition?.gates.some(g => !g.arrivals.length && g.entryS <= end + pace)) return;
    if (sections.some(s => {
      if (s.end <= distance) return false;
      if (obstacleSections.has(s.name)) return s.start <= end + pace;
      // Landmark calls still work just inside the next section.
      return s.start > distance && s.start < end - pace * 1.6 && courseCallsAvailable('course/' + id + '/' + s.name);
    })) return;
    this.booth.lastAside = elapsed;
    return quip ? 'quip' : 'story';
  }

  update(race: RaceState, photo: boolean, speaking: boolean, cup?: GrandPrixCall): string | undefined {
    if (this.winner) return;
    const { elapsed: now, competition } = race;
    if (speaking) this.lastSpeech = now;
    const field = race.marbles.filter(m => m.cutAt === undefined).sort(compareRacePosition);
    const [first, second] = field;
    const a = this.colors[first.id], b = this.colors[second.id];
    const age = (topic: string) => now - (this.lastByTopic.get(topic) ?? -Infinity);
    const say = (topic: string, key = topic) => {
      this.lastCall = now;
      this.lastByTopic.set(topic, now);
      return key;
    };

    if (first.finishTime !== null) {
      // Wait a fraction of a second to distinguish a narrow win, even when
      // both crossings land on the same tick. Later photo groups aren't winners.
      if (second.finishTime === null && now - first.finishTime < .2) return;
      this.winner = true;
      const close = second.finishTime !== null && second.finishTime - first.finishTime <= .18;
      return (close ? 'narrow/' : 'win/') + a;
    }
    const rest = now - this.lastCall;
    for (const gate of competition?.gates ?? []) {
      if (gate.phase === 'loading') {
        // Don't announce artificial overtakes while the conveyors sort the pads.
        this.leader = this.candidate = -1;
        this.projection = undefined;
        this.history.length = 0;
        this.leaders.clear();
        this.changes.length = 0;
        if (!speaking && gate.divertedAt !== null && now - gate.divertedAt < 2 && !this.gates.has('cut' + gate.number)) {
          this.gates.add('cut' + gate.number);
          return say('cut', 'cut/' + this.colors[gate.arrivals.at(-1)!.id]);
        }
        return;
      }
      if (gate.releasedAt !== null && now - gate.releasedAt < 1 && !this.gates.has('release' + gate.number)) {
        if (speaking) return;
        this.gates.add('release' + gate.number);
        return say('release', gate.field === 3 ? 'finalPair' : 'release');
      }
      const arrival = gate.arrivals[0];
      if (!gate.cut && arrival && now - arrival.time < 1 && !speaking && rest > 3 && !this.gates.has('split' + gate.number)) {
        this.gates.add('split' + gate.number);
        return say('split', 'split/' + this.colors[arrival.id]);
      }
    }

    if (cup && cup.round === cup.total && cup.projected !== this.projection?.color) {
      this.projection = { color: cup.projected, since: now };
    }

    // A fleeting lead on a bank is often gone before the color is spoken.
    const gap = first.distance - second.distance;
    if (this.candidate !== a) {
      this.candidate = a;
      this.since = now;
    }
    if (now - this.since >= .55 && this.leader !== a) {
      if (this.leader >= 0 && now > 4) this.changes.push(now);
      this.leader = a;
    }
    // Don't count switching from boarding order to rail order as a surge.
    if (first.liftOrder !== undefined) this.history.length = 0;
    const snapshot = { at: now, order: field.map(m => this.colors[m.id]), gap };
    this.history.push(snapshot);
    while (this.history.length > 1 && now - this.history[1].at > 2.5) this.history.shift();
    const past = this.history[0];
    const stable = this.leader === a;
    const pinball = this.track.id === 'tilt';
    // Count a comeback only after a sustained last place well clear of the grid.
    if (pinball && now > 8 && field.length >= 3 && now - past.at > 1) {
      const last = field.at(-1)!;
      const color = this.colors[last.id];
      if (first.distance - last.distance > 3 &&
          this.history.every(h => now - h.at > 1 || h.order.at(-1) === color)) this.trailed.add(color);
    }
    const remaining = this.track.finishS - first.distance - this.track.radius;
    const seconds = remaining / Math.max(1, first.speed);
    if (speaking || now < 3.5) return;
    if (photo && !this.lastByTopic.has('photo') && seconds > .45) return say('photo');
    if (seconds < 3 || remaining < 4) return;
    // The seesaw and bobbins start close enough to the stripe for a generic
    // sprint call to mask the landmark.
    if (this.track.id === 'timber' || this.track.id === 'wireworks') {
      const section = this.track.sections.find(s => first.distance >= s.start && first.distance < s.end);
      if (section && obstacleSections.has(section.name) && rest > 2.7) {
        const key = this.landmark(first.distance, first.speed, race.seed);
        if (key) return say('course', key);
      }
    }
    if (seconds < 5 && remaining < 40 && rest > 3 && !this.lastByTopic.has('sprint')) return say('sprint');

    if (race.mailRoutes?.length && !this.lastByTopic.has('merge')) {
      // Compare the first two physical crossings, even if the lead changes
      // on the straight before the next HUD update.
      const [one, two] = race.mailRoutes.flatMap(r => r?.mergedAt === undefined ? [] : [{ ...r, time: r.mergedAt }])
        .sort((a, b) => a.time - b.time);
      if (two && one.route !== two.route && two.time > one.time && two.time - one.time <= .18 && now - two.time < .9) {
        return say('merge', 'merge/' + this.colors[one.id]);
      }
      if (!one && rest > 2.6) {
        for (const { id } of field) {
          const r = race.mailRoutes[id];
          if (r && now - r.enteredAt < 3.6 && !this.lastByTopic.has(r.route)) {
            return say(r.route, r.route + '/' + this.colors[id]);
          }
        }
      }
      // Leave the microphone open for a tight merge.
      if (one && now - one.time <= .3) return;
    }
    if (pinball && rest > 2.7) {
      if (!this.lastByTopic.has('jackpot')) {
        const ramp = field.find(m => onJackpot(this.track, m.distance, m.position));
        if (ramp) return say('jackpot', 'jackpot/' + this.colors[ramp.id]);
      }
      if (stable && gap > this.track.radius && now - this.since > .8 && this.trailed.has(a)
          && !this.lastByTopic.has('comeback') && age('lead') > 5) {
        this.leaders.add(a);
        this.lastByTopic.set('lead', now);
        return say('comeback', 'comeback/' + a);
      }
    }
    // Give the eggbeater reaction a second sentence only if another color took
    // the lead promptly after that hit and still holds it when the voice is free.
    if (this.scramble && now - this.scramble.at >= 5) this.scramble = undefined;
    const clearNose = stable && now - this.since >= .55 && gap > .2 * this.track.radius;
    if (this.scramble && clearNose && a !== this.scramble.color && this.since >= this.scramble.at
        && this.since - this.scramble.at < 2 && rest > 2) {
      this.scramble = undefined;
      this.leaders.add(a);
      return say('lead', 'advantage/' + a);
    }
    if (this.hit && now - this.hit.at < .9 && rest > 2.7 && age('hit') > 10) {
      const { scrambled, at, key } = this.hit;
      if (scrambled !== undefined) this.scramble = { color: scrambled, at };
      return say('hit', key);
    }
    // Keep the transfer free of pass calls, but allow actual gate impacts.
    if (first.liftOrder !== undefined) return;
    if (this.track.id === 'cyber' && rest > 3 && age('pulse') > 20) {
      const boosted = field.find(m => m.pulseBoost);
      if (boosted) return say('pulse', 'pulse/' + this.colors[boosted.id]);
    }
    // The title can hinge on a pass behind the race leader. Wait for the
    // projected standings to settle, and keep the finish clear for race calls.
    if (this.projection && this.projection.color !== this.lastProjection &&
        now - this.projection.since >= 1.5 && now >= 8 && seconds > 7 && !photo &&
        rest > 3.8 && age('cupProjection') > 16) {
      this.lastProjection = this.projection.color;
      return say('cupProjection', 'cupProjection/' + this.lastProjection);
    }
    // On some grids give the first landmark priority over the opening order.
    const featureStart = race.seed % 3 === 0 && now < 6.5;
    if (rest >= 3.8 && age('course') > 6 && (featureStart || now >= 6)) {
      const section = this.landmark(first.distance, first.speed, race.seed);
      if (section) return say('course', section);
    }
    if (featureStart) return;
    // Leave room for a hit instead of starting a routine order update as a
    // whisk sweeps towards the pack. Keep the landmark and impact calls above.
    if (this.track.id === 'breakfast' && age('hit') > 10 &&
        beaters.some(b => b.s > first.distance - b.reach - b.radius && b.s < first.distance + first.speed * 2.5)) return;
    // At launch the apparent lead can come down to millimeters of grid jitter.
    if (clearNose && rest >= 3.5 && now < 6 && !this.lastByTopic.has('early')) {
      this.leaders.add(a);
      return say('early', 'early/' + a);
    }
    if (rest < 3.8) return;
    const change = this.changes.at(-1);
    if (clearNose && change && now - change < 1.2 && age('lead') > 6 && age('release') > 4) {
      const retake = this.leaders.has(a);
      this.leaders.add(a);
      if (this.changes.filter(t => now - t < 9).length >= 3 && age('changes') > 20) {
        this.lastByTopic.set('changes', now);
        return say('lead', 'changes');
      }
      if (retake) return say('lead', 'retake/' + a);
      if (past.order[0] === b && Math.random() < .65) return say('lead', 'pass/' + a + '/' + b);
      return say('lead', 'lead/' + a);
    }
    if (now < 6 || rest < 5 || now - past.at < 2.4) return;
    // One of the takes explicitly calls a two-place gain.
    const gained = snapshot.order.find((id, rank) => past.order.indexOf(id) - rank === 2);
    if (gained !== undefined && age('surge') > 13) return say('surge', 'surge/' + gained);
    if (gap < this.track.radius * 1.6 && age('duel') > 13) {
      return say('duel', 'duel/' + Math.min(a, b) + '/' + Math.max(a, b));
    }
    if (!stable) return;
    if (past.order[0] === a && past.order[1] === b && past.gap - gap > 2 && age('chase') > 12) {
      return say('chase', 'chase/' + b);
    }
    // Let the racing breathe before filling a lull. A fresh call above always
    // takes priority over an aside, even on a long, uneventful straight.
    if (now >= 10 && now - this.lastSpeech >= 1.5 && now - this.since >= 2.5 &&
        gap >= 1.6 * this.track.radius && past.gap - gap < 1.5 && !photo) {
      const line = this.aside(race, first.distance, first.speed);
      if (line) return say(line);
    }
    if (gap > 5 && age('clear') > 17) return say('clear', 'clear/' + a);
    if (now - this.since > 8 && rest > 9 && age('hold') > 20) return say('hold', 'hold/' + a);
  }
}
