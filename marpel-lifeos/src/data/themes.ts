/** Colour themes, the default first. The colours themselves live in src/themes.css, keyed by `value`; `bar` is the colour behind the phone's status bar. */
export const THEMES: { value: string; label: string; note: string; swatch: string[]; bar?: string }[] = [
  { value: 'library', label: 'Library', note: 'Light, plum and dark wood', swatch: ['#fbf1ec', '#4c3327', '#8a3350', '#e6b877'], bar: '#4c3327' },
  { value: 'gold', label: 'Black & Gold', note: 'Dark, the original', swatch: ['#0b0a09', '#1e1c19', '#c8a25a', '#ead7ae'] },
  { value: 'rose', label: 'Rose Gold', note: 'Dark, soft pink accents', swatch: ['#0f0b0c', '#241c1e', '#d9929b', '#f4cfd0'] },
  { value: 'blush', label: 'Blush', note: 'Light, cream and pink', swatch: ['#fbf4f2', '#f8dfe0', '#a34d63', '#8e3f55'] },
  { value: 'lavender', label: 'Lavender', note: 'Light, soft purple', swatch: ['#f5f3fa', '#e6dff5', '#6f57a6', '#5a4391'] },
];
export const DEFAULT_THEME = THEMES[0].value;

export const applyTheme = (value?: string) => {
  const t = THEMES.find((x) => x.value === value) ?? THEMES[0];
  document.documentElement.dataset.theme = t.value;
  document.documentElement.style.background = t.swatch[0];
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.bar ?? t.swatch[0]);
};
