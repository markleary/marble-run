# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository. `AGENTS.md` is a symlink to this file, so other coding agents read the same instructions.

Read [ROADMAP.md](ROADMAP.md) for the playable course designs, camera coverage and acceptance criteria. Update it when a course changes status or a design decision changes its route, camera coverage or acceptance criteria.

## Commands

Use Node 24 and `npm ci`.

- `npm run dev`: Vite dev server on 127.0.0.1, using Vite's default port 5173 (or the next free port).
- `npm run build`: `tsc --noEmit` then `vite build`, producing the static site in `dist/`. There is no separate lint step; the type check is the gate.
- `npm run test:physics -- <heats> <firstSeed> <courseId>`: headless Rapier soak (`tools/soak.ts`). With no arguments it runs 100 seeded heats at each field size from two through six on every course. For a short reproduction use `npm run test:physics -- 1 23 frostline` (one seed starting at 23 on Frostline Rally). CI runs `npm run test:physics -- 4` after the build on every PR and push to `main`.
- `npm run test:overlaps -- <courseId>` checks the initial Three.js scenery for overlapping coplanar faces (`tools/check-overlaps.mjs`). CI runs `npm run test:overlaps` on every course in the catalog, including both formats for checkpoint courses. Shared edges pass. Overlapping, same-facing triangles with different depth-writing materials fail the check.
- `npm run test:browser` (`-- --mobile` for a phone viewport): Playwright playtest (`tools/playtest.mjs`). Run it after building. Install Chromium with `npx playwright install chromium` or point `MARBLE_CHROME` at an existing Chrome executable. Set `MARBLE_URL` to exercise an existing preview or the live site.
- `npm run track:generate`: rebuilds the versioned layouts (`src/courses/*-layout.json`) from their design seeds in `tools/generate-*.mjs`. Each generator can also be run alone with `node tools/generate-<course>.mjs`.
- `npm run audio:generate`: optional. Uses the local ElevenLabs key in `.env` to create missing effects and per-course instrumental loops under `public/audio/`; music generation uses FFmpeg to trim, crossfade and level the loops. The browser and CI only use the committed audio files.
- `npm run commentary:generate -- --dry-run` counts the new Viraj recordings and billable characters. `npm run commentary:generate` generates missing lines with ElevenLabs and FFmpeg, reusing existing recordings. Keep `ELEVENLABS_API_KEY` in the local `.env` or the manual generation workflow's repository secret.
- `npm run test:commentary` checks the recordings, section names and seeded race calls. After building, `npm run test:browser:commentary` checks the toggle, a stalled download, offline playback, mute and restart.

## Architecture

The game is a static Vite + TypeScript site: Rapier (WASM) runs the race, Three.js renders it, and plain DOM handles UI. `src/main.ts` owns the race state machine (setup, countdown, race, results), the fixed-step accumulator and the render loop.

**Course pipeline.** Each course flows through the same layers:

1. `tools/generate-<course>.mjs` uses a fixed seed to produce `src/courses/<course>-layout.json` (path runs with curvature, named sections, lane count, start/finish distances, course-specific parameters). Treat the JSON as generated output; change the generator and regenerate.
2. `src/courses/<course>.ts` (or the inline profile for Prism in `src/track.ts`) supplies a `Profile`: height as a function of arc length `s` and `lateral` offset, surface spans, dividers, deflectors and optional width or lateral shifts. Complex courses (Wireworks, Orrery, Crux, Spectral, Santa, Afterglow, Motorway) extend `CourseTrack` with extra samplers and collision meshes.
3. `buildCourse` in `src/courseGeometry.ts` integrates the path pieces and returns a `CourseTrack` whose `sample(s, lateral)` and `locate(x, z, hint, y)` are the single source of truth. Course sampling is shared by the collision mesh, visible raceway, progress tracking and camera direction.
4. `src/track.ts` maps each `CourseId` to its builder. `src/courses/catalog.ts` holds titles, features and `averageSeconds` (mean last-finisher time over seeds 1-100), which orders the track picker; checkpoint courses are listed last.

**Simulation** (`src/simulation.ts`). Keep Rapier timing and race rules in the simulation. `RaceSimulation` builds a Rapier world from `track.collisions` and `track.deflectors` with per-surface friction (`ice`, `wood`, `lacquer`, `wire`, `glass`, `alloy`), steps at `FIXED_DT = 1/60`, shuffles starting slots from a seeded PRNG and owns all race rules: progress, finish crossings (`raceTiming.ts`), stall and timeout failures, and checkpoint knockouts. Moving obstacles are kinematic bodies driven from the race clock by `*Drive.ts` modules (`frostlineDrive`, `orreryDrive`, `santaDrive`, `afterglowDrive`, `motorwayDrive`, `spectralFanDrive`, `checkpointRackDrive`) so a seed replays deterministically. Keep this module free of Three.js; it also runs in Node for the soak test.

**Checkpoint races.** Crux, Spectral, Afterglow and Motorway define entry stations in `src/courses/checkpoints.ts` (section name plus fraction and offset). `hasCheckpoints(id)` drives the Knockout/Endurance format choice, picker grouping, `checkpointRace.ts` rules, the shared rack geometry (`courses/checkpointRack.ts`), and the station scenery (`checkpointStations.ts`, `checkpointRejectChute.ts`).

**Rendering** (`src/broadcast.ts`). Let Three.js interpolate the physics poses for display: `RaceBroadcast` blends each marble between its previous and current simulation pose. It also owns the renderer, lighting, and a per-course `shots` table of camera coverage (fixed shots and follow shots, with separate framing for landscape and portrait). Course-specific visuals live in `<course>Scenery.ts` (plus helpers such as `santaVillage.ts`, `keplerSky.ts`), dispatched from `createCourseScenery` in `src/scenery.ts` and built with the batching and texture helpers in `src/sceneryKit.ts`.

**Verification tooling.** `tools/soak.ts` imports the real track builders and `RaceSimulation`, then runs per-course checks from `tools/check-*.ts` (Wireworks branch contacts, Prism banks, Frostline curling stones, Orrery crossing, jump airtime via `check-jumps.ts`, Kepler receiver, Spectral fan, Santa obstacles, Motorway boosters and moving cars, checkpoint knockouts). After changes to course geometry, inspect the starting-slot and winning-slot reports, the Wireworks and Tideglass branch reports, and the Orrery and Kepler jump airtimes. Kepler also reports the first finisher's time in each field size. Acceptance numbers in ROADMAP.md come from these reports; refresh them when geometry changes.

**Audio, storage and offline.** `src/sound.ts` mixes committed MP3s from `public/audio/` (per-course `music-<course>.mp3`, per-surface roll loops, gate, bell, contact). `src/standings.ts` keeps points in `localStorage`. The Vite build plugin in `vite.config.ts` writes `dist/sw.js` from `tools/offline-worker.js` with a hashed asset list so the PWA works offline.

**Deployment.** GitHub Actions (`.github/workflows/pages.yml`) builds and deploys the default branch to GitHub Pages. Keep asset URLs compatible with the repository subpath; `base: './'` in `vite.config.ts` handles this for bundled assets.

## Adding or changing a course

A new course needs a generator in `tools/` and the `track:generate` script, a layout JSON and builder in `src/courses/`, the `builders` map in `src/track.ts`, `courses` in `catalog.ts`, a `shots` entry in `broadcast.ts`, scenery wired into `scenery.ts`, a music loop in `public/audio/`, track-specific Viraj commentary, a row in README.md, and a section plus status row in ROADMAP.md with acceptance criteria backed by soak results.

**Generate Viraj commentary for every new course.** Keep the recordings in sync when sections or obstacles change.

1. Add the course ID to `courseCalls` in `tools/course-commentary.mjs`. Use exact section names from the generated layout. Pick distinctive landmarks spaced along the route and write at least two unique, short, complete lines per chosen section. Each line should be true when the leader enters, regardless of field size, starting order or format.
2. For a new obstacle type, register its colliders with the simulation and add matching hit lines in `tools/commentary-lines.mjs`. Only call impacts confirmed by the physics simulation. Use the official colors from `src/liveries.ts` for all racer references.
3. Run the dry run above and check that only new or changed lines need recording. Run `npm run commentary:generate`, then commit the changed `public/viraj/*.bin` packs and `src/viraj.json` together. The browser plays these files locally.
4. Run `npm run test:commentary` and `node tools/check-commentary.mjs --audio`. Play the new track with Commentary enabled and listen for landmark timing, pronunciation and correct colors with a shuffled grid. Check both formats on checkpoint tracks.

**Prevent surface flicker (z-fighting).** When designing or changing a track, make adjacent surfaces meet at shared edges. Trim the underlying geometry where curbs, checkpoint belts or signs replace it. Paint flush markings into the surface texture or give raised details real clearance, including across banked turns.

Run `npm run test:overlaps -- <courseId>` and use the reported material colors and world coordinates to locate and fix each overlap. Then watch the camera move past the affected areas in desktop and portrait playtests. Check transparent guards, moving obstacles and camera cuts by eye because the static scan can miss flicker there.

For each new checkpoint track, test the leg after the last simultaneous Knockout release. Run `npm run test:physics -- 100 1 <courseId>` and inspect `finalRack` for each field size from three to six. Two-entrant races bypass the rack. At most 5% of the final pairs should have a gap below 0.01 seconds, and the median gap should exceed 0.15 seconds. Check how often the finish clocks match. Each final pad should win at least 35 of the 100 heats at every field size. Count by qualifying pad at the last rack, since starting-grid wins can hide a one-sided final. If the pair repeatedly rolls to the stripe side by side, give them room to race through a bend, obstacle or speed change downstream of the launch belt.
