import type { Palette, ThemeEntry } from './model.js';

export const DEFAULT_THEME_ID = 'default';

function palette(
  background: string,
  text: string,
  accent: string,
  o: [page: string, surface: string, muted: string, line: string, topBar: string, topBarText: string, accentLine: string, kicker: string, primary: string, primaryText: string, buttonOutline: string],
): Palette {
  const [page, surface, muted, line, topBar, topBarText, accentLine, kicker, primary, primaryText, buttonOutline] = o;
  return {
    background,
    text,
    accent,
    overrides: { page, surface, text, muted, line, topBar, topBarText, accentLine, kicker, primary, primaryText, buttonOutline },
  };
}

export const BUILTIN_THEMES: readonly ThemeEntry[] = [
  {
    id: DEFAULT_THEME_ID,
    builtIn: true,
    theme: {
      name: 'Default',
      logo: { light: null, dark: null },
      colors: {
        light: palette('#faf9f6', '#1c1e23', '#1f6b57', [
          '#faf9f6', '#ffffff', '#5f636c', '#e4e1da', '#ffffff', '#1c1e23',
          '#1f6b57', '#1f6b57', '#1f6b57', '#ffffff', '#cfcbc2',
        ]),
        dark: palette('#14171c', '#e8eaee', '#5fbf9f', [
          '#14171c', '#1b1f26', '#9ca3b0', '#2c323c', '#1b1f26', '#e8eaee',
          '#5fbf9f', '#5fbf9f', '#5fbf9f', '#0d1f19', '#3a414d',
        ]),
      },
      fonts: { heading: 'source-serif-4', headingItalic: false, body: 'inter', label: 'inter' },
      corners: 'soft',
    },
  },
];

export function builtinTheme(id: string): ThemeEntry | undefined {
  return BUILTIN_THEMES.find((e) => e.id === id);
}
