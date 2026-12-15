import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { liveries } from '../src/liveries.ts'
import { packs } from './commentary-lines.mjs'
import { courseCalls } from './course-commentary.mjs'

const decode = process.argv.includes('--audio')
const digest = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16)
const index = JSON.parse(readFileSync('src/viraj.json'))
const texts = new Set(), keys = new Set()
const levels = [], durations = [], outliers = []

// The generator writes independent mono MPEG-1 Layer III streams at 64 kbps
// and 32 kHz. Each frame holds 1,152 samples in exactly 288 bytes.
function checkClip(clip, text) {
  let first = 0
  if (clip.toString('ascii', 0, 3) === 'ID3') {
    first = 10 + clip.subarray(6, 10).reduce((size, byte) => size * 128 + byte, 0)
  }
  const bytes = clip.length - first
  assert(bytes > 0 && bytes % 288 === 0, 'Incomplete MP3: ' + text)
  for (let i = first; i < clip.length; i += 288) {
    assert(clip.readUInt16BE(i) === 0xfffb && (clip[i + 2] & 0xfe) === 0x58 && clip[i + 3] >= 0xc0,
      'Invalid MP3 frame: ' + text)
  }
  if (!decode) return
  const result = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-xerror', '-i', 'pipe:0',
    '-af', 'ebur128=peak=true:framelog=verbose', '-f', 's16le', '-'], { input: clip })
  if (result.error) throw result.error
  const report = result.stderr.toString()
  assert.equal(result.status, 0, text + '\n' + report)
  const seconds = result.stdout.length / (32000 * 2)
  const level = Number(report.match(/I:\s+([-\d.]+) LUFS/)?.[1])
  const peak = Number(report.match(/Peak:\s+([-\d.]+) dBFS/)?.[1])
  if (seconds !== bytes / 8000 || !(seconds >= .5 && seconds <= 8 && level >= -26 && level <= -15 && peak < 0)) {
    outliers.push({ text, seconds, level, peak })
  }
  durations.push(seconds)
  levels.push(level)
}

const suffix = '-layout.json'
const layouts = readdirSync('src/courses').filter(file => file.endsWith(suffix))
assert.deepEqual(Object.keys(courseCalls).sort(), layouts.map(file => file.slice(0, -suffix.length)).sort())
for (const [id, calls] of Object.entries(courseCalls)) {
  assert(Object.keys(calls).length > 0, 'Missing course commentary for ' + id)
  const { sections } = JSON.parse(readFileSync('src/courses/' + id + '-layout.json'))
  for (const key of Object.keys(calls)) assert(sections.some(s => s.name === key), id + ': ' + key)
}

assert.deepEqual(Object.keys(index), Object.keys(packs))
for (const [name, groups] of Object.entries(packs)) {
  const data = readFileSync('public/viraj/' + name + '.bin')
  const { version, lines } = index[name]
  assert.equal(digest(data), version, name)
  assert.deepEqual(Object.keys(lines), Object.keys(groups))
  let next = 0
  for (const [key, variants] of Object.entries(groups)) {
    // The player flattens the packs by key and skips the previous take.
    assert(!keys.has(key) && variants.length >= 2 && lines[key].length === variants.length, key)
    keys.add(key)
    const colors = key.startsWith('start/') ? [] : key.split('/').filter(part => /^\d+$/.test(part))
    for (const [i, text] of variants.entries()) {
      assert(text.trim() && !texts.has(text), 'Empty or duplicate line: ' + text)
      texts.add(text)
      for (const id of colors) assert(text.includes(liveries[id].label), key + ': ' + text)
      const [offset, length, hash] = lines[key][i]
      assert.equal(hash, digest(JSON.stringify(['PdJQAOWyIMAQwD7gQcSc', 'eleven_v4_turbo', text])), text)
      assert.equal(offset, next, text)
      assert(Number.isInteger(length) && length >= 4000 && length <= 64000, text)
      next += length
      checkClip(data.subarray(offset, next), text)
    }
  }
  assert.equal(next, data.length, name)
}
assert(texts.size >= 600, 'Incomplete commentary library: ' + texts.size)
if (decode) {
  console.log('Duration (s)', Math.min(...durations), Math.max(...durations), 'LUFS', Math.min(...levels), Math.max(...levels))
  if (outliers.length) console.table(outliers)
  assert.equal(outliers.length, 0, 'Check commentary outliers')
}
console.log('Checked', texts.size, 'Viraj clips across', layouts.length, 'courses.')
