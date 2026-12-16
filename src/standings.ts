interface MarbleIdentity { name: string; color: string }
interface Score extends MarbleIdentity { wins: number; points: number }
export interface SessionForm { winner?: number; runnerUp?: number; streak: number }
const winPrefix = 'marble-run:win:v1:';
const finishPrefix = 'marble-run:finish:v1:';
const recentKey = 'marble-run:recent:v1';
const scopes = ['all-time', 'session'] as const;
export type StandingsScope = typeof scopes[number];

function storageFor(scope: StandingsScope) {
  return scope === 'all-time' ? localStorage : sessionStorage;
}

function raceKeys(storage: Storage, scope: StandingsScope) {
  return Object.keys(storage).filter(key =>
    key.startsWith(finishPrefix) || (scope === 'all-time' && key.startsWith(winPrefix)));
}

export function normalizedName(name: string) {
  return name.trim().replace(/\s+/g, ' ').slice(0, 18);
}

function identity({ name, color }: MarbleIdentity) {
  return color + '/' + normalizedName(name).toLowerCase();
}

export function finishPoints(index: number) {
  return [3, 2, 1][index] ?? 0;
}

export class Standings {
  private recorded = new Set<string>();
  // UUIDs and storage enumeration carry no finish order. Keep just the last
  // three race IDs, newest first, and read their actual results on reload.
  private recent: { id: string; order: MarbleIdentity[] }[] = [];
  // Only cache failed writes. A successful reset in another tab must stay cleared.
  private unsaved = {
    'all-time': new Map<string, MarbleIdentity[]>(),
    session: new Map<string, MarbleIdentity[]>(),
  };

  constructor(private colors: string[]) {
    try {
      const ids = JSON.parse(sessionStorage.getItem(recentKey) ?? '[]');
      if (!Array.isArray(ids) || ids.length > 3 || new Set(ids).size !== ids.length) return;
      for (const id of ids) {
        if (typeof id !== 'string') break;
        const order = this.readOrder(sessionStorage, finishPrefix + id);
        if (!order || order.length < 2 || new Set(order.map(m => m.color)).size !== order.length) break;
        this.recent.push({ id, order });
      }
    } catch { /* Start fresh when session storage is unavailable. */ }
  }

  private readOrder(storage: Storage, key: string): MarbleIdentity[] | undefined {
    try {
      const value = JSON.parse(storage.getItem(key) ?? 'null');
      const order = key.startsWith(winPrefix) ? [value] : value;
      if (Array.isArray(order) && order.length > 0 && order.length <= 6 &&
          order.every(m => m && typeof m.name === 'string' && this.colors.includes(m.color))) return order;
    } catch { /* Skip malformed records individually. */ }
  }

  sessionForm(field: readonly MarbleIdentity[]): SessionForm | undefined {
    if (!this.recent.length) return;
    const [winner, runnerUp] = this.recent[0].order;
    const returning = (racer: MarbleIdentity) => field.some(m => identity(m) === identity(racer))
      ? this.colors.indexOf(racer.color) : undefined;
    let streak = 0;
    for (const { order } of this.recent) {
      if (identity(order[0]) !== identity(winner)) break;
      streak++;
    }
    return { winner: returning(winner), runnerUp: returning(runnerUp), streak };
  }

  record(raceId: string, finish: MarbleIdentity[]) {
    if (this.recorded.has(raceId) || this.recent.some(r => r.id === raceId)) return;
    this.recorded.add(raceId);
    const order = finish.map(({ name, color }) => ({ name, color }));
    const value = JSON.stringify(order);
    for (const scope of scopes) {
      try {
        storageFor(scope).setItem(finishPrefix + raceId, value);
      } catch {
        this.unsaved[scope].set(raceId, order);
      }
    }
    this.recent.unshift({ id: raceId, order });
    this.recent.splice(3);
    try {
      sessionStorage.setItem(recentKey, JSON.stringify(this.recent.map(r => r.id)));
    } catch {
      // Don't leave an older winner marked as the most recent after a reload.
      try { sessionStorage.removeItem(recentKey); } catch { /* In-memory only. */ }
    }
  }

  reset(scope: StandingsScope) {
    this.unsaved[scope].clear();
    if (scope === 'session') this.recent = [];
    try {
      const storage = storageFor(scope);
      if (scope === 'session') storage.removeItem(recentKey);
      for (const key of raceKeys(storage, scope)) storage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }

  totals(scope: StandingsScope = 'all-time'): Score[] {
    const races = new Map(this.unsaved[scope]);
    try {
      const storage = storageFor(scope);
      for (const key of raceKeys(storage, scope)) {
        const legacy = key.startsWith(winPrefix);
        const raceId = key.slice((legacy ? winPrefix : finishPrefix).length);
        if (legacy && races.has(raceId)) continue;
        const order = this.readOrder(storage, key);
        if (order) races.set(raceId, order);
      }
    } catch { /* Storage can be unavailable in private sessions. */ }
    const scores = new Map<string, Score>();
    for (const order of races.values()) {
      order.forEach(({ name, color }, index) => {
        const key = identity({ name, color });
        const score = scores.get(key) ?? { name, color, points: 0, wins: 0 };
        score.points += finishPoints(index);
        if (index === 0) score.wins++;
        scores.set(key, score);
      });
    }
    return [...scores.values()].sort((a, b) =>
      b.points - a.points || b.wins - a.wins || a.name.localeCompare(b.name) || a.color.localeCompare(b.color));
  }
}
