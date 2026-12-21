import { hasCheckpoints } from './checkpoints';

// Mean time from release to the last finisher, seeds 1–100 at each field size (2–6).
// Checkpoint tracks use Endurance so the full field runs the entire course.
export const courses = {
  prism: {
    title: 'Prism Speedway',
    averageSeconds: 39.4,
    features: ['Rolling lanes', 'Rainbow hairpin', 'Timber merge'],
  },
  timber: {
    title: 'Timber Corkscrew',
    averageSeconds: 41.5,
    features: ['Open wooden helix', 'Trestle switchbacks', 'Seesaw bridge'],
  },
  wireworks: {
    title: 'Wireworks Drop',
    averageSeconds: 70.4,
    features: ['Twin routes', 'Three-seat lift', 'Wire banks', 'Moving bobbins'],
  },
  frostline: {
    title: 'Frostline Rally',
    averageSeconds: 33.5,
    features: ['Banked ice', 'Snowcap Slalom', 'Curling stones'],
  },
  orrery: {
    title: 'Midnight Orrery',
    averageSeconds: 58.8,
    features: ['Swinging pendulums', 'Ecliptic underpass', 'Comet jumps'],
  },
  tideglass: {
    title: 'Tideglass Conservatory',
    averageSeconds: 57.3,
    features: ['Sea-glass flume', 'Standing waves', 'Twin sluice'],
  },
  kepler: {
    title: 'Kepler Relay',
    averageSeconds: 69.4,
    features: ['Gravity dive', 'Vacuum transfer', 'Aurora glass flume'],
  },
  santa: {
    title: "Santa's Balls",
    averageSeconds: 76.5,
    features: ['Peppermint pinwheels', 'Pop-up parcels', 'Tannenbaum Turn'],
  },
  breakfast: {
    title: 'Breakfast of Champions',
    averageSeconds: 100.4,
    features: ['Toaster jumps', 'Eggbeaters', 'Cereal bowl', 'Spatula shortcut'],
  },
  tilt: {
    title: 'Tilt City',
    averageSeconds: 106.7,
    features: ['Pinball bumpers', 'Drop targets', 'Jackpot ramp', 'Twin flippers'],
  },
  mail: {
    title: 'Midnight Mail',
    averageSeconds: 105.3,
    features: ['Flying switch', 'Freight crossing', 'Express line', 'Knockout gates'],
  },
  cyber: {
    title: 'Cyberpunk City',
    averageSeconds: 110.6,
    features: ['Flying taxis', 'Pulse lanes', 'Crosswinds', 'Knockout gates'],
  },
  spectral: {
    title: 'Spectral Relay',
    averageSeconds: 157.6,
    features: ['2+ min', 'Vertical drop', 'Spinning fan', 'Magnetic fields', 'Knockout gates'],
  },
  crux: {
    title: 'Crux Mountain Masters',
    averageSeconds: 140.8,
    features: ['2+ min', 'Gap jumps', 'Blade slalom', 'Knockout gates'],
  },
  motorway: {
    title: 'Matchbox Motorway',
    averageSeconds: 115.6,
    features: ['Twin turbo jumps', 'Die-cast cross traffic', 'Knockout gates'],
  },
  afterglow: {
    title: 'Afterglow FM',
    averageSeconds: 75.2,
    features: ['60–90 sec Endurance', 'Crossfader pucks', 'Carrier spiral', 'Mono bridge', 'Knockout gates'],
  },
} as const;

export type CourseId = keyof typeof courses;
const byDuration = (Object.keys(courses) as CourseId[]).sort((a, b) => courses[a].averageSeconds - courses[b].averageSeconds);
export const standardCourseIds = byDuration.filter(id => !hasCheckpoints(id));
export const checkpointCourseIds = byDuration.filter(hasCheckpoints);
export const courseIds: readonly CourseId[] = [...standardCourseIds, ...checkpointCourseIds];
export const fieldSizes = [2, 3, 4, 5, 6];
