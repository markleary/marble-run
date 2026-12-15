import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import { packs } from './commentary-lines.mjs'

const voice = 'PdJQAOWyIMAQwD7gQcSc' // Viraj
const model = 'eleven_v4_turbo'
const digest = data => createHash('sha256').update(data).digest('hex').slice(0, 16)
const fingerprint = text => digest(JSON.stringify([voice, model, text]))
const indexFile = 'src/viraj.json'
const cache = 'node_modules/.cache/viraj'
const output = 'public/viraj'
const previous = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile)) : {}
const recordings = new Map()
// A fresh checkout can reuse individual mastered MP3s directly from the published packs.
for (const [name, pack] of Object.entries(previous)) {
  const file = output + '/' + name + '.bin'
  if (!existsSync(file)) continue
  const data = readFileSync(file)
  if (digest(data) !== pack.version) throw new Error('Invalid voice pack ' + name)
  for (const [offset, length, key] of Object.values(pack.lines).flat()) {
    recordings.set(key, data.subarray(offset, offset + length))
  }
}
const lines = Object.values(packs).flatMap(groups => Object.values(groups).flat())
if (new Set(lines).size !== lines.length) throw new Error('Duplicate commentary line')
const pending = lines.filter(text => !recordings.has(fingerprint(text)))
const fileFor = text => cache + '/' + fingerprint(text) + '.mp3'
const missing = pending.filter(text => !existsSync(fileFor(text)))
console.log(lines.length, 'lines,', missing.length, 'new requests,', missing.join('').length, 'new characters')
if (process.argv.includes('--dry-run')) process.exit(0)
if (missing.length && !process.env.ELEVENLABS_API_KEY) throw new Error('Missing ELEVENLABS_API_KEY')
mkdirSync(cache, { recursive: true })
mkdirSync(output, { recursive: true })
let credits = 0, completed = 0
async function generate(text) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch('https://api.elevenlabs.io/v1/text-to-speech/' + voice + '/stream?output_format=mp3_44100_128', {
      method: 'POST',
      headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model_id: model, text }),
      signal: AbortSignal.timeout(45000),
    })
    if (!res.ok) {
      const detail = (await res.json().catch(() => ({}))).detail
      if (attempt >= 4 || (res.status !== 429 && res.status < 500)) {
        throw new Error('ElevenLabs HTTP ' + res.status + ' ' + detail?.status + ' for ' + text)
      }
      await wait(1500 * 2 ** attempt)
      continue
    }
    const bytes = Buffer.from(await res.arrayBuffer())
    if (bytes.length < 5000) throw new Error('Incomplete speech for ' + text)
    writeFileSync(fileFor(text), bytes)
    credits += Number(res.headers.get('character-cost'))
    if (++completed % 20 === 0 || completed === missing.length) console.log(completed, 'generated, credits:', credits)
    return
  }
}
const queue = missing.values()
async function record() {
  for (const text of queue) await generate(text)
}
await Promise.all([record(), record(), record()])

// Each slice is an independent mono MP3. The client decodes only the current line.
for (const text of pending) {
  const bytes = execFileSync('ffmpeg', ['-v', 'error', '-i', fileFor(text),
    '-af', 'loudnorm=I=-20:TP=-3:LRA=9', '-ac', '1', '-ar', '32000', '-b:a', '64k',
    '-f', 'mp3', '-map_metadata', '-1', '-'])
  if (bytes.length < 4000 || bytes.length > 64000) throw new Error('Check duration of ' + text)
  recordings.set(fingerprint(text), bytes)
}
const index = {}
for (const [name, groups] of Object.entries(packs)) {
  const clips = [], lines = {}
  let offset = 0
  for (const [key, texts] of Object.entries(groups)) {
    lines[key] = texts.map(text => {
      const hash = fingerprint(text)
      const bytes = recordings.get(hash)
      clips.push(bytes)
      offset += bytes.length
      return [offset - bytes.length, bytes.length, hash]
    })
  }
  const data = Buffer.concat(clips)
  index[name] = { version: digest(data), lines }
  writeFileSync(output + '/' + name + '.bin', data)
}
writeFileSync(indexFile, JSON.stringify(index).replaceAll(']],"', ']],\n"') + '\n')
