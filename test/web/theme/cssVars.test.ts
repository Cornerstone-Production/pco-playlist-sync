import { describe, expect, it } from 'vitest';
import { builtinTheme } from '../../../src/shared/theme/builtins';
import type { ThemeData } from '../../../src/shared/theme/model';
import { STUDIO } from '../../fixtures/theme';
import { resolveTheme } from '../../../src/shared/theme/model';
import { cssVarsFor } from '../../../src/web/theme/cssVars';

const vars = (theme: ThemeData, mode: 'light' | 'dark') => cssVarsFor(resolveTheme(theme)[mode], theme);

describe('cssVarsFor', () => {
  it('maps Default light', () => {
    const v = vars(builtinTheme('default')!.theme, 'light');
    expect(v['--paper']).toBe('#faf9f6');
    expect(v['--rule']).toBe('#1f6b57');
    expect(v['--heading-weight']).toBe('600');
    expect(v['--heading-style']).toBe('normal');
    expect(v['--radius-m']).toBe('8px');
    expect(v['--accent']).toBe(v['--kicker-ink']);
    expect(v['--accent-ink']).toBe(v['--primary-ink']);
    expect(v['--ok']).toBeUndefined();
  });

  it('maps a square, italic custom theme', () => {
    const v = vars(STUDIO.theme, 'light');
    expect(v['--bar']).toBe('#1d1428');
    expect(v['--heading-style']).toBe('italic');
    expect(v['--heading-weight']).toBe('400');
    expect(v['--label-track']).toBe('0.2em');
    expect(v['--radius-m']).toBe('2px');
    expect(v['--heading-font']).toContain('Newsreader');
    expect(v['--bar-muted']).toBeTruthy();
    expect(v['--rule-ink']).toBeTruthy();
    expect(v['--accent-soft']).toBeTruthy();
  });
});
