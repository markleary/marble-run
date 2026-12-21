import './grandPrix.css';
import { courseIds, courses, type CourseId } from './courses/catalog';
import { hasCheckpoints } from './courses/checkpoints';
import {
  maxRounds, maxTitleLength, parseCustomCup, presets, rankCup,
  type Cup, type GrandPrix, type Round,
} from './grandPrix';
import { finishPoints } from './standings';
import { colorDot, escapeText, icon } from './uiKit';

const rules = '1st +3 pts · 2nd +2 · 3rd +1. Ties go to the racer with more wins, then to the better finish in the latest race.';
const customKey = 'marble-run:custom-cup:v1';

function formatLabel({ course, format }: Round) {
  return hasCheckpoints(course) ? (format === 'knockout' ? 'Knockout' : 'Endurance') : '';
}

function roundTitle(round: Round) {
  const format = formatLabel(round);
  return courses[round.course].title + (format ? ' · ' + format : '');
}

export function resumeButton(gp?: GrandPrix) {
  const next = gp?.rounds[gp.results.length];
  if (!gp || !next) return '';
  return `<button type="button" class="gp-resume" aria-label="Resume Grand Prix">
    ${icon('trophy')}<span><strong>Resume Grand Prix</strong>
    <small>${escapeText(gp.title)} · Round ${gp.results.length + 1}/${gp.rounds.length}<br>${roundTitle(next)}</small></span>${icon('arrow')}
  </button>`;
}

export function cupPicker(root: HTMLElement, change: (cup?: Cup, preview?: CourseId) => void) {
  let saved: Cup | undefined;
  try { saved = parseCustomCup(localStorage.getItem(customKey)); } catch { /* Use an empty draft. */ }
  const custom: Cup = saved ?? { title: '', rounds: [] };
  let selected: Cup | undefined;
  const choices = [...presets, custom];
  root.innerHTML = `
    <div class="format-choices gp-mode" role="group" aria-label="Race mode">
      <button type="button" aria-pressed="true">${icon('flag')}Single race</button>
      <button type="button" aria-pressed="false">${icon('trophy')}Grand Prix</button>
    </div>
    <fieldset class="gp-picker" hidden><legend>Championship</legend>
      <div class="gp-choices">${choices.map(cup => `
        <button type="button" aria-label="${cup === custom ? 'Custom' : cup.title}">
          <strong>${cup === custom ? 'Custom' : cup.title}</strong>
          <small>${cup === custom ? 'Build your own' : cup.rounds.length + ' rounds'}</small>
        </button>`).join('')}
      </div>
      <div class="gp-editor" hidden>
        <label>Championship name<input type="text" maxlength="${maxTitleLength}" placeholder="Custom Cup" value="${escapeText(custom.title)}" autocomplete="off"></label>
        <p class="swap-hint">Choose 2–${maxRounds} rounds. Tracks can repeat.</p>
        <div class="gp-add"><select aria-label="Track to add">${courseIds.map(id =>
          `<option value="${id}">${courses[id].title}</option>`).join('')}</select>
          <button type="button">Add round</button></div>
      </div>
      <div class="gp-schedule"></div>
      <p class="swap-hint">${rules}</p>
    </fieldset>`;
  const modes = root.querySelectorAll<HTMLButtonElement>('.gp-mode button');
  const field = root.querySelector('fieldset')!;
  const buttons = root.querySelectorAll<HTMLButtonElement>('.gp-choices button');
  const editor = root.querySelector<HTMLElement>('.gp-editor')!;
  const picker = editor.querySelector('select')!;
  const add = editor.querySelector('button')!;
  const schedule = root.querySelector<HTMLElement>('.gp-schedule')!;

  function showSchedule(preview?: CourseId) {
    if (!selected) return;
    const { rounds } = selected;
    const editable = selected === custom;
    add.disabled = rounds.length >= maxRounds;
    const seconds = rounds.reduce((sum, r) => sum + courses[r.course].averageSeconds, 0);
    schedule.innerHTML = rounds.length ? `
      <div class="gp-key"><span>${rounds.length} round${rounds.length === 1 ? '' : 's'}</span><span>≈ ${Math.max(1, Math.round(seconds / 60))} min</span></div>
      <ol>${rounds.map((round, index) => {
        const { course } = round;
        const format = formatLabel(round);
        const n = index + 1;
        return `<li data-round="${index}">
          <button type="button" data-preview="${course}" data-course="${course}" aria-label="Preview round ${n}, ${courses[course].title}">
            <b>${n}</b><i class="track-stripes"></i><span>${courses[course].title}</span>
          </button>
          ${editable ? `<div class="gp-tools">
            <button type="button" data-action="up" aria-label="Move round ${n} up" ${index ? '' : 'disabled'}>${icon('chevron')}</button>
            <button type="button" data-action="down" aria-label="Move round ${n} down" ${n === rounds.length ? 'disabled' : ''}>${icon('chevron')}</button>
            <button type="button" data-action="remove" aria-label="Remove round ${n}">${icon('close')}</button>
          </div>` : ''}
          ${format && editable ? `<select aria-label="Round ${n} format"><option value="endurance">Endurance</option>
            <option value="knockout" ${round.format === 'knockout' ? 'selected' : ''}>Knockout</option></select>` : `<small>${format}</small>`}
        </li>`;
      }).join('')}</ol>` : '';
    change(selected, preview ?? rounds[0]?.course ?? picker.value as CourseId);
  }

  function choose(cup?: Cup) {
    selected = cup;
    modes.forEach((button, i) => button.setAttribute('aria-pressed', String(i === Number(!!cup))));
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(cup === choices[i])));
    field.hidden = !cup;
    editor.hidden = cup !== custom;
    if (cup) showSchedule();
    else change();
  }
  modes[0].onclick = () => choose();
  modes[1].onclick = () => choose(selected ?? presets[0]);
  buttons.forEach((button, i) => button.onclick = () => choose(choices[i]));
  editor.querySelector('input')!.oninput = event => { custom.title = (event.target as HTMLInputElement).value; };
  picker.onchange = () => change(custom, picker.value as CourseId);
  add.onclick = () => {
    if (custom.rounds.length >= maxRounds) return;
    const course = picker.value as CourseId;
    custom.rounds.push({ course, format: 'endurance' });
    showSchedule(course);
  };
  schedule.onchange = event => {
    const control = event.target as HTMLSelectElement;
    const index = Number(control.closest('li')!.dataset.round);
    custom.rounds[index].format = control.value === 'knockout' ? 'knockout' : 'endurance';
  };
  schedule.onclick = event => {
    const button = (event.target as Element).closest('button');
    if (!button || !selected) return;
    if (button.dataset.preview) {
      change(selected, button.dataset.preview as CourseId);
      return;
    }
    const i = Number(button.closest('li')!.dataset.round);
    const { action } = button.dataset;
    const { rounds } = custom;
    const to = action === 'remove' ? i : i + (action === 'up' ? -1 : 1);
    const [round] = rounds.splice(i, 1);
    if (action !== 'remove') rounds.splice(to, 0, round);
    showSchedule(rounds[to]?.course);
    const row = schedule.querySelector<HTMLElement>(`[data-round="${Math.min(to, rounds.length - 1)}"]`);
    (row?.querySelector<HTMLElement>(`[data-action="${action}"]:enabled`) ?? row?.querySelector('button') ?? add).focus();
  };
  return () => {
    if (selected !== custom) return selected;
    const cup = { title: custom.title.trim() || 'Custom Cup', rounds: custom.rounds.slice() };
    try { localStorage.setItem(customKey, JSON.stringify(cup)); } catch { /* Storage is optional. */ }
    return cup;
  };
}

// The projection and the final table share the same tie-breaks, including cuts.
export function cupTicker(gp: GrandPrix, order: string[], live: boolean) {
  const round = gp.results.length + 1;
  const total = gp.rounds.length;
  const [first, second] = rankCup(gp);
  const projected = live && round === total ? rankCup(gp, order)[0] : first;
  const label = live && round === total ? 'Projected champion' : 'Cup leader';
  const { racer, points } = projected;
  const markup = `<div>${icon('trophy')}<b>Round ${round}/${total}</b></div>` +
    (round === 1 ? `<strong>${escapeText(gp.title)}</strong>` :
      `<small>${label}</small><strong>${colorDot(racer.color)}<span>${escapeText(racer.name)}</span> ${points} pts</strong>`);
  return { markup, call: { round, total, leader: first.racer.symbol, tied: first.points === second.points, projected: racer.symbol } };
}

function trophy() {
  return `<svg class="gp-trophy" viewBox="0 0 96 100" aria-hidden="true">
    <defs><linearGradient id="gold"><stop stop-color="#bc6716"/><stop offset=".28" stop-color="#ffdc69"/><stop offset=".45" stop-color="#fff8bc"/><stop offset=".65" stop-color="#ffcb53"/><stop offset="1" stop-color="#bf6817"/></linearGradient></defs>
    <g stroke="url(#gold)" stroke-width="5" fill="none"><path d="M24 17H6Q6 47 32 47M72 17H90Q90 47 64 47"/></g>
    <path fill="url(#gold)" d="M20 10H76Q75 53 53 57V65Q53 73 66 74V80H30V74Q43 73 43 65V57Q21 53 20 10Z"/>
    <rect fill="#ffeaa0" x="17" y="7" width="62" height="6" rx="3"/>
    <path fill="#813e0b" opacity=".55" d="m48 19 4.2 8.5 9.4 1.4-6.8 6.6 1.6 9.3-8.4-4.4-8.4 4.4 1.6-9.3-6.8-6.6 9.4-1.4Z"/>
    <rect fill="url(#gold)" x="23" y="80" width="50" height="12" rx="2"/><path stroke="#7d431e" stroke-width="3" d="M29 86H67"/>
  </svg>`;
}

export function cupResults(gp: GrandPrix, standings: ReturnType<typeof rankCup>, details: string, highlights: string, saved: boolean) {
  const n = gp.results.length;
  const total = gp.rounds.length;
  const next = gp.rounds[n];
  const last = gp.results[n - 1];
  const winner = gp.racers.find(r => r.id === last[0])!;
  const previous = rankCup({ ...gp, results: gp.results.slice(0, -1) });
  const { racer, points, wins } = standings[0];
  const ceremony = next ? '' : `<section class="gp-champion" aria-label="Grand Prix champion">
    <div class="gp-confetti" aria-hidden="true">${Array.from({ length: 60 }, (_, i) =>
      `<i style="--x:${(i * 37) % 100}%;--delay:${(i * 73) % 1600}ms;--color:${gp.racers[i % gp.racers.length].color}"></i>`
    ).join('')}</div>
    <div class="gp-honors">${trophy()}<div>
      <span class="small-label">Grand Prix champion</span><h2>${escapeText(racer.name)}</h2>
      <p>${points} points · ${wins} win${wins === 1 ? '' : 's'}</p>
    </div></div>
    <ol class="gp-podium" aria-label="Podium">${standings.slice(0, 3).map(({ racer }, i) =>
      `<li style="--livery:${racer.color}"><div class="winner-marble" aria-hidden="true"><i>${racer.symbol + 1}</i></div>
        <div><b>${i + 1}</b><span>${escapeText(racer.name)}</span></div></li>`
    ).join('')}</ol>
  </section>`;
  return `${ceremony}<div class="results-content gp-results">
    <div class="panel-title"><div><div class="result-course">${escapeText(gp.title)} · Round ${n} of ${total}</div>
      <h1>${next ? 'Cup standings' : 'Final standings'}</h1></div><span class="checker" aria-hidden="true"></span></div>
    <div class="gp-table-head"><span>Championship</span><span>Wins</span><span>Pts</span></div>
    <ol class="gp-table" aria-label="Championship standings">${standings.map(({ racer, points, wins }, index) => {
      const moved = n === 1 ? 0 : previous.findIndex(entry => entry.racer.id === racer.id) - index;
      const delta = moved ? `<small class="${moved > 0 ? 'gp-up' : 'gp-down'}">${moved > 0 ? '▲' : '▼'}${Math.abs(moved)}</small>` : '<small></small>';
      const gained = finishPoints(last.indexOf(racer.id));
      return `<li style="--moved:${moved}"><b>${index + 1}</b>${colorDot(racer.color)}<span>${escapeText(racer.name)}</span>${delta}
        <span>${wins}</span><strong>${gained ? `<small>+${gained}</small>` : ''}${points}</strong></li>`;
    }).join('')}</ol>
    <p class="swap-hint">${rules}</p>
    ${highlights}
    <details class="gp-round-result"><summary>Round ${n} · ${courses[gp.rounds[n - 1].course].title}
      <span>${colorDot(winner.color)}${escapeText(winner.name)} wins</span></summary>${details}</details>
    <div class="panel-bottom">
      ${next ? `<div class="gp-next"><span class="small-label">Up next · Round ${n + 1}</span>${roundTitle(next)}</div>` : ''}
      <button class="primary-button rematch-button">${icon(next ? 'flag' : 'replay')}<span>${next ? 'Next race' : 'Race cup again'}</span>${icon('arrow')}</button>
      <button class="secondary-button setup-button">${next ? 'Back to setup' : 'Change setup'}</button>
      ${next ? `<p class="swap-hint" role="status">${saved ? 'Progress saved in this browser.' : 'Progress is only available on this page. Keep this tab open.'}</p>` : ''}
    </div>
  </div>`;
}
