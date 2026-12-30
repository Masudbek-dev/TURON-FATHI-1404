/**
 * V9.1 Political Map & Interface Design System Palette
 * Separates empire identity colors, internal province borders, empire borders,
 * selection highlights, route lines, and clean Dummynation-inspired UI surfaces.
 */

export const CORE_POLITICAL_COLORS = {
  timurid: '#2B4C7E', // Deep blue
  ottoman: '#752E3A', // Burgundy
  golden: '#B88B44',  // Golden ochre
  ming: '#4A6B4E',    // Natural green
} as const;

// Moderately saturated muted purple variations so neighboring minor empires stay distinct
const MUTED_PURPLE_SHADES = [
  '#6E5B7B',
  '#5E4D6B',
  '#7D688B',
  '#564863',
  '#846E93',
  '#665574',
  '#745E82',
  '#5A5068',
] as const;

const NEUTRAL_MUTED_PURPLE = '#635A6A';

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Returns the canonical V9.1 empire political map color for any faction ID.
 * Guarantees exact 1:1 color identity across 2D map, 3D terrain, banners, and UI panels.
 */
export function getPoliticalMapColor(factionId: string, isNeutral = false): string {
  if (factionId === 'timurid') return CORE_POLITICAL_COLORS.timurid;
  if (factionId === 'ottoman') return CORE_POLITICAL_COLORS.ottoman;
  if (factionId === 'golden') return CORE_POLITICAL_COLORS.golden;
  if (factionId === 'ming') return CORE_POLITICAL_COLORS.ming;
  if (isNeutral) return NEUTRAL_MUTED_PURPLE;
  return MUTED_PURPLE_SHADES[hashString(factionId) % MUTED_PURPLE_SHADES.length];
}

/**
 * Subtle tonal shade modifier for internal provinces within an empire
 * (keeps the empire unmistakably its core color while separating Samarkand, Bukhara, Khiva, etc.)
 */
export function getInternalProvinceTint(baseHex: string, variantIndex: number): string {
  const offsets = [0.06, -0.05, 0.03, -0.07, 0.08, -0.03, 0.01, -0.06];
  const delta = offsets[variantIndex % offsets.length];
  const clean = baseHex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const adj = (c: number) => Math.max(0, Math.min(255, Math.round(c + 255 * delta)));
  return `#${adj(r).toString(16).padStart(2, '0')}${adj(g).toString(16).padStart(2, '0')}${adj(b).toString(16).padStart(2, '0')}`;
}

/** Distinct visual hierarchy tokens for borders, terrain, routes, and text. */
export const MAP_BACKDROP_COLORS = {
  oceanDeep: 0x354d63,
  oceanShallow: 0x4b6982,
  parchmentBg: 0xc4bdad,
  empireBorder: 0x15120f,       // Thick dark international border
  provinceBorder: 0xd9d1be,     // Thinner subtle internal province boundary
  provinceBorderDark: 0x1e1a16, // Thin dark under-seam for legibility on light ochre/green
  selectedHighlight: 0xd8be78,  // Restrained brass selection outline
  routeLine: 0xd4b668,          // Thin non-glowing route arrow
  routeHostile: 0xc4584f,       // Attack arrow
  labelInk: '#1B1814',
  labelHalo: 'rgba(232,226,214,0.9)',
} as const;

/** Clean Dummynation-inspired UI surface tokens (no heavy wood/walnut textures). */
export const UI_TOKENS = {
  surface: '#181B20',
  surfaceElevated: '#20242B',
  surfaceHover: '#282E37',
  border: '#323944',
  accent: '#C9AE70',
  accentText: '#14171C',
  textPrimary: '#F0F2F5',
  textSecondary: '#B6BEC9',
  textMuted: '#86909F',
  positive: '#6DAE7B',
  negative: '#D16C62',
} as const;
