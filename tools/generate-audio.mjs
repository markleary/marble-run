import { access, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cruxScore } from './crux-score.mjs';
import { santaMusicBoxes, santaTineFormat, santaTitle } from './santa-score.mjs';

const directory = new URL('../public/audio/', import.meta.url);
// Remaster an individual recording from the local source cache.
const scoreOnly = ['crux', 'santa', 'tilt', 'breakfast', 'mail', 'cyber'].find(id => process.argv.includes('--' + id));
function elevenLabsKey() {
  if (!process.env.ELEVENLABS_API_KEY) throw new Error('Set ELEVENLABS_API_KEY in the local .env file.');
  return process.env.ELEVENLABS_API_KEY;
}
const clips = [
  ['gate', 1.1, false, 'One crisp mechanical release of a miniature spring-loaded metal starting gate on a wooden toy race track. A quick click-clack then silence. Close microphone, dry foley.'],
  ['roll-lacquer', 4, true, 'Close dry foley of one small solid glass marble steadily rolling over a smooth lacquered wooden toy track. A delicate continuous low rasp with a clear fine spinning whirr. Uniform throughout.'],
  ['roll-timber', 4, true, 'Tiny glass marble rolling steadily over bare maple planks with very fine wood grain. Soft warm woody rolling rumble with little grain texture. Uniform continuous sound.'],
  ['roll-ice', 4, true, 'Close foley of a glass marble gliding smoothly over a clear frozen ice rink, a light fine crystalline sliding hiss and soft rolling whirr with steady pitch. Quiet, continuous and uniform throughout for a small tabletop racing game. No impacts, cracking, wind, music or voices.'],
  ['roll-wire', 4, true, 'Dry close-miked tabletop foley of a single small glass marble rolling on two thin steel wire rails. Delicate, sustained wire buzz with a light metallic bearing rattle at steady speed. Continuous texture with no distinct hits, voices or music.'],
  ['contact', 0.6, false, 'Two small hard glass marbles tapping against each other once. A short bright glass tick with immediate onset in a quiet room.'],
  ['bell', 1.7, false, 'Single light tap on a small brass counter bell at a tabletop marble race. A sweet clear high ding with a short natural decay.'],
  ['slow-motion-enter', 0.7, false, 'One quiet pass of a soft felt brush across a velvet-covered tabletop. A small, close airy shuff with fine cloth texture, a feathered onset and a gentle taper to silence. Dry, unpitched studio foley. No scrape, tap, motor, pitch sweep, reverb, music or voice.'],
  ['slow-motion-exit', 0.65, false, 'A single miniature glass flywheel spinning back up to full speed. A short close airy whirr sweeps upward in pitch with a tight clean cutoff, like a tiny race broadcast snapping back into real time. Immediate onset, light and crisp. No bell, impact, music, or speech.'],
  ['motorway-launch', 1.4, false, 'Close tabletop foley of one vintage die-cast pull-back toy car being released. Immediate double metallic pawl click, the little spring motor zips forward, fine rubber tires skitter down a hard plastic roadway and recede. Delicate, quick and mechanical, toy scale, isolated on silence. No music, speech or full-sized engine.'],
  ['motorway-boost', 1.0, false, 'Close-miked foley of a pair of small powered rubber booster wheels on a plastic toy racing set, heard as a tiny die-cast car shoots between them. Short electric motor whine dips under load, surges up in pitch and whizzes away. A single energetic miniature mechanical pass, dry, isolated, no music or speech.'],
  ['motorway-bump', 0.55, false, 'One small hard glass marble knocking the hollow painted zinc side panel of a die-cast toy car on a plastic tabletop raceway. A compact metallic tonk with an immediate short loose-axle rattle. Close dry perspective, audible tiny body resonance, one hit, no reverb, shattering, music or speech.'],
];
await mkdir(directory, { recursive: true });
for (const [name, duration, loop, prompt] of scoreOnly ? [] : clips) {
  const file = new URL(name + '.mp3', directory);
  if (await access(file).then(() => true, () => false)) continue;
  const response = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', {
    method: 'POST',
    headers: { 'xi-api-key': elevenLabsKey(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: prompt, duration_seconds: duration, loop, model_id: 'eleven_text_to_sound_v3' })
  });
  if (!response.ok) throw new Error('ElevenLabs returned HTTP ' + response.status + ' for ' + name);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length < 1000) throw new Error('Incomplete audio for ' + name);
  await writeFile(file, bytes);
  console.log('Generated ' + name);
}
const scores = [
  ['mail', 140, 'Last Dispatch, an original miniature railway chase for a nocturnal steam train. Warm cinematic chamber jazz, G minor, 4/4. Soft snare train beat with a double tap at the end of each bar. Thumping pizzicato double bass and chugging viola spiccato. A sly bass clarinet melody climbs a minor sixth and tumbles down the scale. Muted cornet answers like a distant whistle. Four sixteen-bar strains. Pass the theme to the strings, detour through a luminous B flat major bridge with small glints of celesta, return to the woody clarinet theme in counterpoint. Nimble, nostalgic, full of forward motion. Airy mix leaving space for a commentator.', 64],
  ['cyber', 168, 'Ion Drift, an original futuristic liquid drum and bass instrumental racing between neon towers above a rainy city. F sharp minor, 4/4, supple syncopated two step breakbeat, deep legato sub bass, wide luminous suspended chords. A glassy plucked FM synth plays a memorable rising five note hook with dotted delays answered by a low gliding vocoder-like synthesizer. Five sixteen-bar phrases. Introduce the hook, invert it over a rolling bass variation, open into a soaring half time melody over constant fast drums, bring in interlocking sequencers, then reprise the first hook. Atmospheric and fast, spacious restrained top end for race commentary.', 80],
  ['breakfast', 152, 'Sunny Side Swing, an original jazz quintet instrumental for a morning race across a sunny kitchen. F major, swinging 4/4. A warm upright piano plays a cheeky three-note pickup into a bouncing melody. A muted trumpet answers with two short dips. Walking double bass, brushed snare and a quiet acoustic guitar mark the four beats. Two 32-bar AABA choruses. Trade the melody from piano to trumpet on the bridge, turn it upside down for the second chorus, then bring both players together for a jaunty last eight. Light on its feet, dry intimate sound with space between the phrases for sports commentary.', 64],
  ['prism', 120, 'Sunny lacquered toy speedway. Lean 1970s instrumental synth-funk in D major, a rounded electric piano playing short syncopated chords, walking muted electric bass and brushed kick. A little playful detuned analog lead answers the keys.'],
  ['timber', 100, 'Warm cabinetmaker workshop. An acoustic chamber-folk ostinato in 4/4, fingerpicked nylon guitar, pizzicato upright bass, mellow viola and warm woody marimba phrases, with a gently loping pulse as the marbles spiral.'],
  ['wireworks', 116, 'Mechanical kinetic sculpture gallery. Minimalist motorik electronica in A minor with a rubbery muted mono synth bass, soft low-pass electric organ pulses and a repeating interlocked plucked melody. Restrained machine groove, understated percussion, plenty of rhythmic space.'],
  ['frostline', 108, 'Snowy alpine rally village. Airy winter chamber score in 4/4 with felt piano, warm sustained string trio, and a lilting clarinet countermelody over plucked bass. An optimistic flowing pulse. Keep the high register very soft.'],
  ['santa', 120, 'An original Christmas toyshop instrumental called Special Delivery. A swinging miniature sleigh ride in D major. Celesta plays a jaunty dotted pickup and three rising notes; a woody bass clarinet answers an octave below. Pizzicato strings and double bass bounce between the two beats of each half-bar. A soft shake of harness bells on the backbeat. Develop the tune through a warm string-led middle eight and bring it home on celesta against the answering clarinet. Intimate chamber players on a snowy Christmas Eve, nimble and bright, clear room in the mix for rolling glass marbles.', 32],
  ['orrery', 112, 'Midnight Orrery, a miniature brass clockwork observatory tracing the orbits of planets. A nocturnal chamber ostinato in E minor, gentle celesta notes turning against pulsing bass clarinet, with clipped viola harmonics and a muted French horn answer. Interlock two quiet three-note patterns across a steady four-beat measure to suggest meshing gears. Curious, precise, forward-moving.'],
  ['tideglass', 104, 'Tideglass Conservatory, a seaside glasshouse with winding aquamarine flumes and lush foliage. A breezy instrumental bossa nova in G major. A syncopated nylon-string guitar and round fretless bass carry the rhythm, a breathy alto flute plays a rising then falling phrase, soft brushed rim and shaker tucked underneath. Keep the swaying groove intimate and buoyant.'],
  ['kepler', 110, 'Kepler Relay, an original orbital relay race score titled Signal Return. Cinematic analog space electronica in D Dorian, 4/4. Start in motion with a rounded pulsing synth bass, a warm stereo sequencer answering itself across the beat, and a little muted electronic kick. A solitary, lyrical portamento lead climbs a fourth and hangs in the air over broad, slowly opening string-synth chords. Develop the signal motif over four eight-bar phrases: a spare transmission, a busier descending sequence, an airy suspended phrase, then a low, driving reprise. Keep the pulse and harmonic turnaround continuous under the race. Warm, spacious, quietly propulsive.', 32],
  ['crux', cruxScore.bpm, cruxScore.brief, cruxScore.bars],
  ['spectral', 124, 'An original instrumental called Chromatic Slipstream for Spectral Relay, a marble race inside a dark neon velodrome. Electro breaks in F minor, 4/4. The hook is a four-note descending glassy FM pluck, passed left to right over a syncopated sub bass and tight, dry drum-machine breaks. Shape four sixteen-bar sections: start with the plunging pluck and bass in unison, bring in a clipped chord answer from the opposite side, stretch that answer into luminous harmonies above half-time drums, then return to the full-speed opening groove with the hook in octaves. Keep bass centered, the backbeat soft, and the mix lean enough to hear the marbles.', 64],
  ['afterglow', 128, 'Afterglow FM, a rainbow marble race above a city after dark. Original late-night electro instrumental titled Dial Tone at Midnight. A two-note FM synth call in F minor gets a syncopated response from a rubbery octave bass. Tight drum-machine kick, soft gated handclaps, clipped offbeat chord stabs and a glassy lead with short stereo echoes. Across five eight-bar phrases introduce the hook, trade it between left and right, lift it an octave over sustained chords, strip back to the bass response, then bring the full hook home. Keep a playful driving four-on-the-floor pulse with room for the sound of glass marbles.', 40],
  ['motorway', 136, 'An original early-sixties instrumental racing single titled Axle Hop at the miniature die-cast motorway. A tight four-piece garage and surf combo in E major: clipped, palm-muted low electric guitar and a melodic picked bass push the straight eighths. A clean twang guitar bends a short rising three-note call; a compact combo organ gives a bright syncopated answer. Four sixteen-bar choruses: introduce the call over a dry pocket backbeat, hand it to the organ over walking bass, visit the relative minor with tremolo guitar chords, then reunite both parts for a playful checkered-flag reprise. Tape-warm, nimble, buoyant and clear, leave sonic space for the toy motor and bodywork to be heard.', 64],
  ['tilt', 144, 'Quarter After Midnight, an original late 1980s arcade rock instrumental for a race across a neon pinball machine. A Dorian, 4/4. Tight palm-muted electric guitar eighth notes and pulsing octave synth bass drive a crisp, lightly gated snare backbeat. A playful four-note rising analog synth riff gets a two-note answer on crunchy guitar. Four sixteen-bar phrases. Start with the riff, flip the exchange to put guitar in front, open up to wide sustained major chords over the same racing bass, then bring both parts home in octaves. Buoyant, punchy and nimble. Short hooks with space between them for a sports commentator. Keep the upper midrange clear and the drums tucked in.', 64],
];
// Compare short windows of the original recording to find a matching pair of bar lines.
// Moving the exit a little allows for an imperfect generated tempo.
function chooseLoop(source, bpm, loopBars, lockedTempo = false) {
  const rate = 4000, frame = 80;
  const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', source, '-f', 'f32le', '-ar', String(rate), '-ac', '1', '-'], { maxBuffer: 4000000 });
  const samples = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4);
  const envelopes = [];
  let low = 0, mid = 0;
  for (let start = 0; start + frame <= samples.length; start += frame) {
    const energy = [0, 0, 0];
    for (let i = start; i < start + frame; i++) {
      low += .16 * (samples[i] - low);
      mid += .6 * (samples[i] - mid);
      energy[0] += low ** 2;
      energy[1] += (mid - low) ** 2;
      energy[2] += (samples[i] - mid) ** 2;
    }
    envelopes.push(energy.map(v => Math.log(v / frame + 0.00001)));
  }
  const hz = rate / frame;
  const bars = loopBars * 4 * 60 / bpm * hz;
  const context = Math.round(hz * 1.2);
  let best = Infinity, bestStart = 0, bestEnd = 0;
  // Keep the house kick on the same beat of its 92-bar phrase across the seam.
  const drift = lockedTempo ? hz * (60 / bpm) / 3 : bars * .13;
  for (let length = Math.round(bars - drift); length <= bars + drift; length++) {
    for (let a = Math.round(hz * .7); a + length + context < envelopes.length - hz * .55; a += 2) {
      let mismatch = 0;
      for (let k = 0; k < context; k += 2) {
        for (let b = 0; b < 3; b++) mismatch += Math.abs(envelopes[a + k][b] - envelopes[a + length + k][b]);
      }
      const score = mismatch / context + Math.abs(length - bars) / bars;
      if (score < best) { best = score; bestStart = a; bestEnd = a + length; }
    }
  }
  if (!bestEnd) throw new Error('Recording was too short for a ' + loopBars + '-bar loop.');
  return { start: bestStart / hz, end: bestEnd / hz };
}

const cache = new URL('../node_modules/.cache/marble-run-audio/', import.meta.url);
await mkdir(cache, { recursive: true });
function masterLoop(id, inputArgs, output, title) {
  const meter = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...inputArgs, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' });
  const lufs = Number(meter.stderr?.match(/Integrated loudness:\s+I:\s+(-?[\d.]+) LUFS/)?.[1]);
  if (!Number.isFinite(lufs) || meter.status !== 0) throw new Error('Could not measure the ' + id + ' score.');
  execFileSync('ffmpeg', ['-v', 'error', ...inputArgs, '-af', 'volume=' + (-22 - lufs).toFixed(2) + 'dB',
    '-ar', '44100', '-ac', '2', '-codec:a', 'libmp3lame', '-b:a', '128k',
    ...(title ? ['-metadata', 'title=' + title, '-metadata', 'album=Marble Run'] : []), output]);
}

for (const [id, bpm, brief, loopBars = 8] of scores) {
  if (scoreOnly && id !== scoreOnly) continue;
  const output = new URL('music-' + id + '.mp3', directory);
  if (!scoreOnly && await access(output).then(() => true, () => false)) continue;
  const source = new URL((id === 'crux' ? 'crux-contour-line' : id) + '-source.mp3', cache);
  if (!await access(source).then(() => true, () => false)) {
    const response = await fetch('https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128', {
      method: 'POST', headers: { 'xi-api-key': elevenLabsKey(), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model_id: 'music_v2_5', force_instrumental: true,
        music_length_ms: Math.round((loopBars + 4) * 4 * 60 / bpm * 1000),
        prompt: id === 'crux' ? brief : brief + ' Instrumental music for a miniature marble race, exactly ' + bpm + ' BPM. ' +
          (loopBars === 8 ? 'Repeat a four-bar motif with a consistent first beat and constant orchestration for all twelve bars.' : 'Following the final turnaround, repeat the opening four bars so the cut can loop on the downbeat.') +
          ' Begin in the groove, continue at full pulse through the last beat. No intro, outro, breaks, vocals, sound effects, bright percussion, or big dynamic accents.',
      }),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error('Eleven Music returned HTTP ' + response.status + ' for ' + id + ' (' + JSON.stringify(error.detail ?? error.error ?? {}).slice(0, 450) + ')');
    }
    const audio = new Uint8Array(await response.arrayBuffer());
    if (audio.length < 1000) throw new Error('Incomplete score for ' + id);
    await writeFile(source, audio);
  }
  const { start, end } = chooseLoop(fileURLToPath(source), bpm, loopBars, id === 'crux');
  const overlap = .16;
  // Put the crossfade at the very end. Its final sample leads directly into the
  // next sample of the recording at the loop head, preserving the pulse.
  const filter = '[0:a]asplit=3[body][tail][head];' +
    '[body]atrim=start=' + (start + overlap) + ':end=' + end + ',asetpts=PTS-STARTPTS[bodytrim];' +
    '[tail]atrim=start=' + end + ':end=' + (end + overlap) + ',asetpts=PTS-STARTPTS[tailtrim];' +
    '[head]atrim=start=' + start + ':end=' + (start + overlap) + ',asetpts=PTS-STARTPTS[headtrim];' +
    '[tailtrim][headtrim]acrossfade=d=' + overlap + '[seam];' +
    // A tiny taper also covers the MP3 encoder's first and last samples.
    '[bodytrim][seam]concat=n=2:v=0:a=1,afade=t=in:d=0.003,' +
    'afade=t=out:st=' + (end - start - 0.003) + ':d=0.003[out]';
  const work = await mkdtemp(new URL('master-', cache));
  try {
    const loop = join(work, 'loop.wav');
    const mastered = join(work, 'loop.mp3');
    execFileSync('ffmpeg', ['-v', 'error', '-i', fileURLToPath(source), '-filter_complex', filter, '-map', '[out]', '-c:a', 'pcm_f32le', loop]);
    if (id === 'santa') {
      const tines = join(work, 'tines.f32le'), mix = join(work, 'mix.wav');
      await writeFile(tines, santaMusicBoxes());
      execFileSync('ffmpeg', ['-v', 'error', '-i', loop, ...santaTineFormat, '-i', tines,
        '-filter_complex', '[0:a][1:a]amix=inputs=2:duration=first:normalize=0', '-c:a', 'pcm_f32le', mix]);
      masterLoop(id, ['-i', mix], mastered, santaTitle);
    } else {
      const title = { mail: 'Last Dispatch', cyber: 'Ion Drift', crux: cruxScore.title, motorway: 'Axle Hop', tilt: 'Quarter After Midnight', breakfast: 'Sunny Side Swing' }[id];
      masterLoop(id, ['-i', loop], mastered, title);
    }
    await rename(mastered, output);
    console.log('Generated music-' + id + ' (' + (end - start).toFixed(2) + ' s)');
  } finally { await rm(work, { recursive: true, force: true }); }
}
