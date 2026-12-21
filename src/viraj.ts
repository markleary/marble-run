import index from './viraj.json';

const packs: Record<string, { version: string }> = index;
const bank = new Map(Object.entries(index).flatMap(([pack, { lines }]) =>
  Object.entries(lines).map(([key, takes]) => [key, { pack, takes }] as const)));
const downloads = new Map<string, Promise<ArrayBuffer>>();

export function courseCallsAvailable(key: string) { return bank.has(key); }

// The game shell doesn't depend on the optional voice. Keep the compressed packs
// across releases and replace just the changed ones when commentary is enabled.
async function download(name: string) {
  const url = new URL(import.meta.env.BASE_URL + 'viraj/' + name + '.bin', document.baseURI);
  url.searchParams.set('v', packs[name].version);
  const cache = await window.caches?.open('viraj:' + new URL('.', url)).catch(() => undefined);
  const cached = await cache?.match(url).catch(() => undefined);
  if (cached) return cached.arrayBuffer();
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error('Commentary unavailable');
  const data = await response.arrayBuffer();
  // A deployment may be in progress. Never apply offsets from a different release.
  if (crypto.subtle) {
    const hash = await crypto.subtle.digest('SHA-256', data);
    const version = Array.from(new Uint8Array(hash, 0, 8), byte => byte.toString(16).padStart(2, '0')).join('');
    if (version !== packs[name].version) throw new Error('Commentary update pending');
  }
  if (cache) {
    void cache.put(url, new Response(data)).then(async () => {
      for (const key of await cache.keys(url, { ignoreSearch: true })) {
        if (key.url !== url.href) await cache.delete(key);
      }
    }).catch(() => {});
  }
  return data;
}

function load(name: string) {
  if (!downloads.has(name)) {
    downloads.set(name, download(name).catch(error => { downloads.delete(name); throw error; }));
  }
  return downloads.get(name)!;
}

export function warmCommentary() {
  // The smaller broadcast pack contains the start and finish calls.
  for (const name of Object.keys(packs)) void load(name).catch(() => {});
}

export class Viraj {
  private request = 0;
  private pending = false;
  private results?: Promise<void>;
  private sequence = 0;
  private current?: AudioBufferSourceNode;
  private recent = new Map<string, number[]>();

  get speaking() { return this.pending || !!this.current; }

  stop() {
    this.request++;
    this.pending = false;
    this.sequence++;
    this.results = undefined;
    this.current?.stop();
    this.current = undefined;
  }

  speak(key: string, context: AudioContext, output: GainNode, music: GainNode, take?: number) {
    if (take !== undefined || !/^(win|narrow|champion|award)\//.test(key)) {
      return this.play(key, context, output, music, false, take);
    }
    // Winner, cup champion and award can all arrive in the same frame. Queue
    // their starts in order. play() lets the previous clip finish, and stop()
    // invalidates even the calls that haven't started loading yet.
    const sequence = this.sequence;
    const next = () => {
      if (sequence === this.sequence) return this.play(key, context, output, music, true);
    };
    this.results = (this.results ?? Promise.resolve()).then(next);
    return this.results;
  }

  private async play(key: string, context: AudioContext, output: GainNode, music: GainNode, result: boolean, take?: number) {
    const group = bank.get(key);
    if (!group) return;
    const { pack, takes } = group;
    const recent = this.recent.get(key) ?? [];
    const choices = takes.map((_, i) => i).filter(i => !recent.includes(i));
    const choice = take ?? choices[Math.floor(Math.random() * choices.length)];
    const [offset, length] = takes[choice] as [number, number, string];
    const request = ++this.request;
    const requested = context.currentTime;
    const expired = () => request !== this.request || context.currentTime - requested > (result ? 3 : .8);
    try {
      // A slow pack must not silence calls from the ones that are already here.
      // Give each result a three-second loading window. Leave the shared download alive.
      const bytes = await (result
        ? Promise.race([load(pack), new Promise<undefined>(resolve => setTimeout(resolve, 3000))])
        : load(pack));
      if (!bytes || expired()) return;
      this.pending = true;
      const clip = await context.decodeAudioData(bytes.slice(offset, offset + length));
      if (expired()) return;
      // Let a photo finish or race victory call play out before the next result.
      if (result && this.current) {
        await new Promise(resolve => this.current!.addEventListener('ended', resolve, { once: true }));
        if (request !== this.request) return;
      }
      const source = context.createBufferSource();
      source.buffer = clip;
      source.connect(output);
      source.onended = () => {
        source.disconnect();
        if (this.current === source) {
          this.current = undefined;
          music.gain.setTargetAtTime(1, context.currentTime, .16);
        }
      };
      music.gain.setTargetAtTime(.62, context.currentTime, .035);
      source.start();
      // Remember more than the last take for distinctive stories across rematches.
      const remember = pack === 'booth' ? Math.floor(takes.length / 2) : 1;
      this.recent.set(key, [choice, ...recent].slice(0, remember));
      this.current = source;
    } catch { /* Missing or undecodable commentary never interrupts a race. */ }
    finally { if (request === this.request) this.pending = false; }
  }
}
