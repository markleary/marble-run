import { createUI } from './ui';
import type { Racer, RaceRow } from './ui';
import { RaceSound } from './sound';
import { RaceCommentary } from './commentary';
import { warmCommentary } from './viraj';
import type { CourseId } from './courses/catalog';
import type { RaceBroadcast } from './broadcast';
import type { RaceSimulation } from './simulation';
import type { CheckpointFormat } from './checkpointRace';
import { compareRacePosition } from './raceTiming';
import { finishContenders } from './finishContenders';
import type { Highlight } from './highlights';
import type { RaceRecording } from './raceRecording';
import { ReplayClip, replayCall } from './replay';

const PHOTO_FINISH_RATE = 0.3;
const STRIPE_HOLD_SECONDS = 0.22;

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const sound = new RaceSound();
let heat: RaceSimulation | undefined;
let recording: RaceRecording | undefined;
let highlights: Highlight[] = [];
let replay: ReplayClip | undefined;
let commentary: RaceCommentary | undefined;
let syncCommentary: (() => void) | undefined;
let broadcast: RaceBroadcast | undefined;
let entrants: Racer[] = [];
let racingState: 'setup' | 'countdown' | 'race' | 'results' | 'replay' | 'failure' = 'setup';
let stageHeat: ((field: Racer[], format: CheckpointFormat) => void) | undefined;
let requestFrame: (() => void) | undefined;
let countdownRemaining = 0;
let accumulator = 0;
let lastHUD = -1;
let lastFinishCount = 0;
let lastGateReleases = 0;
let lastTimestamp = 0;
let settling = 0;
let contextLost = false;
let pageHidden = false;
let screenLock: WakeLockSentinel | undefined;
let requestingScreenLock = false;
let previewKey = '';
let selectedCourse: CourseId = 'prism';
let changeCourse: ((id: CourseId) => void) | undefined;

const ui = createUI(document.querySelector('#ui')!, {
  onStart(field, { course, format }) {
    sound.unlock();
    if (selectedCourse !== course) {
      selectedCourse = course;
      changeCourse?.(course);
    }
    previewKey = '';
    stageHeat?.(field, format);
  },
  onSetup() {
    racingState = 'setup';
    heat?.dispose(); heat = undefined;
    recording = undefined;
    highlights = [];
    syncCommentary?.();
    sound.stopRolling(); sound.stopMusic(); broadcast?.preview();
    broadcast?.entrants(ui.previewRacers());
    requestFrame?.();
  },
  onWatchHighlights() {
    if (racingState === 'results' && highlights.length) playHighlight(0);
  },
  onReplayAction(action) {
    if (!replay) return;
    if (action === 'exit') return endReplay();
    if (action === 'pause') {
      replay.paused = !replay.paused;
      const { progress, rate, trailing } = replay.current();
      ui.updateReplay(progress, replay.paused, rate, trailing);
      syncActivity();
      return;
    }
    const index = typeof action === 'number' ? action : replay.index + (action === 'previous' ? -1 : 1);
    if (highlights[index]) playHighlight(index);
  },
  onSound(enabled) {
    sound.enable(enabled);
    if (enabled) sound.unlock();
    syncCommentary?.();
  },
  onCommentary(enabled) {
    if (enabled) sound.unlock();
    syncCommentary?.();
  },
  onPreview(field, course) {
    if (selectedCourse !== course) {
      selectedCourse = course;
      changeCourse?.(course);
    }
    const key = [course, ...field.map(r => r.color)].join('/');
    if (key !== previewKey) {
      broadcast?.entrants(field);
      requestFrame?.();
    }
    previewKey = key;
  }
});
sound.enable(ui.soundEnabled());

function playHighlight(index: number) {
  sound.stopCommentary();
  if (!replay) sound.startMusic(selectedCourse);
  racingState = 'replay';
  replay = new ReplayClip(index, highlights[index], recording!.duration);
  ui.showReplay(index);
  const { rate, trailing } = replay.current();
  ui.updateReplay(0, false, rate, trailing);
  broadcast!.replay();
  syncActivity();
}

function endReplay() {
  replay = undefined;
  sound.stopCommentary();
  sound.stopMusic();
  racingState = 'results';
  broadcast!.podium();
  ui.hideReplay();
  // Restore the original catch tray, even when it had finished settling.
  settling = Math.max(settling, .01);
  syncActivity();
}

function replayFrame(clip: ReplayClip, dt: number) {
  const before = clip.elapsed;
  if (!clip.paused) clip.elapsed += dt;
  if (!clip.paused && clip.elapsed >= clip.duration && (!sound.speaking || clip.elapsed > clip.duration + 2)) {
    if (clip.index + 1 < highlights.length) playHighlight(clip.index + 1);
    else endReplay();
    return;
  }
  const { moment } = clip;
  const { time, rate, progress, trailing } = clip.current();
  if (before < clip.reaction && clip.elapsed >= clip.reaction) {
    if (moment.kind === 'collision') {
      sound.play(moment.obstacle === 'car' ? 'motorway-bump' : 'contact');
      if (selectedCourse === 'tilt' && moment.obstacle) sound.chime(moment.obstacle);
    }
    if (moment.kind === 'photo') sound.play('bell');
    if (ui.commentaryEnabled()) {
      const call = replayCall(moment, entrants);
      sound.announce(call.key, call.take);
    }
  }
  const { marbles, alpha, elapsed, gates, drive } = recording!.sample(time);
  broadcast!.update(marbles, alpha, dt, elapsed, gates, undefined, drive,
    trailing ? { ...moment, other: undefined } : moment);
  ui.updateReplay(progress, clip.paused, rate, trailing);
}

function ordered(): RaceRow[] {
  if (!heat) return [];
  return [...heat.marbles].sort(compareRacePosition)
    .map(m => ({ id: entrants[m.id].id, finishTime: m.finishTime, cutAt: m.cutAt }));
}

function isSuspended() {
  return document.hidden || pageHidden || contextLost;
}

function watchingHeat() {
  return !isSuspended() && (racingState === 'countdown' || racingState === 'race' || (!!replay && !replay.paused));
}

// A spectator may watch a two-minute heat without touching the screen.
async function syncScreenLock() {
  if (!watchingHeat()) {
    const previous = screenLock;
    screenLock = undefined;
    await previous?.release().catch(() => {});
    return;
  }
  if (!navigator.wakeLock || requestingScreenLock || (screenLock && !screenLock.released)) return;
  requestingScreenLock = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (watchingHeat()) screenLock = lock;
    else await lock.release();
  } catch { /* The OS can decline the request in power-saving mode. */ }
  finally { requestingScreenLock = false; }
}

function announceProblem(message: string) {
  let notice = document.querySelector<HTMLElement>('.runtime-notice');
  if (!notice) {
    notice = document.createElement('div');
    notice.className = 'runtime-notice';
    notice.setAttribute('role', 'alert');
    document.body.append(notice);
  }
  notice.textContent = message;
}

async function boot() {
  const [{ buildTrack }, { RaceBroadcast }, { RaceSimulation, initPhysics, FIXED_DT }, { motorwayBoosts }, { RaceRecording }] = await Promise.all([
    import('./track'), import('./broadcast'), import('./simulation'), import('./courses/motorway'), import('./raceRecording')
  ]);
  let track = buildTrack(selectedCourse);
  let photoFinish: { racers: number[]; startedAt: number } | undefined;
  let coastTime = 0;
  broadcast = new RaceBroadcast(canvas, track, ui.chase);
  changeCourse = id => {
    track = buildTrack(id);
    broadcast!.setCourse(track);
  };
  broadcast.entrants(ui.previewRacers());
  broadcast.update([], 1, 1, 0);
  await initPhysics();
  // Toggling sound clears stale race calls but keeps the current heat's story cooldown.
  const booth = { lastAside: -Infinity };
  syncCommentary = () => {
    sound.stopCommentary();
    commentary = undefined;
    if (!ui.commentaryEnabled() || !ui.soundEnabled()) return;
    warmCommentary();
    if (heat && (racingState === 'countdown' || racingState === 'race') &&
        !heat.marbles.some(m => m.finishTime !== null)) {
      commentary = new RaceCommentary(track, entrants.map(r => r.symbol), booth);
    }
  };
  syncCommentary();
  stageHeat = (field, format) => {
    heat?.dispose(); sound.stopRolling();
    photoFinish = undefined;
    coastTime = 0;
    booth.lastAside = -Infinity;
    entrants = field;
    heat = new RaceSimulation(track, entrants.length, crypto.getRandomValues(new Uint32Array(1))[0], format);
    recording = new RaceRecording(heat);
    highlights = [];
    broadcast!.setHeatSeed(heat.seed);
    sound.startMusic(track.id);
    broadcast!.entrants(entrants);
    countdownRemaining = 3; accumulator = 0; lastFinishCount = 0; lastGateReleases = 0; lastHUD = -1;
    racingState = 'countdown';
    syncCommentary!();
    void syncScreenLock();
    ui.showCountdown(3); broadcast!.grid();
    ui.updateRace(0, ordered(), heat.competition?.gates);
    lastTimestamp = 0;
    requestFrame?.();
  };
  ui.setReady(true);
  const resize = new ResizeObserver(() => {
    broadcast!.resize();
    if (racingState === 'results') settling = 1.5;
    requestFrame?.();
  });
  resize.observe(canvas);

  function updatePhotoFinish(race: RaceSimulation, displayTime: number) {
    const approaching = !race.finished && broadcast!.isFinishLineView
      ? finishContenders(race.marbles, track, FIXED_DT) : [];
    if (photoFinish) {
      const { racers, startedAt } = photoFinish;
      if (racers.every(id => race.marbles[id].finishTime === null) && approaching.some(id => racers.includes(id))) {
        for (const id of approaching) if (!racers.includes(id)) racers.push(id);
      }
      const crossed = racers.every(id => {
        const time = race.marbles[id].finishTime;
        return time !== null && displayTime >= time + STRIPE_HOLD_SECONDS;
      });
      // Release the camera if an impact separated the group on the approach.
      if (crossed || !broadcast!.isFinishLineView || displayTime - startedAt >= 2) {
        photoFinish = undefined;
        ui.setSlowMotion(false);
        sound.setMusicRate(1);
        sound.play('slow-motion-exit');
      }
    } else if (approaching.length) {
      photoFinish = { racers: approaching, startedAt: race.elapsed };
      ui.setSlowMotion(true);
      sound.setMusicRate(PHOTO_FINISH_RATE);
      sound.play('slow-motion-enter');
    }
  }

  function frame(now: number) {
    const dt = lastTimestamp ? Math.max(0, Math.min((now - lastTimestamp) / 1000, 0.4)) : 0;
    lastTimestamp = now;
    if (racingState === 'setup') {
      broadcast!.update([], 1, 1, 0);
      return;
    }
    if (!heat) return;
    if (replay) {
      replayFrame(replay, dt);
      return;
    }
    if (racingState === 'countdown') {
      const before = Math.ceil(countdownRemaining);
      countdownRemaining -= dt;
      const after = Math.ceil(countdownRemaining);
      if (countdownRemaining <= 0) {
        racingState = 'race'; heat.release(); ui.showRace(); broadcast!.race();
        sound.play(track.id === 'motorway' ? 'motorway-launch' : 'gate');
        if (commentary) sound.announce(commentary.start(heat.seed, ui.sessionForm(), ui.grandPrixCall()));
      } else if (before !== after) ui.showCountdown(after);
      broadcast!.update(heat.marbles, 1, dt, 0, heat.competition?.gates);
      return;
    }
    if (racingState === 'race') {
      accumulator += dt * (photoFinish ? PHOTO_FINISH_RATE : 1);
      while (accumulator >= FIXED_DT && !heat.finished && !heat.failure) {
        const impacts = heat.step();
        recording!.record(heat);
        for (const impact of impacts) {
          commentary?.contact(impact, heat);
          if (track.id === 'tilt' && impact.obstacle) sound.chime(impact.obstacle);
          sound.play(impact.motorwayCar ? 'motorway-bump' : 'contact', Math.max(0.14, impact.strength * 0.7));
        }
        if (track.id === 'motorway' && heat.marbles.some(marble => marble.cutAt === undefined
          && motorwayBoosts.some(boost => marble.previousDistance < boost.start && marble.distance >= boost.start))) {
          sound.play('motorway-boost', 0.64);
        }
        accumulator -= FIXED_DT;
      }
      // Show the entire crossing even when the contenders are the last racers.
      while (photoFinish && heat.finished && accumulator >= FIXED_DT) {
        heat.coast();
        recording!.record(heat);
        coastTime += FIXED_DT;
        accumulator -= FIXED_DT;
      }
      const finishedCount = heat.marbles.filter(marble => marble.finishTime !== null).length;
      if (heat.competition) {
        const releases = heat.competition.gates.filter(gate => gate.releasedAt !== null).length;
        if (releases > lastGateReleases) sound.play(track.id === 'motorway' ? 'motorway-launch' : 'gate', 0.7);
        lastGateReleases = releases;
      }
      if (finishedCount > lastFinishCount) {
        sound.play('bell', lastFinishCount ? 0.36 : 0.85);
        lastFinishCount = finishedCount;
      }
      if (heat.failure) {
        if (photoFinish) sound.play('slow-motion-exit');
        photoFinish = undefined;
        racingState = 'failure'; sound.stopRolling(); sound.stopMusic(); ui.showFailure(heat.failure);
        sound.stopCommentary();
        void syncScreenLock();
        return;
      }
      if (heat.elapsed - lastHUD >= 0.08 || (heat.finished && heat.elapsed !== lastHUD)) {
        lastHUD = heat.elapsed; ui.updateRace(heat.elapsed, ordered(), heat.competition?.gates);
        const line = commentary?.update(heat, !!photoFinish, sound.speaking, ui.grandPrixCall());
        if (line) sound.announce(line);
        const active = heat.marbles.filter(m => m.finishTime === null && !m.cutAt);
        const surfaces = { lacquer: 0, wood: 0, ice: 0, wire: 0, glass: 0, alloy: 0 };
        let rolling = 0, speed = 0;
        for (const marble of active) {
          const surface = heat.rollingSurface(marble,
            track.id === 'kepler' || track.id === 'crux' || track.id === 'motorway' ? 'support' : 'any');
          if (surface) { surfaces[surface]++; speed += marble.speed; rolling++; }
        }
        if (rolling) {
          const hiss = surfaces.ice + 0.3 * surfaces.glass;
          const rattle = surfaces.wire + 0.35 * surfaces.alloy;
          sound.rolling(speed / rolling, surfaces.wood / rolling, hiss / rolling, rattle / rolling);
        } else sound.stopRolling();
      }
      const alpha = Math.min(1, accumulator / FIXED_DT);
      const sceneTime = heat.elapsed + coastTime;
      broadcast!.update(heat.marbles, alpha, dt, sceneTime, heat.competition?.gates, photoFinish?.racers, heat);
      updatePhotoFinish(heat, sceneTime - (1 - alpha) * FIXED_DT);
      if (heat.finished && !photoFinish) {
        racingState = 'results'; settling = 2;
        void syncScreenLock();
        sound.stopRolling(); sound.stopMusic(); broadcast!.podium();
        const gates = heat.competition?.gates;
        highlights = heat.highlights();
        const calls = ui.showResults(ordered(), gates, heat.awards.highlights(gates), highlights);
        if (calls && ui.commentaryEnabled()) for (const call of calls) sound.announce(call);
      }
    } else if (racingState === 'results' && settling > 0) {
      settling -= dt;
      accumulator += dt;
      while (accumulator >= FIXED_DT) {
        heat.coast();
        if (recording!.duration < heat.elapsed + 1.5) recording!.record(heat);
        accumulator -= FIXED_DT;
      }
      const alpha = accumulator / FIXED_DT;
      broadcast!.update(heat.marbles, alpha, dt, heat.elapsed + coastTime, heat.competition?.gates, undefined, heat);
    }
  }
  // Static menus and finished podiums need another frame only after an interaction or resize.
  let framePending = false;
  const schedule = () => {
    if (framePending || isSuspended()) return;
    framePending = true;
    requestAnimationFrame(now => {
      framePending = false;
      if (isSuspended()) return;
      frame(now);
      if (watchingHeat() || (racingState === 'results' && settling > 0)) schedule();
    });
  };
  requestFrame = schedule;
  schedule();
}
function syncActivity() {
  lastTimestamp = 0;
  const paused = isSuspended();
  sound.setPaused(paused || !!replay?.paused);
  void syncScreenLock();
  if (!paused) requestFrame?.();
}
document.addEventListener('visibilitychange', syncActivity);
window.addEventListener('pagehide', () => {
  pageHidden = true;
  syncActivity();
});
window.addEventListener('pageshow', () => {
  pageHidden = false;
  syncActivity();
});
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault(); contextLost = true; syncActivity();
  announceProblem('Graphics paused. Restoring the track…');
});
canvas.addEventListener('webglcontextrestored', () => {
  contextLost = false; settling = 2;
  syncActivity();
  document.querySelector('.runtime-notice')?.remove();
});
boot().catch(error => {
  console.error(error);
  announceProblem('The 3D track could not start. Enable WebGL in your browser and reload to try again.');
});
