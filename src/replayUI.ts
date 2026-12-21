import type { Highlight, HighlightKind } from './highlights';
import type { Obstacle } from './simulation';
import type { Racer, UIActions } from './ui';
import { colorDot, escapeText, icon } from './uiKit';
import { liveries } from './liveries';
import './replay.css';

const titles: Record<HighlightKind, string> = {
  overtake: 'Closest overtake', collision: 'Biggest collision', jump: 'Longest jump',
  elimination: 'Closest elimination', comeback: 'Last to first', decisive: 'Pass for the win', photo: 'Photo finish',
};

const obstacles: Record<Obstacle, string> = {
  stone: 'Curling stone', pendulum: 'Pendulum', puck: 'Crossfader', fan: 'Fan', car: 'Car',
  pinwheel: 'Pinwheel', parcel: 'Parcel', bumper: 'Bumper', target: 'Target', sling: 'Slingshot',
  flipper: 'Flipper', eggbeater: 'Eggbeater', rollingPin: 'Rolling pin', toaster: 'Toaster',
  spatula: 'Spatula', points: 'Switch', train: 'Train', turntable: 'Turntable', suitcase: 'Suitcase',
  bobbin: 'Bobbin', liftGate: 'Lift gate', skyCab: 'Skycab',
};

function racerNames({ id, other, kind }: Highlight, field: readonly Racer[]) {
  const labels = kind === 'elimination' ? ['Out', 'Safe'] : kind === 'photo' ? ['1st', '2nd'] : [];
  return [id, other].map((index, i) => {
    if (index === undefined) return '';
    const { name, color, symbol } = field[index];
    return `<span class="replay-racer">${labels[i] ? '<small>' + labels[i] + '</small>' : ''}
      ${colorDot(color)}<span class="sr-only">${liveries[symbol].label}</span><b>${escapeText(name)}</b></span>`;
  }).join('');
}

export function createReplayUI(container: HTMLElement, actions: UIActions) {
  container.insertAdjacentHTML('beforeend', `
    <section class="replay-hud" aria-label="Race highlights" hidden>
      <div class="replay-strip"><strong>Replay</strong><span class="replay-number"></span><span class="replay-speed"></span></div>
      <div class="replay-console">
        <div class="replay-summary" role="status" aria-atomic="true"></div>
        <div class="replay-controls">
          <button class="replay-previous" aria-label="Previous highlight" title="Previous highlight">${icon('previous')}</button>
          <button class="replay-pause" aria-label="Pause replay" title="Pause replay">${icon('pause')}</button>
          <button class="replay-next" aria-label="Next highlight" title="Next highlight">${icon('next')}</button>
          <button class="replay-list-button" aria-haspopup="dialog" aria-label="Choose highlight">${icon('clips')}Clips</button>
          <button class="replay-exit" aria-label="Back to results">${icon('close')}Results</button>
        </div>
        <progress class="replay-progress" aria-label="Highlight progress" max="1" value="0"></progress>
      </div>
      <dialog class="replay-dialog" aria-labelledby="replay-heading">
        <form method="dialog">
          <div class="dialog-heading"><h2 id="replay-heading">Race highlights</h2>
            <button class="icon-button" value="" aria-label="Close highlights list">${icon('close')}</button>
          </div>
          <ol class="replay-list"></ol>
        </form>
      </dialog>
    </section>`);
  const hud = container.querySelector<HTMLElement>('.replay-hud')!;
  const summary = hud.querySelector<HTMLElement>('.replay-summary')!;
  const speed = hud.querySelector<HTMLElement>('.replay-speed')!;
  const progress = hud.querySelector<HTMLProgressElement>('.replay-progress')!;
  const previous = hud.querySelector<HTMLButtonElement>('.replay-previous')!;
  const pause = hud.querySelector<HTMLButtonElement>('.replay-pause')!;
  const next = hud.querySelector<HTMLButtonElement>('.replay-next')!;
  const dialog = hud.querySelector('dialog')!;
  const list = hud.querySelector<HTMLOListElement>('.replay-list')!;
  let clips: readonly Highlight[] = [];
  let field: readonly Racer[] = [];
  let current: Highlight;
  let inLastPlace = false;
  let paused = false;
  let resumeOnClose = false;

  previous.onclick = () => actions.onReplayAction('previous');
  next.onclick = () => actions.onReplayAction('next');
  pause.onclick = () => actions.onReplayAction('pause');
  hud.querySelector<HTMLButtonElement>('.replay-exit')!.onclick = () => actions.onReplayAction('exit');
  hud.querySelector<HTMLButtonElement>('.replay-list-button')!.onclick = () => {
    resumeOnClose = !paused;
    if (resumeOnClose) actions.onReplayAction('pause');
    dialog.returnValue = '';
    dialog.showModal();
    list.querySelector<HTMLButtonElement>('[aria-current]')!.focus();
  };
  dialog.onclose = () => {
    if (hud.hidden) return;
    if (dialog.returnValue) actions.onReplayAction(Number(dialog.returnValue));
    else if (resumeOnClose) actions.onReplayAction('pause');
  };
  document.addEventListener('keydown', event => {
    if (hud.hidden || dialog.open || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'ArrowLeft') previous.click();
    if (event.key === 'ArrowRight') next.click();
    if (event.key === 'Escape') actions.onReplayAction('exit');
  });

  function prepareHighlights(panel: HTMLElement, moments: readonly Highlight[], racers: readonly Racer[]) {
    clips = moments;
    field = racers;
    if (!clips.length) return;
    const anchor = panel.querySelector('.gp-results > .panel-title, .results-content > .winner-card')!;
    anchor.insertAdjacentHTML('afterend', `
      <button class="watch-highlights">${icon('play')}Watch Highlights
        <small aria-hidden="true">${clips.length} clip${clips.length > 1 ? 's' : ''}</small></button>`);
    panel.querySelector<HTMLButtonElement>('.watch-highlights')!.onclick = actions.onWatchHighlights;
    list.innerHTML = clips.map((clip, index) => `
      <li><button data-index="${index}" value="${index}">
        <span>${index + 1}</span><strong>${titles[clip.kind]}</strong>
        <span class="replay-racers">${racerNames(clip, field)}</span>
      </button></li>`).join('');
  }

  function describeClip(trailing: boolean) {
    inLastPlace = trailing;
    const { kind, obstacle, detail } = current;
    const fact = trailing ? 'In last place' : obstacle ? obstacles[obstacle] + ' · ' + detail : detail;
    summary.innerHTML = `<h2 class="replay-title">${titles[kind]}</h2>
      <div class="replay-racers">${racerNames(trailing ? { ...current, other: undefined } : current, field)}</div>
      <p class="replay-detail">${escapeText(fact)}</p>`;
  }

  function showReplay(index: number) {
    current = clips[index];
    const opening = hud.hidden;
    hud.hidden = false;
    hud.dataset.kind = current.kind;
    hud.querySelector('.replay-number')!.textContent = (index + 1) + ' / ' + clips.length;
    describeClip(current.kind === 'comeback');
    list.querySelector('[aria-current]')?.removeAttribute('aria-current');
    list.querySelector(`[data-index="${index}"]`)!.setAttribute('aria-current', 'true');
    if (opening || (!index && previous.matches(':focus')) || (index === clips.length - 1 && next.matches(':focus'))) pause.focus();
    previous.disabled = index === 0;
    next.disabled = index === clips.length - 1;
  }

  function updateReplay(fraction: number, isPaused: boolean, rate: number, trailing = false) {
    if (trailing !== inLastPlace) describeClip(trailing);
    progress.value = fraction;
    const label = isPaused ? 'Paused' : rate === 0 ? 'Freeze frame' : rate + '×';
    if (speed.textContent !== label) speed.textContent = label;
    if (paused !== isPaused) {
      paused = isPaused;
      pause.title = paused ? 'Resume replay' : 'Pause replay';
      pause.setAttribute('aria-label', pause.title);
      pause.innerHTML = icon(paused ? 'play' : 'pause');
    }
  }

  function hideReplay() {
    hud.hidden = true;
    if (dialog.open) dialog.close();
  }

  return { prepareHighlights, showReplay, updateReplay, hideReplay };
}
