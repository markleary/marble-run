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
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
  flag: '<path d="M5 21V4c4-3 7 3 14 0v10c-7 3-10-3-14 0"/>',
  download: '<path d="M12 3v11m-4-4 4 4 4-4M5 16v4h14v-4"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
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
