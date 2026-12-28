import { darkPaletteFrom, type Palette, type ThemeEntry } from '../../src/shared/theme/model.js';

const light: Palette = {
  background: '#f3f0f7',
  text: '#17121f',
  accent: '#6b3fa0',
  overrides: { topBar: '#1d1428', topBarText: '#f3f0f7' },
};

/** A made-up custom theme that differs from Default in every way the tests look at. */
export const STUDIO: ThemeEntry = {
  id: 'studio',
  builtIn: false,
  theme: {
    name: 'Studio Night',
    logo: { light: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMCIgaGVpZ2h0PSIyMCI+PGNpcmNsZSBjeD0iMTAiIGN5PSIxMCIgcj0iOSIgZmlsbD0iIzZiM2ZhMCIvPjwvc3ZnPg==', dark: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMCIgaGVpZ2h0PSIyMCI+PGNpcmNsZSBjeD0iMTAiIGN5PSIxMCIgcj0iOSIgZmlsbD0iI2M5YTdmMCIvPjwvc3ZnPg==' },
    colors: { light, dark: { ...darkPaletteFrom(light), background: '#0d0a12' } },
    fonts: { heading: 'newsreader', headingItalic: true, body: 'inter', label: 'montserrat' },
    corners: 'square',
  },
};
