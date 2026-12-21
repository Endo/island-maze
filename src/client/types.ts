import { BiomeTheme, LevelDef, SimulationSnapshot } from '../core/types';

export type AnimalSpecies = 'fox' | 'cat' | 'capybara';

export interface FurPalette {
  id: string;
  label: { en: string; es: string };
  main: string;
  accent: string;
}

export interface CharacterAppearance {
  species: AnimalSpecies;
  furPaletteId: string;
  /** Hex color string (e.g. '#ef476f') or 'none' */
  headbandColor: string;
  /** Hex color string (e.g. '#2a9d8f') */
  vestColor: string;
}

export const FUR_PALETTES: Record<AnimalSpecies, FurPalette[]> = {
  fox: [
    { id: 'classic', label: { en: 'Sunny Red', es: 'Rojo Sol' }, main: '#eb6b34', accent: '#fff4e4' },
    { id: 'arctic', label: { en: 'Snow', es: 'Nieve' }, main: '#eef4f8', accent: '#cfe0ec' },
    { id: 'fennec', label: { en: 'Sand', es: 'Arena' }, main: '#ecc48e', accent: '#fff9ef' },
    { id: 'silver', label: { en: 'Dusk', es: 'Carbón' }, main: '#555e70', accent: '#e6ebf2' },
  ],
  cat: [
    { id: 'ginger', label: { en: 'Marmalade', es: 'Naranja' }, main: '#f49738', accent: '#fff3df' },
    { id: 'tuxedo', label: { en: 'Tuxedo', es: 'Esmoquin' }, main: '#383d48', accent: '#f7f9fc' },
    { id: 'cream', label: { en: 'Cream', es: 'Crema' }, main: '#f3e1c7', accent: '#d8b48e' },
    { id: 'lilac', label: { en: 'Blueberry', es: 'Azul Gris' }, main: '#7e8ea6', accent: '#eef3f9' },
  ],
  capybara: [
    { id: 'honey', label: { en: 'Honey', es: 'Miel' }, main: '#c98a4e', accent: '#edd0ab' },
    { id: 'cocoa', label: { en: 'Cinnamon', es: 'Canela' }, main: '#a9714b', accent: '#dfc09c' },
    { id: 'chestnut', label: { en: 'Espresso', es: 'Cacao' }, main: '#754c34', accent: '#b89272' },
    { id: 'peach', label: { en: 'Creamy', es: 'Crema' }, main: '#dfb88c', accent: '#fff0db' },
  ],
};

export const HEADBAND_COLORS: { id: string; color: string; label: { en: string; es: string } }[] = [
  { id: 'ranger', color: '#4d9057', label: { en: 'Leaf', es: 'Hoja' } },
  { id: 'safari', color: '#9ba16b', label: { en: 'Safari', es: 'Safari' } },
  { id: 'crimson', color: '#ef476f', label: { en: 'Berry', es: 'Frambuesa' } },
  { id: 'gold', color: '#ffb703', label: { en: 'Sun', es: 'Sol' } },
  { id: 'sky', color: '#00b4d8', label: { en: 'Sky', es: 'Cielo' } },
  { id: 'violet', color: '#9b5de5', label: { en: 'Grape', es: 'Uva' } },
  { id: 'none', color: 'none', label: { en: 'None', es: 'Sin gorro' } },
];

export const VEST_COLORS: { id: string; color: string; label: { en: string; es: string } }[] = [
  { id: 'forest', color: '#3b8c52', label: { en: 'Forest', es: 'Bosque' } },
  { id: 'leather', color: '#8d5531', label: { en: 'Leather', es: 'Cuero' } },
  { id: 'olive', color: '#6b8e4e', label: { en: 'Olive', es: 'Oliva' } },
  { id: 'royal', color: '#4361ee', label: { en: 'Ocean', es: 'Océano' } },
  { id: 'coral', color: '#ff6b6b', label: { en: 'Coral', es: 'Coral' } },
  { id: 'plum', color: '#8338ec', label: { en: 'Plum', es: 'Ciruela' } },
];

export const DEFAULT_APPEARANCES: CharacterAppearance[] = [
  { species: 'fox', furPaletteId: 'classic', headbandColor: '#4d9057', vestColor: '#3b8c52' },
  { species: 'cat', furPaletteId: 'ginger', headbandColor: '#ffb703', vestColor: '#8d5531' },
  { species: 'capybara', furPaletteId: 'honey', headbandColor: '#9ba16b', vestColor: '#6b8e4e' },
];

export interface IDioramaRenderer {
  /** Mount or resize canvas inside container */
  resize(): void;
  /** Load a new puzzle island into the 3D scene */
  loadLevel(level: LevelDef, initialSnapshot: SimulationSnapshot): void;
  /** Animate transition from current visual state to target snapshot over durationMs */
  applySnapshot(snapshot: SimulationSnapshot, durationMs: number): void;
  /** Update the player explorer's 3D species & outfit colors live */
  setPlayerAppearance(appearance: CharacterAppearance): void;
  /** Smoothly glide the camera back to focus on the player character */
  recenterOnPlayer?(): void;
  /** Shift the orthographic projection vertically (0 = centered, >0 = shift island upward above bottom dock) */
  setVerticalOffsetRatio?(ratio: number): void;
  /** Project the player hero's top-of-head position into viewport pixel coordinates relative to the canvas */
  getPlayerScreenPosition?(): { x: number; y: number } | null;
  /** Optional subtle camera angle toggle ('angled' Tunic 32deg vs 'straight' 3/4 view) */
  setCameraMode(mode: 'angled' | 'straight'): void;
  getCameraMode(): 'angled' | 'straight';
  /** Set ambient biome background palette */
  setBiome(biome: BiomeTheme): void;
  /** Clean up WebGL resources */
  dispose(): void;
}
