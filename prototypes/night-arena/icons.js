const paths = {
  logo: 'M6 15 1 20q1 4 5 3l4-4zM5 13 12 1q3-2 4 2L9 14l9-11q4-1 3 3L10 16l11-8q5 0 2 4l-11 6z',
  gear: 'M10 2h4l1 3 3 1 3-1 2 4-3 2v3l2 2-2 4-3-1-3 1-1 3h-3l-1-3-3-1-3 1-2-4 3-2v-3L1 9l2-4 3 1 3-1z M16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
  next: 'M4 12H20M13 5l7 7-7 7',
  back: 'M20 12H4M11 5l-7 7 7 7',
  down: 'M6 9l6 6 6-6',
  tune: 'M3 6h4m4 0h10M3 18h10m4 0h4M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  pin: 'M12 22s8-8 8-13a8 8 0 0 0-16 0c0 5 8 13 8 13M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  pad: 'M7 6h10q3 0 4 5l1 6c0 4-4 3-7-1H9c-3 4-7 5-7 1l1-6q1-5 4-5M6 11h4m-2-2v4m7-1h.1m2-2h.1',
  screen: 'M2 4h20v13H2zM12 17v4M8 21h8',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',
  assist:
    'M12 2v2m0 16v2M2 12h2m16 0h2M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
};
export const icon = (k) =>
  '<svg class="' +
  (k === 'next' ? 'arrow' : k === 'gear' ? 'spin' : 'bounce') +
  '" aria-hidden="true"  viewBox="0 0 24 24" ' +
  (['logo', 'gear'].includes(k)
    ? 'fill="currentColor" fill-rule="evenodd"'
    : 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"') +
  '><path d="' +
  paths[k] +
  '"/></svg>';
Object.assign(paths, {
  muted: 'M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5',
  fast: 'M5 5l7 7-7 7m9-14 7 7-7 7',
  right: 'M9 5l7 7-7 7',
  left: 'M15 5l-7 7 7 7',
  net: 'M3 4v16M21 4v16M3 6h18M3 14h18M3 10h18M9 6v8M15 6v8',
  bars: 'M4 19v-4h2v4zM11 19V9h2v10zM18 19V4h2v15z',
  kit: 'M8 3q4 6 8 0l6 3-2 6-3-1v10H7V11l-3 1-2-6Z',
  expand: 'M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5',
  cam: 'M2 7h5l2-3h6l2 3h5v13H2zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  score: 'M5 3h14v5q0 8-7 8T5 8zM12 16v5m-5 0h10M5 5H1q0 7 5 7m13-7h4q0 7-5 7',
});
