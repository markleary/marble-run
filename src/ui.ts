import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './style.css';
import { colorDot, escapeText, icon } from './uiKit';
import { completeRound, parseGrandPrix, rankCup, type Cup, type GrandPrix, type Round } from './grandPrix';
import { cupPicker, cupResults, cupTicker, resumeButton } from './grandPrixUI';
import type { RaceAward } from './awards';
import type { Highlight } from './highlights';
import { createReplayUI } from './replayUI';
import type { GrandPrixCall } from './commentary';
import { setupInstall } from './install';
import { liveries } from './liveries';
import { checkpointCourseIds, courseIds, courses, fieldSizes, standardCourseIds } from './courses/catalog';
import type { CourseId } from './courses/catalog';
import { checkpointCount } from './courses/checkpoints';
import type { CheckpointFormat, RaceCheckpoint } from './checkpointRace';
import { spectralGateColors } from './courses/spectralCheckpoints';
import { Standings, finishPoints, normalizedName, type StandingsScope } from './standings';

export interface Racer {
  id: string;
  name: string;
  color: string;
  symbol: number;
  marked: boolean;
}

export interface RaceRow {
  id: string;
  finishTime?: number | null;
  cutAt?: number;
}

export interface UIActions {
  onStart: (racers: Racer[], round: Round) => void;
  onSetup: () => void;
  onSound: (enabled: boolean) => void;
  onCommentary: (enabled: boolean) => void;
  onPreview: (racers: Racer[], course: CourseId) => void;
  onWatchHighlights: () => void;
  onReplayAction: (action: 'pause' | 'previous' | 'next' | 'exit' | number) => void;
}

function bindFullscreen(button: HTMLButtonElement, status: HTMLElement) {
  const doc = document as Document & {
    webkitFullscreenEnabled?: boolean;
    webkitFullscreenElement?: Element;
    webkitExitFullscreen?: () => void | Promise<void>;
  };
  const root = doc.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void | Promise<void> };
  const standard = doc.fullscreenEnabled && typeof root.requestFullscreen === 'function' && typeof doc.exitFullscreen === 'function';
  const webkit = doc.webkitFullscreenEnabled && typeof root.webkitRequestFullscreen === 'function' && typeof doc.webkitExitFullscreen === 'function';
  if (!standard && !webkit) return;

  const enter = standard ? root.requestFullscreen.bind(root) : root.webkitRequestFullscreen!.bind(root);
  const exit = standard ? doc.exitFullscreen.bind(doc) : doc.webkitExitFullscreen!.bind(doc);
  const active = () => Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
  function sync() {
    const full = active();
    button.innerHTML = icon(full ? 'collapse' : 'expand');
    button.title = full ? 'Exit full screen' : 'Enter full screen';
    button.setAttribute('aria-label', button.title);
  }
  doc.addEventListener(standard ? 'fullscreenchange' : 'webkitfullscreenchange', sync);
  button.addEventListener('click', async () => {
    try {
      if (active()) await exit();
      else await enter();
    } catch {
      status.textContent = 'The browser could not change full screen mode.';
    }
  });
  sync();
  button.hidden = false;
}

function readSetting(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function writeSetting(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* A private session can still race. */ }
}

const setupKey = 'marble-run:setup:v2';
const grandPrixKey = 'marble-run:grand-prix:v1';
function newId() {
  return globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
}
const soundKey = 'marble-run:sound:v1';
const commentaryKey = 'marble-run:commentary:v1';
interface Entry { name: string; livery: number }
interface Setup { course: CourseId; format: CheckpointFormat; count: number; entries: Entry[]; marker: number | null }

function readSetup(): Setup {
  function read(key: string) {
    try { return JSON.parse(readSetting(key) ?? 'null'); } catch { return null; }
  }
  const current = read(setupKey);
  const hasRoster = Array.isArray(current?.entries);
  const saved = hasRoster ? current : read('marble-run:setup:v1');
  // The first release stored one favorite and filled the other slots in this order.
  const favorite: number = !hasRoster && Number.isInteger(saved?.livery) && liveries[saved.livery] ? saved.livery : 0;
  const available = [favorite, ...[3, 2, 1, 4, 5, 0].filter(color => color !== favorite)];
  const entries = Array.from({ length: liveries.length }, (_, slot) => {
    const entry = hasRoster ? saved.entries[slot] : slot === 0 ? saved : null;
    const preferred = available.indexOf(entry?.livery);
    const [livery] = available.splice(preferred >= 0 ? preferred : 0, 1);
    return { livery, name: typeof entry?.name === 'string' ? normalizedName(entry.name) : liveries[livery].name };
  });
  return {
    course: courseIds.includes(saved?.course) ? saved.course : 'prism',
    format: saved?.format === 'endurance' ? 'endurance' : 'knockout',
    count: fieldSizes.includes(saved?.count) ? saved.count : 4,
    entries,
    marker: hasRoster && saved.marker === null ? null : Number.isInteger(saved?.marker) && entries[saved.marker] ? saved.marker : 0,
  };
}

function clock(seconds: number) {
  const value = Math.max(0, Math.floor(seconds * 100));
  const minutes = Math.floor(value / 6000);
  return minutes + ':' + String(Math.floor(value / 100) % 60).padStart(2, '0') + '.' + String(value % 100).padStart(2, '0');
}

function courseButton(id: CourseId) {
  const { title, averageSeconds } = courses[id];
  const timing = checkpointCourseIds.includes(id) ? 'Average Endurance time' : 'Average race time';
  return `<button type="button" data-course="${id}" aria-description="${timing} ${Math.round(averageSeconds)} seconds"><span aria-hidden="true" class="track-stripes"></span>${title}</button>`;
}

export function createUI(container: HTMLElement, actions: UIActions) {
  const config = readSetup();
  let sound = readSetting(soundKey) !== 'off';
  let commentary = readSetting(commentaryKey) === 'on';
  let ready = false;
  let racers: Racer[] = [];
  let raceId = '';
  let preview = config.course;
  let selectedCup: Cup | undefined;
  let savedValue = readSetting(grandPrixKey);
  let saved = parseGrandPrix(savedValue);
  let gp: GrandPrix | undefined;
  let cupCall: GrandPrixCall | undefined;
  let currentRound: Round = config;
  let lastOrder = '';
  let lastClock = '';
  let lastChase = '';
  let view: 'setup' | 'countdown' | 'race' | 'results' | 'failure' | 'replay' = 'setup';
  const standings = new Standings(liveries.map(livery => livery.color));

  container.innerHTML = `
    <header class="masthead">
      <div class="brand" aria-label="Marble Run"><span class="brand-mark" aria-hidden="true"><i></i></span><span>Marble<span class="brand-run">Run</span></span></div>
      <div class="top-actions">
        <button type="button" class="top-button restart-button" aria-label="Restart race" hidden>${icon('replay')}<span>Restart</span></button>
        <button type="button" class="top-button standings-button" aria-label="Standings">${icon('trophy')}<span>Standings</span></button>
        <button type="button" class="top-button fullscreen-button" hidden></button>
        <button type="button" class="top-button commentary-button" aria-label="Commentary by Viraj"></button>
        <button type="button" class="top-button sound-button"></button>
      </div>
    </header>
    <div class="preview-caption">
      <span class="preview-label"><i aria-hidden="true"></i> Track preview</span>
      <div class="course-title"></div>
      <div class="course-features"></div>
    </div>
    <main class="side-panel"></main>
    <section class="race-hud" aria-label="Live standings" hidden>
      <div class="hud-title"><span class="on-air"><i></i><span role="status">Racing</span></span><time class="race-clock">0:00.00</time>
        <button class="order-toggle" type="button" aria-label="Full running order" aria-controls="running-order" aria-expanded="false">${icon('chevron')}</button>
      </div>
      <ol class="running-order" id="running-order"></ol>
      <div class="gp-ticker" hidden></div>
      <div class="checkpoint-steps" aria-hidden="true" hidden></div>
      <div class="checkpoint-status" role="status" hidden></div>
    </section>
    <div class="chase-camera" role="img" hidden>
      <div class="chase-strip"><span class="chase-live">Live</span>Chase cam<span class="chase-racers"></span></div>
    </div>
    <div class="countdown-overlay" role="status" aria-live="assertive" hidden><span class="countdown-value"></span></div>
    <div class="sr-only status-announcement" role="status"></div>
    <dialog class="standings-dialog" aria-labelledby="standings-title">
      <div class="dialog-heading"><h2 id="standings-title">Standings</h2><button class="icon-button close-dialog" aria-label="Close standings">${icon('close')}</button></div>
      <div class="standings-choices" role="group" aria-label="Standings period">
        <button type="button" data-scope="all-time">All-time</button>
        <button type="button" data-scope="session">Session</button>
      </div>
      <p class="scoring-rule">All tracks · 1st +3 pts · 2nd +2 pts · 3rd +1 pt</p>
      <div class="standings-content"></div>
      <div class="standings-footer">
        <p class="race-count" role="status"></p>
        <button type="button" class="reset-standings">${icon('replay')}<span></span></button>
      </div>
      <p class="reset-error" role="alert" hidden>Browser storage is unavailable. Some saved scores may remain.</p>
    </dialog>
    <dialog class="reset-dialog" aria-labelledby="reset-title" aria-describedby="reset-description">
      <h2 id="reset-title"></h2>
      <p id="reset-description"></p>
      <div class="reset-actions">
        <button type="button" class="secondary-button" autofocus>Cancel</button>
        <button type="button" class="primary-button"></button>
      </div>
    </dialog>
    <dialog class="install-dialog" id="install-help" aria-labelledby="install-title">
      <h2 id="install-title">Install Marble Run</h2><p></p>
      <form method="dialog"><button type="submit" class="secondary-button">Done</button></form>
    </dialog>
    <dialog class="reset-dialog gp-confirm" aria-labelledby="replace-title">
      <h2 id="replace-title">Replace saved Grand Prix?</h2>
      <p></p>
      <form method="dialog" class="reset-actions"><button class="secondary-button" autofocus>Cancel</button>
        <button class="primary-button" value="replace">Replace</button></form>
    </dialog>`;

  function element<T extends Element>(selector: string): T { return container.querySelector<T>(selector)!; }
  const panel = element<HTMLElement>('.side-panel');
  const hud = element<HTMLElement>('.race-hud');
  const chaseFrame = element<HTMLElement>('.chase-camera');
  const chaseRacers = element<HTMLElement>('.chase-racers');
  const runningOrder = element<HTMLOListElement>('.running-order');
  const ticker = element<HTMLElement>('.gp-ticker');
  const replace = element<HTMLDialogElement>('.gp-confirm');
  const time = element<HTMLElement>('.race-clock');
  const broadcastStatus = element<HTMLElement>('.on-air span');
  const checkpointStatus = element<HTMLElement>('.checkpoint-status');
  const checkpointSteps = element<HTMLElement>('.checkpoint-steps');
  const countdown = element<HTMLElement>('.countdown-overlay');
  const countdownValue = element<HTMLElement>('.countdown-value');
  const soundButton = element<HTMLButtonElement>('.sound-button');
  const commentaryButton = element<HTMLButtonElement>('.commentary-button');
  const standingsButton = element<HTMLButtonElement>('.standings-button');
  const restartButton = element<HTMLButtonElement>('.restart-button');
  const orderToggle = element<HTMLButtonElement>('.order-toggle');
  const dialog = element<HTMLDialogElement>('.standings-dialog');
  const status = element<HTMLElement>('.status-announcement');
  const installButton = document.createElement('button');
  installButton.id = 'install-app';
  installButton.type = 'button';
  installButton.hidden = true;
  installButton.innerHTML = icon('download') + 'Install game';
  bindFullscreen(element<HTMLButtonElement>('.fullscreen-button'), status);
  const replay = createReplayUI(container, actions);

  function previewRacers() {
    return config.entries.slice(0, config.count).map((entry, slot) => {
      const livery = liveries[entry.livery];
      return { id: 'marble-' + slot, name: normalizedName(entry.name) || livery.name, color: livery.color, symbol: entry.livery, marked: slot === config.marker };
    });
  }

  function setView(next: typeof view) {
    view = next;
    document.body.dataset.view = next;
    const live = next === 'race' || next === 'countdown';
    panel.hidden = live || next === 'replay';
    element<HTMLElement>('.preview-caption').hidden = next !== 'setup';
    standingsButton.hidden = panel.hidden;
    restartButton.hidden = !live;
    hud.hidden = !live;
    if (next !== 'race') showChase([]);
    countdown.hidden = next !== 'countdown';
    if (!panel.hidden) panel.scrollTop = 0;
    window.scrollTo(0, 0);
  }

  // Keep the completed round, expanded splits and scroll position intact between viewings.
  let resultsScroll = 0;
  let panelScroll = 0;
  function showReplay(index: number) {
    if (view !== 'replay') {
      resultsScroll = window.scrollY;
      panelScroll = panel.scrollTop;
      setView('replay');
    }
    replay.showReplay(index);
  }

  function hideReplay() {
    replay.hideReplay();
    setView('results');
    panel.scrollTop = panelScroll;
    window.scrollTo(0, resultsScroll);
    element<HTMLButtonElement>('.watch-highlights').focus({ preventScroll: true });
  }

  function updateSound() {
    soundButton.innerHTML = icon(sound ? 'sound' : 'mute');
    soundButton.setAttribute('aria-label', sound ? 'Mute sound' : 'Enable sound');
    soundButton.title = sound ? 'Mute sound' : 'Enable sound';
    commentaryButton.innerHTML = icon(commentary ? 'commentary' : 'commentaryOff') + '<span>Commentary</span>';
    commentaryButton.setAttribute('aria-pressed', String(commentary));
    commentaryButton.title = (commentary ? 'Turn off' : 'Turn on') + ' commentary by Viraj' + (sound ? '' : ' (sound muted)');
  }

  let scope: StandingsScope = 'all-time';
  const scopeButtons = dialog.querySelectorAll<HTMLButtonElement>('[data-scope]');
  const standingsContent = element<HTMLElement>('.standings-content');
  const resetButton = element<HTMLButtonElement>('.reset-standings');
  const resetDialog = element<HTMLDialogElement>('.reset-dialog');
  const confirmReset = element<HTMLButtonElement>('.reset-actions .primary-button');
  const resetError = element<HTMLElement>('.reset-error');

  function renderStandings() {
    const scores = standings.totals(scope);
    const races = scores.reduce((total, score) => total + score.wins, 0);
    const location = scope === 'all-time' ? 'this browser' : 'this tab';
    scopeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.scope === scope)));
    element<HTMLElement>('.race-count').textContent = races + (races === 1 ? ' race in ' : ' races in ') + location;
    element<HTMLElement>('.reset-standings span').textContent = 'Reset ' + scope;
    resetButton.disabled = !scores.length;
    resetError.hidden = true;
    standingsContent.innerHTML = scores.length
      ? '<table class="scores" aria-label="' + scope + ' standings"><thead><tr><th>Marble</th><th>Wins</th><th>Points</th></tr></thead><tbody>' +
        scores.map(m => '<tr><th scope="row"><span>' + colorDot(m.color) + escapeText(m.name) + '</span></th><td>' + m.wins + '</td><td><strong>' + m.points + '</strong></td></tr>').join('') +
        '</tbody></table>'
      : '<div class="standings-empty">' + icon('trophy') + '<strong>No races yet</strong><p>Finish a race to start the standings.</p></div>';
    standingsContent.scrollTop = 0;
  }

  standingsButton.addEventListener('click', () => {
    dialog.showModal();
    renderStandings();
  });
  scopeButtons.forEach(button => button.addEventListener('click', () => {
    scope = button.dataset.scope as StandingsScope;
    renderStandings();
  }));
  resetButton.addEventListener('click', () => {
    element<HTMLElement>('#reset-title').textContent = 'Reset ' + scope + ' standings?';
    element<HTMLElement>('#reset-description').textContent = scope === 'all-time'
      ? 'This permanently clears all points and wins saved in this browser. Session standings will stay the same.'
      : 'This clears all points and wins for this tab. All-time standings will stay the same.';
    confirmReset.textContent = 'Reset ' + scope;
    resetDialog.showModal();
  });
  element<HTMLButtonElement>('.reset-actions .secondary-button').addEventListener('click', () => resetDialog.close());
  confirmReset.addEventListener('click', () => {
    const cleared = standings.reset(scope);
    resetDialog.close();
    renderStandings();
    resetError.hidden = cleared;
    element<HTMLButtonElement>('.standings-choices [aria-pressed=true]').focus();
  });

  function labelCourse(course: CourseId) {
    const selected = courses[course];
    document.title = selected.title + ' · Marble Run';
    document.querySelector('#scene')?.setAttribute('aria-label', 'Three-dimensional view of ' + selected.title);
  }

  function selectCourse(course: CourseId) {
    preview = course;
    if (!selectedCup) config.course = course;
    labelCourse(course);
    const selected = courses[course];
    element<HTMLElement>('.course-title').textContent = selected.title;
    element<HTMLElement>('.course-features').innerHTML = selected.features.join(' <b>·</b> ');
    panel.querySelectorAll<HTMLButtonElement>('[data-course]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.course === course));
    });
    syncSetup();
  }

  function syncSetup() {
    writeSetting(setupKey, JSON.stringify(config));
    const field = previewRacers();
    const format = element<HTMLFieldSetElement>('.checkpoint-format');
    const gateCount = checkpointCount(config.course);
    format.hidden = !!selectedCup || gateCount === 0;
    if (!format.hidden) {
      format.querySelectorAll<HTMLButtonElement>('[data-format]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.format === config.format));
      });
      const cutCount = Math.min(config.count - 2, gateCount);
      const rule = config.format === 'endurance' ? 'Gates stay open. All marbles race to the finish.'
        : cutCount === 0 ? 'Two finalists race straight to the finish.'
        : (cutCount === 1 ? 'One cut at CP ' + gateCount + '.' : 'Cuts at CP ' + (gateCount - cutCount + 1) + '–' + gateCount + '.') + ' Last across the CUT stripe at the funnel exit is out. Qualifiers restart together.';
      format.querySelector('p')!.textContent = rule;
    }
    panel.querySelectorAll<HTMLButtonElement>('[data-count]').forEach((button) => button.setAttribute('aria-pressed', String(Number(button.dataset.count) === config.count)));
    panel.querySelectorAll<HTMLLIElement>('.entrant-row').forEach((row, slot) => {
      row.hidden = slot >= config.count;
      const entry = config.entries[slot];
      const livery = liveries[entry.livery];
      row.style.setProperty('--livery', livery.color);
      row.querySelector('select')!.value = String(entry.livery);
      row.querySelector('input')!.placeholder = livery.name;
    });
    const marker = element<HTMLSelectElement>('.marker-setting select');
    marker.replaceChildren(new Option('None', 'none'), ...field.map((racer, slot) => new Option('Player ' + (slot + 1) + ' · ' + racer.name, String(slot))));
    marker.value = config.marker !== null && config.marker < config.count ? String(config.marker) : 'none';
    actions.onPreview(field, preview);
  }

  // Keep an in-memory cup when storage is blocked, and never silently replace
  // progress made in a different tab while a race or confirmation was open.
  function refreshProgress() {
    const value = readSetting(grandPrixKey);
    if (value === savedValue) return false;
    savedValue = value;
    saved = parseGrandPrix(value);
    return true;
  }

  function saveProgress(cup: GrandPrix) {
    saved = cup;
    try {
      const value = JSON.stringify(cup);
      localStorage.setItem(grandPrixKey, value);
      savedValue = value;
      return true;
    } catch { return false; }
  }

  function beginCup({ title, rounds }: Cup, field: Racer[]) {
    gp = { title, rounds, id: newId(), racers: field, results: [] };
    saveProgress(gp);
    race();
  }

  function race() {
    racers = gp?.racers ?? previewRacers();
    currentRound = gp ? gp.rounds[gp.results.length] : config;
    raceId = gp ? gp.id + '-' + gp.results.length : newId();
    labelCourse(currentRound.course);
    ticker.hidden = !gp;
    cupCall = undefined;
    lastOrder = '';
    lastClock = '';
    status.textContent = '';
    if (dialog.open) dialog.close();
    actions.onStart(racers.map((racer) => ({ ...racer })), currentRound);
  }

  function start() {
    if (!ready) return;
    if (gp && refreshProgress()) return changedElsewhere();
    if (gp && gp.results.length === gp.rounds.length) beginCup(gp, gp.racers);
    else race();
  }

  function changedElsewhere() {
    showSetup();
    actions.onSetup();
    element('.panel-title').insertAdjacentHTML('afterend',
      '<p class="swap-hint" role="alert">Another tab changed the saved Grand Prix. Its results have been kept.</p>');
  }

  function showSetup() {
    gp = undefined;
    selectedCup = undefined;
    refreshProgress();
    setView('setup');
    panel.innerHTML = `
      <form class="setup-form">
        <div class="panel-title"><h1>Race setup</h1><span class="checker" aria-hidden="true"></span></div>
        ${resumeButton(saved)}
        <div class="gp-setup"></div>
        <fieldset class="track-picker"><legend>Track</legend>
          <div class="track-options">${standardCourseIds.map(courseButton).join('')}</div>
          <div class="checkpoint-track-label" id="checkpoint-track-label">Checkpoint tracks</div>
          <div class="track-options" role="group" aria-labelledby="checkpoint-track-label">${checkpointCourseIds.map(courseButton).join('')}</div>
        </fieldset>
        <fieldset class="field-size"><legend>Marbles</legend><div class="count-choices" aria-label="Number of marbles">
          ${fieldSizes.map((n) => '<button type="button" data-count="' + n + '" aria-label="' + n + ' marbles"><b>' + n + '</b></button>').join('')}
        </div></fieldset>
        <fieldset class="checkpoint-format" hidden><legend>Race format</legend><div class="format-choices">
          <button type="button" data-format="knockout">Knockout</button>
          <button type="button" data-format="endurance">Endurance</button>
        </div><p class="swap-hint"></p></fieldset>
        <fieldset class="roster-editor"><legend>Starting field</legend>
          <ol class="entrant-list">${config.entries.map((entry, slot) => `
            <li class="entrant-row">
              <label class="entrant-name"><span>Player ${slot + 1}</span>
                <input type="text" aria-label="Player ${slot + 1} name" value="${escapeText(entry.name)}" maxlength="18" autocomplete="off" spellcheck="false" enterkeyhint="done">
              </label>
              <label class="entrant-color"><span>Color</span><span class="color-select"><i aria-hidden="true"></i>
                <select aria-label="Player ${slot + 1} color">${liveries.map((livery, i) => '<option value="' + i + '">' + livery.label + '</option>').join('')}</select>
              </span></label>
            </li>`).join('')}</ol>
          <p class="swap-hint">Picking a color another player has swaps your colors.</p>
        </fieldset>
        <label class="marker-setting"><span>Race marker</span><select aria-label="Race marker"></select></label>
        <div class="panel-bottom"><button type="submit" class="primary-button start-button">${icon('flag')}<span>Start race</span>${icon('arrow')}</button></div>
      </form>`;
    element('.panel-title').append(installButton);
    const launch = element<HTMLButtonElement>('.start-button');
    const resume = panel.querySelector<HTMLButtonElement>('.gp-resume');
    if (resume) resume.onclick = () => { gp = saved; start(); };
    const chosenCup = cupPicker(element('.gp-setup'), (cup, course) => {
      selectedCup = cup;
      element<HTMLElement>('.track-picker').hidden = !!cup;
      launch.querySelector('span')!.textContent = cup ? 'Start Grand Prix' : 'Start race';
      setReady(ready);
      selectCourse(course ?? config.course);
    });
    setReady(ready);
    panel.querySelectorAll<HTMLButtonElement>('.track-picker [data-course]').forEach(button => {
      button.addEventListener('click', () => selectCourse(button.dataset.course as CourseId));
    });
    panel.querySelectorAll<HTMLButtonElement>('[data-count]').forEach((button) => button.addEventListener('click', () => { config.count = Number(button.dataset.count); syncSetup(); }));
    panel.querySelectorAll<HTMLButtonElement>('[data-format]').forEach(button => button.addEventListener('click', () => {
      config.format = button.dataset.format as CheckpointFormat;
      syncSetup();
    }));
    panel.querySelectorAll<HTMLLIElement>('.entrant-row').forEach((row, slot) => {
      const input = row.querySelector('input')!;
      const select = row.querySelector('select')!;
      const entry = config.entries[slot];
      input.addEventListener('input', () => { entry.name = input.value; syncSetup(); });
      input.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || event.isComposing || !matchMedia('(pointer: coarse)').matches) return;
        event.preventDefault();
        input.blur();
      });
      select.addEventListener('change', () => {
        const next = Number(select.value);
        const other = config.entries.find(candidate => candidate.livery === next);
        if (other) other.livery = entry.livery;
        entry.livery = next;
        syncSetup();
      });
    });
    const marker = element<HTMLSelectElement>('.marker-setting select');
    marker.addEventListener('change', () => {
      config.marker = marker.value === 'none' ? null : Number(marker.value);
      syncSetup();
    });
    function launchCup() {
      const cup = chosenCup();
      if (cup) beginCup(cup, previewRacers());
    }
    replace.onclose = () => {
      if (replace.returnValue !== 'replace') return;
      if (refreshProgress()) return changedElsewhere();
      launchCup();
    };
    element<HTMLFormElement>('.setup-form').addEventListener('submit', event => {
      event.preventDefault();
      if (launch.disabled) return;
      if (!selectedCup) return start();
      if (refreshProgress()) return changedElsewhere();
      if (saved && saved.results.length < saved.rounds.length) {
        replace.querySelector('p')!.textContent = 'Starting a new cup will replace ' + saved.title + '. Completed races stay in your standings.';
        replace.returnValue = '';
        replace.showModal();
      } else launchCup();
    });
    selectCourse(config.course);
  }

  function updateCheckpoint(seconds: number, gates?: readonly RaceCheckpoint[]) {
    const showSectors = currentRound.course === 'spectral';
    const knockout = currentRound.format === 'knockout';
    checkpointStatus.hidden = !gates;
    checkpointSteps.hidden = !gates || !showSectors;
    if (!gates) return;
    if (showSectors) {
      const cleared = gates.filter(gate => gate.arrivals.length > 0).length;
      if (checkpointSteps.dataset.cleared !== String(cleared)) {
        checkpointSteps.dataset.cleared = String(cleared);
        checkpointSteps.innerHTML = gates.map((gate, i) => `<span class="${i < cleared ? 'cleared' : ''}" style="--signal:${spectralGateColors[i]}">${gate.number}</span>`).join('');
      }
    }
    const next = gates.find(gate => gate.arrivals.length < (showSectors && !gate.cut ? 1 : gate.field));
    const loading = gates.find(gate => gate.phase === 'loading');
    const released = gates.find(gate => gate.releasedAt !== null && seconds - gate.releasedAt < 3);
    const split = gates.find(gate => !gate.cut && gate.arrivals[0] && seconds - gate.arrivals[0].time < (showSectors ? 5 : 3));
    let message = 'Final stretch';
    if (loading) {
      const last = loading.arrivals[loading.field - 1];
      message = loading.name + ' · ' + (last ? racers[last.id].name + ' out'
        : loading.arrivals.length + '/' + (loading.field - 1) + ' qualified');
    } else if (released) {
      message = released.name + ' · ' + (released.field - 1) + ' released · ' + racers[released.arrivals[released.field - 1].id].name + ' out';
    } else if (split) {
      message = split.name + (knockout ? ' · Timing split' : '') + ' · ' + racers[split.arrivals[0].id].name
        + (showSectors ? ' · ' + clock(split.arrivals[0].time) : ' leads');
    } else if (next) {
      if (next.cut) message = next.name + ' · ' + (next.field - 1) + ' places';
      else if (knockout) message = next.name + ' · Timing split';
      else message = showSectors ? 'Checkpoint ' + next.number + ' of ' + gates.length + ' ahead' : next.name + ' · Open gate';
    }
    if (knockout && (next || split)) {
      const firstCut = gates.find(gate => gate.cut);
      if (!firstCut) message += '\nNo eliminations';
      else if (firstCut.phase === 'ready') message += '\nFirst elimination at ' + firstCut.name;
    }
    if (checkpointStatus.textContent !== message) checkpointStatus.textContent = message;
  }

  function updateRace(seconds: number, ordered: RaceRow[], gates?: readonly RaceCheckpoint[]) {
    updateCheckpoint(seconds, gates);
    const formatted = clock(seconds);
    if (lastClock !== formatted) { time.textContent = formatted; lastClock = formatted; }
    const order = ordered.map((entry) => entry.id + '/' + (entry.finishTime ?? '') + '/' + (entry.cutAt ?? '')).join('|');
    if (order === lastOrder) return;
    lastOrder = order;
    if (gp) {
      const { markup, call } = cupTicker(gp, ordered.map(row => row.id), view === 'race');
      ticker.innerHTML = markup;
      cupCall = call;
    }
    runningOrder.innerHTML = ordered.map((entry, index) => {
      const racer = racers.find((r) => r.id === entry.id);
      if (!racer) return '';
      const badge = entry.cutAt ? '<small class="cut-badge">Out</small>' : entry.finishTime != null ? icon('flag') : '';
      return '<li' + (entry.cutAt ? ' class="cut-row"' : '') + (racer.marked ? ' data-marked' : '') + '><b>' + (index + 1) + '</b>' + colorDot(racer.color) + '<span>' + escapeText(racer.name) + '</span><span class="order-badges">' + (racer.marked ? '<small>Marked</small>' : '') + badge + '</span></li>';
    }).join('');
  }

  function showCountdown(n: number) {
    if (view !== 'countdown') {
      setView('countdown');
      broadcastStatus.textContent = 'On grid';
      updateRace(0, racers);
    }
    const value = n > 0 ? String(n) : 'Go!';
    if (countdownValue.textContent !== value) countdownValue.textContent = value;
  }

  function showChase(ids: readonly number[]) {
    const key = ids.join(',');
    if (lastChase === key) return;
    lastChase = key;
    chaseFrame.hidden = !ids.length;
    if (!ids.length) return;
    chaseFrame.setAttribute('aria-label', 'Chase camera following ' + ids.map(id => racers[id].name).join(', '));
    chaseRacers.innerHTML = ids.map(id => colorDot(racers[id].color)).join('');
  }

  function setSlowMotion(active: boolean) {
    broadcastStatus.textContent = active ? 'Slow-mo' : 'Racing';
  }

  function showRace() {
    setView('race');
    lastOrder = '';
    setSlowMotion(false);
    status.textContent = 'Race started.';
  }

  function bindResultsActions() {
    element<HTMLButtonElement>('.rematch-button').addEventListener('click', start);
    element<HTMLButtonElement>('.setup-button').addEventListener('click', () => { showSetup(); actions.onSetup(); });
  }

  function resultActions() {
    return '<div class="panel-bottom"><button class="primary-button rematch-button">' + icon('replay') + '<span>Race again</span>' + icon('arrow') + '</button><button class="secondary-button setup-button">Change setup</button></div>';
  }

  function raceAwards(awards: readonly RaceAward[], round?: number) {
    if (!awards.length) return '';
    const label = round ? 'Round ' + round : 'Race';
    return `<section class="race-awards"><h2 class="small-label">${label} awards</h2>
      <ul>${awards.map(({ kind, id, title, detail }) => {
        const racer = racers[id];
        return `<li class="race-award" data-kind="${kind}" data-livery="${racer.symbol}">
          <span class="award-medal">${icon(kind)}</span>
          <div><strong class="award-title">${escapeText(title)}</strong>
            <p><span class="award-name">${colorDot(racer.color)}${escapeText(racer.name)}</span>
              <span class="award-detail">${escapeText(detail)}</span></p>
          </div>
        </li>`;
      }).join('')}</ul></section>`;
  }

  function showResults(ordered: RaceRow[], gates: readonly RaceCheckpoint[] | undefined,
    awards: readonly RaceAward[], highlights: readonly Highlight[]): string[] | undefined {
    const result = ordered.flatMap((row) => {
      const racer = racers.find((item) => item.id === row.id);
      return racer && (row.finishTime != null || row.cutAt) ? [{ ...racer, time: row.finishTime, cutAt: row.cutAt }] : [];
    });
    if (!raceId || result.length !== racers.length || !result.length) return;
    const winner = result[0];
    if (winner.time == null) return;
    const winTime = winner.time;
    if (gp && refreshProgress()) {
      raceId = '';
      changedElsewhere();
      return;
    }
    standings.record(raceId, result);
    raceId = '';
    setView('results');
    const details = `
      <div class="winner-card" style="--livery:${winner.color}"><div class="winner-marble" aria-hidden="true"><i></i></div><div><span class="small-label">Winner</span><h2>${escapeText(winner.name)}</h2><p>${clock(winner.time)}</p></div></div>
      <div class="table-key"><span>${gates ? 'Race order' : 'Finish order'}</span><span>${gates?.some(gate => gate.cut) ? 'Finish / cut' : 'Time / gap'}</span><span>Points</span></div>
      <ol class="finish-order">${result.map((racer, index) => {
        const timing = racer.cutAt ? 'Out at CP ' + racer.cutAt : clock(racer.time!) + (index ? '<small>+' + (racer.time! - winTime).toFixed(2) + 's</small>' : '');
        return '<li><b>' + (index + 1) + '</b><div class="finish-name">' + colorDot(racer.color) + '<span>' + escapeText(racer.name) + (racer.marked ? '<small>Marked</small>' : '') + '</span></div><div class="finish-time">' + timing + '</div><strong>' + finishPoints(index) + '</strong></li>';
      }).join('')}</ol>`;
    const splits = gates ? checkpointResults(gates) : '';
    const calls: string[] = [];
    status.textContent = winner.name + ' wins in ' + clock(winner.time);
    if (gp) {
      gp = completeRound(gp, gp.results.length, result.map(r => r.id));
      const table = rankCup(gp);
      panel.innerHTML = cupResults(gp, table, details + splits, raceAwards(awards, gp.results.length), saveProgress(gp));
      if (gp.results.length === gp.rounds.length) {
        status.textContent += '. ' + table[0].racer.name + ' wins ' + gp.title + '.';
        calls.push('champion/' + table[0].racer.symbol);
      }
    } else {
      panel.innerHTML = `
        <div class="results-content"><div class="panel-title"><div><div class="result-course">${courses[config.course].title}</div><h1>Race results</h1></div><span class="checker" aria-hidden="true"></span></div>
        ${details}${raceAwards(awards)}${splits}${resultActions()}</div>`;
    }
    replay.prepareHighlights(panel, highlights, racers);
    bindResultsActions();
    const first = awards[0];
    if (first) calls.push(`award/${first.kind}/${racers[first.id].symbol}`);
    return calls;
  }

  function checkpointResults(gates: readonly RaceCheckpoint[]) {
    return '<details class="checkpoint-results"><summary>Checkpoint splits</summary>' + gates.map(gate => {
      const leader = gate.arrivals[0];
      return '<details class="split-detail"><summary><b>' + gate.name + '</b> · ' + escapeText(racers[leader.id].name) + ' · ' + clock(leader.time) + '</summary><ol>' +
        gate.arrivals.map(({ id, time }, i) => '<li><b>' + (i + 1) + '</b><span>' + colorDot(racers[id].color) + escapeText(racers[id].name) + '</span><time>' + clock(time) + '</time></li>').join('') + '</ol></details>';
    }).join('') + '</details>';
  }

  function showFailure(message: string) {
    setView('failure');
    panel.innerHTML = '<div class="results-content"><div class="panel-title"><h1>Race stopped</h1></div><p class="failure-message">' + escapeText(message) + '</p>' + resultActions() + '</div>';
    bindResultsActions();
    status.textContent = message;
  }

  function setReady(value: boolean) {
    ready = value;
    const button = panel.querySelector<HTMLButtonElement>('.start-button');
    if (button) button.disabled = !ready || !!selectedCup && selectedCup.rounds.length < 2;
    const resume = panel.querySelector<HTMLButtonElement>('.gp-resume');
    if (resume) resume.disabled = !ready;
  }

  soundButton.addEventListener('click', () => { sound = !sound; writeSetting(soundKey, sound ? 'on' : 'off'); updateSound(); actions.onSound(sound); });
  commentaryButton.addEventListener('click', () => {
    commentary = !commentary;
    writeSetting(commentaryKey, commentary ? 'on' : 'off');
    updateSound();
    actions.onCommentary(commentary);
    if (commentary && !sound) status.textContent = 'Enable sound to hear commentary.';
  });
  restartButton.addEventListener('click', start);
  orderToggle.addEventListener('click', () => {
    orderToggle.setAttribute('aria-expanded', String(orderToggle.getAttribute('aria-expanded') !== 'true'));
  });
  element<HTMLButtonElement>('.close-dialog').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) { const b = dialog.getBoundingClientRect(); if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) dialog.close(); } });
  updateSound();
  showSetup();
  setupInstall(installButton, element<HTMLDialogElement>('#install-help'));

  return { previewRacers, showSetup, showCountdown, showRace, setSlowMotion, updateRace, showResults, showFailure, setReady,
    showReplay, hideReplay, updateReplay: replay.updateReplay,
    sessionForm: () => standings.sessionForm(racers),
    grandPrixCall: () => cupCall,
    chase: { frame: chaseFrame, show: showChase }, soundEnabled: () => sound, commentaryEnabled: () => commentary };
}
