const icons = {
  sound: '<path d="M11.5 4.5 6.7 8.4H3v7.2h3.7l4.8 3.9z"/><path d="M15 8a5.6 5.6 0 0 1 0 8m3-11a9.5 9.5 0 0 1 0 14"/>',
  mute: '<path d="M11.5 4.5 6.7 8.4H3v7.2h3.7l4.8 3.9z"/><path d="m16 9 6 6m0-6-6 6"/>',
  commentary: '<rect x="8.5" y="2" width="7" height="13" rx="3.5"/><path d="M5 10.5v1a7 7 0 0 0 14 0v-1M12 18.5V22m-3 0h6"/>',
  commentaryOff: '<path d="M8.6 4.6A3.5 3.5 0 0 1 15.5 5.5v6M8.5 8.5v3a3.5 3.5 0 0 0 5.8 2.6M5 10.5v1a7 7 0 0 0 11.9 5M19 10.5v1q0 .9-.25 1.8M12 18.5V22m-3 0h6M2 2l20 20"/>',
  expand: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5"/>',
  collapse: '<path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"/>',
  trophy: '<path d="M7 3h10v6a5 5 0 0 1-10 0V3Zm5 12v5m-4 1h8M7 6H3v2c0 2.4 1.8 4 4.6 4m9.4-6h4v2c0 2.4-1.8 4-4.6 4"/>',
  arrow: '<path d="M3 12h17m-6-6 6 6-6 6"/>',
  replay: '<path d="M3.5 10a8.5 8.5 0 1 1 .4 5M3.5 4v6h6"/>',
  play: '<path fill="currentColor" d="M6 4v16l13-8z"/>',
  pause: '<path fill="currentColor" d="M6 4h3v16H6zm9 0h3v16h-3z"/>',
  previous: '<path d="M5 4v16"/><path fill="currentColor" d="M19 5 8 12l11 7z"/>',
  next: '<path d="M19 4v16"/><path fill="currentColor" d="m5 5 11 7-11 7z"/>',
  clips: '<path d="M4 6h1m-1 6h1m-1 6h1M9 6h11M9 12h11M9 18h11"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
  flag: '<path d="M5 21V4c4-3 7 3 14 0v10c-7 3-10-3-14 0"/>',
  download: '<path d="M12 3v11m-4-4 4 4 4-4M5 16v4h14v-4"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  flyer: '<path d="M3 10 21 3l-7 18-3-8zM11 13 21 3M7 14l-4 4m7-1-3 4"/>',
  comeback: '<path d="m5 10 7-7 7 7M5 17l7-7 7 7M12 10v11"/>',
  cannonball: '<circle cx="14" cy="12" r="7.5"/><path d="M10.5 11a4 4 0 0 1 3-3M6 6H3m1 6H1m5 6H3"/>',
  late: '<circle cx="12" cy="13" r="8"/><path d="M12 8v5l3 2M3 6l3-3m12 0 3 3"/>',
  whisker: '<path d="M4 10V3l5 4h6l5-4v7m-2 8q-6 5-12 0m3-7v1m6-1v1m-9 2-4-1m4 3-4 1m16-3 4-1m-4 3 4 1m-11-2 1 1 1-1"/>',
  front: '<path d="M3 9h5m-7 4h7m-4 4h4m3-9 5-4v16m-5 0h10"/>',
  untouchable: '<path d="M12 2q4 3 8 3v6q0 7-8 11-8-4-8-11V5q4 0 8-3Zm-4 10 3 3 5-6"/>',
  heartbreaker: '<path d="M12 21 4 13C-2 6 7 0 12 6c5-6 14 0 8 7zM12 6l-2 5 4 1-2 5"/>',
} as const;

export function icon(key: keyof typeof icons) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[key] + '</svg>';
}

export function escapeText(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}

export function colorDot(color: string) {
  return '<span class="identity-dot" aria-hidden="true" style="--livery:' + color + '"></span>';
}
