import { describe, expect, it } from 'vitest';
import { faviconFor, logoFor } from '../../../src/web/theme/Logo';
import { builtinTheme } from '../../../src/shared/theme/builtins';
import { STUDIO } from '../../fixtures/theme';
import type { ThemeEntry } from '../../../src/shared/theme/model';

const base = builtinTheme('default')!;
const custom = (logo: { light: string | null; dark: string | null }): ThemeEntry => ({
  id: 'mine',
  builtIn: false,
  theme: { ...base.theme, name: 'Mine', logo },
});

describe('logoFor', () => {
  const both = custom({ light: 'data:image/png;base64,LIGHT', dark: 'data:image/png;base64,DARK' });

  it('gives the dark variant on a dark background and the light one on a light background', () => {
    expect(logoFor(both, '#0d0d0d')).toBe('data:image/png;base64,DARK');
    expect(logoFor(both, '#f5f2ec')).toBe('data:image/png;base64,LIGHT');
  });

  it('falls back to the other variant, then to null', () => {
    expect(logoFor(custom({ light: 'data:image/png;base64,LIGHT', dark: null }), '#0d0d0d')).toBe('data:image/png;base64,LIGHT');
    expect(logoFor(custom({ light: null, dark: 'data:image/png;base64,DARK' }), '#f5f2ec')).toBe('data:image/png;base64,DARK');
    expect(logoFor(custom({ light: null, dark: null }), '#f5f2ec')).toBeNull();
  });

  it('shows the app mark for Default', () => {
    expect(logoFor(base, '#ffffff')).toBeNull();
  });
});

describe('faviconFor', () => {
  it('uses the logo that suits the page, and nothing for a theme without one', () => {
    expect(faviconFor(STUDIO, '#ffffff')).toBe(STUDIO.theme.logo.light);
    expect(faviconFor(STUDIO, '#000000')).toBe(STUDIO.theme.logo.dark);
    expect(faviconFor(base, '#ffffff')).toBeNull();
  });
});
