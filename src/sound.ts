import type { CourseId } from './courses/catalog';
import { Viraj } from './viraj';
import type { Obstacle } from './simulation';

const sharedClips = ['gate', 'roll-lacquer', 'roll-timber', 'roll-ice', 'roll-wire', 'contact', 'bell',
  'slow-motion-enter', 'slow-motion-exit'] as const;
const motorwayClips = ['motorway-launch', 'motorway-boost', 'motorway-bump'] as const;
type Clip = typeof sharedClips[number] | typeof motorwayClips[number];
type RollClip = Extract<Clip, `roll-${string}`>;
type Cue = Exclude<Clip, RollClip>;
interface Loop { source: AudioBufferSourceNode; gain: GainNode }

// The scores are mastered to about -22.5 LUFS. At -11 dB they play near -33.5 LUFS:
// level with the fast rolling bed and several dB under the gate, bell and
// slow-motion cues, which also duck the score while they sound.
const MUSIC_GAIN = 0.28;
const MASTER_GAIN = 0.72;
// The felt brush is quiet at the source. Keep both transitions below the finish bell.
const cueTrim: Partial<Record<Cue, number>> = { 'slow-motion-enter': 2.9, 'slow-motion-exit': 1.4 };
// A close pack should sound like one pass through the rollers, with distinct later arrivals.
const cueCooldown: Partial<Record<Cue, number>> = { contact: 0.18, 'motorway-bump': 0.22, 'motorway-boost': 0.85 };
// Match quieter recordings of wood, ice and wire to the lacquer bed.
const rollingSurfaces: { clip: RollClip; trim: number }[] = [
  { clip: 'roll-lacquer', trim: 1 },
  { clip: 'roll-timber', trim: 1.5 },
  { clip: 'roll-ice', trim: 2.5 },
  { clip: 'roll-wire', trim: 2 },
];

export class RaceSound {
  private context?: AudioContext;
  private output?: GainNode;
  private musicBus?: GainNode;
  private voice = new Viraj();
  private buffers = new Map<Clip, AudioBuffer>();
  private loadingClips = new Set<Clip>();
  private rollingLoops = new Map<RollClip, Loop>();
  private enabled = true;
  private paused = false;
  private lastCue = new Map<Cue, number>();
  private lastChime = -Infinity;
  private course?: CourseId;
  private music?: Loop;
  private musicLoad?: { course: CourseId; buffer: Promise<AudioBuffer> };
  private musicRequest = 0;
  private musicRate = 1;

  private async load(name: string, context: AudioContext) {
    const response = await fetch(import.meta.env.BASE_URL + 'audio/' + name + '.mp3');
    if (!response.ok) throw new Error('Could not load audio: ' + name);
    return context.decodeAudioData(await response.arrayBuffer());
  }

  private loadClips(clips: readonly Clip[], context: AudioContext) {
    for (const clip of clips) {
      if (this.buffers.has(clip) || this.loadingClips.has(clip)) continue;
      this.loadingClips.add(clip);
      void this.load(clip, context).then(buffer => this.buffers.set(clip, buffer))
        .catch(() => {}).finally(() => this.loadingClips.delete(clip));
    }
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.context) {
      try {
        const context = new AudioContext();
        this.context = context;
        this.output = context.createGain();
        this.output.gain.value = MASTER_GAIN;
        this.output.connect(context.destination);
        this.musicBus = context.createGain();
        this.musicBus.connect(this.output);
        this.loadClips(sharedClips, context);
        void this.syncMusic();
      } catch { return; }
    }
    if (!this.paused && this.context.state !== 'running') void this.context.resume().catch(() => {});
  }

  enable(value: boolean) {
    this.enabled = value;
    if (this.context && this.output) {
      this.output.gain.setTargetAtTime(value ? MASTER_GAIN : 0, this.context.currentTime, 0.015);
    }
    if (value) void this.syncMusic();
    else {
      this.stopCommentary();
      this.stopMusicSource();
      this.stopRolling();
    }
  }

  get speaking() { return this.voice.speaking; }

  announce(key: string, take?: number) {
    if (!this.context || !this.output || !this.musicBus || !this.enabled || this.paused) return;
    void this.voice.speak(key, this.context, this.output, this.musicBus, take);
  }

  stopCommentary() {
    this.voice.stop();
    if (this.musicBus && this.context) this.musicBus.gain.setTargetAtTime(1, this.context.currentTime, .08);
  }

  setPaused(value: boolean) {
    this.paused = value;
    if (!this.context) return;
    if (value) {
      this.stopRolling();
      void this.context.suspend().catch(() => {});
    } else if (this.enabled) {
      void this.context.resume().catch(() => {});
      void this.syncMusic();
    }
  }

  startMusic(course: CourseId) {
    this.stopMusicSource();
    this.course = course;
    this.musicRate = 1;
    void this.syncMusic();
  }

  setMusicRate(rate: number) {
    this.musicRate = rate;
    if (this.context && this.music) {
      // Smooth the pitch change over about 140 ms of audible time.
      this.music.source.playbackRate.setTargetAtTime(rate, this.context.currentTime, 0.035);
    }
  }

  stopMusic() {
    this.course = undefined;
    this.stopMusicSource();
  }

  private stopMusicSource() {
    ++this.musicRequest;
    const loop = this.music;
    this.music = undefined;
    if (!this.context || !loop) return;
    const now = this.context.currentTime;
    loop.gain.gain.cancelScheduledValues(now);
    loop.gain.gain.setTargetAtTime(0, now, 0.018);
    loop.source.stop(now + 0.12);
  }

  private async syncMusic() {
    const { context, musicBus: output, course } = this;
    if (!course || !context || !output || !this.enabled || this.paused || this.music) return;
    if (course === 'motorway') this.loadClips(motorwayClips, context);
    const request = ++this.musicRequest;
    if (this.musicLoad?.course !== course) {
      // Retain just the selected score's decoded audio for instant rematches.
      this.musicLoad = { course, buffer: this.load('music-' + course, context) };
    }
    const asset = this.musicLoad;
    let buffer: AudioBuffer;
    try { buffer = await asset.buffer; } catch {
      if (this.musicLoad === asset) this.musicLoad = undefined;
      return;
    }
    if (this.musicRequest !== request || this.paused) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = this.musicRate;
    source.connect(gain).connect(output);
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(MUSIC_GAIN, context.currentTime, 0.06);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start();
    this.music = { source, gain };
  }

  // Short, pitched pinball switch sounds under the physical contact and voice.
  chime(obstacle: Obstacle) {
    const { context, output } = this;
    if (!this.enabled || this.paused || !context || !output || context.currentTime - this.lastChime < .16) return;
    const note = obstacle === 'bumper' ? 880 : obstacle === 'target' ? 659 : obstacle === 'sling' ? 440 : 330;
    const t = this.lastChime = context.currentTime;
    const tone = context.createOscillator(), env = context.createGain();
    tone.frequency.setValueAtTime(note, t);
    if (obstacle === 'sling') tone.frequency.exponentialRampToValueAtTime(note * 2, t + .11);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(.045, t + .003);
    env.gain.exponentialRampToValueAtTime(.0001, t + .28);
    tone.connect(env).connect(output);
    tone.onended = () => { tone.disconnect(); env.disconnect(); };
    tone.start(t);
    tone.stop(t + .29);
  }

  play(clip: Cue, volume = 1) {
    const context = this.context;
    const buffer = this.buffers.get(clip);
    if (!this.enabled || this.paused || !context || !buffer || !this.output) return;
    const cooldown = cueCooldown[clip];
    if (cooldown) {
      if (context.currentTime - (this.lastCue.get(clip) ?? -Infinity) < cooldown) return;
      this.lastCue.set(clip, context.currentTime);
    }
    if (this.music) {
      const level = this.music.gain.gain;
      const now = context.currentTime;
      level.cancelScheduledValues(now);
      level.setTargetAtTime(MUSIC_GAIN * 0.45, now, 0.012);
      level.setTargetAtTime(MUSIC_GAIN, now + (clip === 'bell' ? 0.45 : 0.15), 0.1);
    }
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = clip === 'contact' ? 0.92 + Math.random() * 0.18 : 1;
    gain.gain.value = Math.min(1, volume) * (cueTrim[clip] ?? 1);
    source.connect(gain).connect(this.output);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start();
  }

  rolling(speed: number, wood: number, ice: number, wire = 0) {
    const context = this.context;
    if (!context || !this.output || !this.enabled || this.paused || speed < 0.02) { this.stopRolling(); return; }
    const blend = [Math.max(0, 1 - wood - ice - wire), wood, ice, wire];
    rollingSurfaces.forEach(({clip, trim}, index) => {
      let layer = this.rollingLoops.get(clip);
      if (!layer) {
        const buffer = this.buffers.get(clip);
        if (!buffer || blend[index] <= 0) return;
        const source = context.createBufferSource();
        const gain = context.createGain();
        source.buffer = buffer;
        source.loop = true;
        gain.gain.value = 0;
        source.connect(gain).connect(this.output!);
        source.start();
        layer = { source, gain };
        this.rollingLoops.set(clip, layer);
      }
      layer.gain.gain.setTargetAtTime(trim * blend[index] * Math.min(0.4, speed * 0.1), context.currentTime, 0.15);
      layer.source.playbackRate.setTargetAtTime(Math.min(1.8, 0.65 + speed * 0.16), context.currentTime, 0.12);
    });
  }

  stopRolling() {
    for (const { source, gain } of this.rollingLoops.values()) {
      source.stop();
      source.disconnect();
      gain.disconnect();
    }
    this.rollingLoops.clear();
  }
}
