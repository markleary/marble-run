interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

export function setupInstall(button: HTMLButtonElement, dialog: HTMLDialogElement) {
  const standalone = window.matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)');
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(navigator.userAgent);
  let installed = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  let prompt: InstallPrompt | undefined;

  function updateButton() {
    button.hidden = installed || standalone.matches || !(ios || android);
    if (button.hidden && dialog.open) dialog.close();
  }
  updateButton();
  standalone.addEventListener('change', updateButton);
  window.addEventListener('appinstalled', () => {
    prompt = undefined;
    installed = true;
    updateButton();
  });
  window.addEventListener('beforeinstallprompt', event => {
    if (button.hidden) return;
    event.preventDefault();
    prompt = event as InstallPrompt;
  });
  button.addEventListener('click', async () => {
    if (prompt) {
      // The browser's install prompt is single-use, including on dismissal.
      const current = prompt;
      prompt = undefined;
      try { await current.prompt(); return; } catch { /* Show browser menu steps below. */ }
    }
    dialog.querySelector('p')!.textContent = ios
      ? 'In Safari, tap Share, then Add to Home Screen. Turn on Open as Web App if shown, then tap Add.'
      : 'In Chrome, open the browser menu and choose Install app or Add to Home screen. On some versions, Install is under Install and create shortcut.';
    dialog.showModal();
  });

  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    if (document.readyState === 'complete') void registerWorker();
    else window.addEventListener('load', () => void registerWorker(), { once: true });
  }
}

async function registerWorker() {
  const workers = navigator.serviceWorker;
  let registration: ServiceWorkerRegistration;
  try {
    registration = await workers.register('./sw.js', { updateViaCache: 'none' });
  } catch {
    // Private browsing or storage restrictions can prevent offline installation.
    return;
  }
  let applying = false;
  let controlled = !!workers.controller;
  workers.addEventListener('controllerchange', () => {
    if (applying) location.reload();
    // Another window switched releases; this one keeps running until the player reloads.
    else if (controlled) showUpdateNotice(() => location.reload());
    controlled = true;
  });
  const apply = (worker: ServiceWorker) => {
    applying = true;
    worker.postMessage('activate');
  };
  const offer = (worker: ServiceWorker) => {
    // The first install has no release to replace.
    if (!workers.controller) return;
    const ready = () => { if (worker.state === 'installed') showUpdateNotice(() => apply(worker)); };
    if (worker.state === 'installed') ready();
    else worker.addEventListener('statechange', ready);
  };
  // A release downloaded on an earlier visit takes over before the player starts a race.
  if (registration.waiting && workers.controller) return apply(registration.waiting);
  if (registration.installing) offer(registration.installing);
  registration.addEventListener('updatefound', () => { if (registration.installing) offer(registration.installing); });
  // An installed game can stay open for days; look for a release whenever it returns to view.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration.update().catch(() => {});
  });
}

let notice: HTMLElement | undefined;

function showUpdateNotice(reload: () => void) {
  notice?.remove();
  notice = document.createElement('div');
  notice.className = 'update-notice';
  notice.setAttribute('role', 'status');
  notice.innerHTML = '<span>A new version of Marble Run is ready.</span>'
    + '<button type="button" class="update-reload">Reload</button>'
    + '<button type="button" class="update-dismiss" aria-label="Dismiss">&times;</button>';
  notice.querySelector<HTMLButtonElement>('.update-reload')!.addEventListener('click', event => {
    (event.currentTarget as HTMLButtonElement).disabled = true;
    reload();
  });
  notice.querySelector<HTMLButtonElement>('.update-dismiss')!.addEventListener('click', () => {
    notice?.remove();
    notice = undefined;
  });
  document.body.append(notice);
}
