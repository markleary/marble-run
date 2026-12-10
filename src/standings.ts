interface MarbleIdentity { name: string; color: string }
interface Score extends MarbleIdentity { wins: number; points: number }
const winPrefix = 'marble-run:win:v1:';
const finishPrefix = 'marble-run:finish:v1:';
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

export function finishPoints(index: number) {
  return [3, 2, 1][index] ?? 0;
}

export class Standings {
  private recorded = new Set<string>();
  // Only cache failed writes. A successful reset in another tab must stay cleared.
  private unsaved = {
    'all-time': new Map<string, MarbleIdentity[]>(),
    session: new Map<string, MarbleIdentity[]>(),
  };

  constructor(private colors: string[]) {}

  record(raceId: string, finish: MarbleIdentity[]) {
    if (this.recorded.has(raceId)) return;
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
  }

  reset(scope: StandingsScope) {
    this.unsaved[scope].clear();
    try {
      const storage = storageFor(scope);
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
        try {
          const value = JSON.parse(storage.getItem(key) ?? 'null');
          // Older versions recorded only first place.
          const order = legacy ? [value] : value;
          if (Array.isArray(order) && order.length > 0 && order.length <= 6 &&
              order.every(m => m && typeof m.name === 'string' && this.colors.includes(m.color))) {
            races.set(raceId, order);
          }
        } catch { /* Skip malformed records individually. */ }
      }
    } catch { /* Storage can be unavailable in private sessions. */ }
    const scores = new Map<string, Score>();
    for (const order of races.values()) {
      order.forEach(({ name, color }, index) => {
        const key = color + '/' + normalizedName(name).toLowerCase();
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
