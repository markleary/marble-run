import type { CheckpointFormat } from './checkpointRace';
import { checkpointCourseIds, courseIds, fieldSizes, type CourseId } from './courses/catalog';
import { hasCheckpoints } from './courses/checkpoints';
import { liveries } from './liveries';
import { finishPoints, normalizedName } from './standings';
import type { Racer } from './ui';

export interface Round {
  course: CourseId;
  format: CheckpointFormat;
}
export interface Cup {
  title: string;
  rounds: Round[];
}
export interface GrandPrix extends Cup {
  id: string;
  racers: Racer[];
  // One complete finish order (including cuts) per round. Always derive totals from these.
  results: string[][];
}

export const maxRounds = 16;
export const maxTitleLength = 32;

function cup(title: string, tracks: readonly CourseId[], format: CheckpointFormat = 'endurance'): Cup {
  return { title, rounds: tracks.map(course => ({ course, format })) };
}

export const presets: Cup[] = [
  cup('Sprint Cup', ['frostline', 'timber', 'wireworks', 'prism']),
  cup('Chaos Cup', ['breakfast', 'tilt', 'santa', 'cyber']),
  cup('Midnight Cup', ['orrery', 'afterglow', 'mail', 'cyber']),
  cup('Knockout Masters', checkpointCourseIds, 'knockout'),
  cup('World Championship', courseIds),
];

function fullOrder(racers: Racer[], order: unknown): order is string[] {
  return Array.isArray(order) && order.length === racers.length && racers.every(r => order.includes(r.id));
}

export function completeRound(gp: GrandPrix, roundIndex: number, order: string[]): GrandPrix {
  if (roundIndex !== gp.results.length || roundIndex >= gp.rounds.length || !fullOrder(gp.racers, order)) return gp;
  return { ...gp, results: [...gp.results, order.slice()] };
}

export function rankCup(gp: GrandPrix, projection?: string[]) {
  // Use exactly the same scoring and tie-break for the live table and the trophy.
  const { results } = projection ? completeRound(gp, gp.results.length, projection) : gp;
  const latest = results.at(-1) ?? [];
  return gp.racers.map(racer => {
    let points = 0, wins = 0;
    for (const order of results) {
      const place = order.indexOf(racer.id);
      points += finishPoints(place);
      if (place === 0) wins++;
    }
    return { racer, points, wins };
  }).sort((a, b) => b.points - a.points || b.wins - a.wins ||
    latest.indexOf(a.racer.id) - latest.indexOf(b.racer.id));
}

function readCup(data: Cup | null): Cup | undefined {
  if (typeof data?.title !== 'string' || !data.title.trim() || data.title.length > maxTitleLength ||
      !Array.isArray(data.rounds) || data.rounds.length < 2 || data.rounds.length > maxRounds) return;
  const rounds: Round[] = [];
  for (const round of data.rounds) {
    if (!courseIds.includes(round?.course) ||
        !(round.format === 'endurance' || (round.format === 'knockout' && hasCheckpoints(round.course)))) return;
    rounds.push({ course: round.course, format: round.format });
  }
  return { title: data.title.trim(), rounds };
}

export function parseCustomCup(value: string | null): Cup | undefined {
  try { return readCup(JSON.parse(value ?? 'null')); } catch { return; }
}

export function parseGrandPrix(value: string | null): GrandPrix | undefined {
  let data: GrandPrix;
  try { data = JSON.parse(value ?? 'null'); } catch { return; }
  const schedule = readCup(data);
  if (!schedule || typeof data.id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(data.id) ||
      !Array.isArray(data.racers) || !fieldSizes.includes(data.racers.length) ||
      !Array.isArray(data.results) || data.results.length > schedule.rounds.length) return;

  const racers: Racer[] = [];
  for (const racer of data.racers) {
    if (racer?.id !== 'marble-' + racers.length || typeof racer.name !== 'string' ||
        racer.name.length > 18 || !normalizedName(racer.name) || typeof racer.marked !== 'boolean' ||
        !Number.isInteger(racer.symbol) || !liveries[racer.symbol] || racer.color !== liveries[racer.symbol].color ||
        racers.some(r => r.symbol === racer.symbol || (r.marked && racer.marked))) return;
    const { id, name, color, symbol, marked } = racer;
    racers.push({ id, name: normalizedName(name), color, symbol, marked });
  }
  if (!data.results.every(order => fullOrder(racers, order))) return;
  return { ...schedule, id: data.id, racers, results: data.results };
}
