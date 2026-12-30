/**
 * V9.0 Political Map Color System
 * Restrained, eye-comfortable historical cartography palette shared across 2D & 3D modes.
 */

export const CORE_POLITICAL_COLORS = {
  timurid: '#2B4C7E', // Deep blue
  ottoman: '#752E3A', // Burgundy
  golden: '#B88B44',  // Golden ochre
  ming: '#4A6B4E',    // Natural green
} as const;

// Moderately saturated muted purple variations so neighboring minor factions stay distinguishable
const MUTED_PURPLE_SHADES = [
  '#6E5B7B',
  '#63526F',
  '#776484',
  '#5D4F69',
  '#7B6987',
  '#675774',
  '#725E7F',
  '#5F546C',
] as const;

const NEUTRAL_MUTED_PURPLE = '#665D6D';

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Returns the canonical V9.0 political map color for any faction ID.
 * Guarantees exact 1:1 color identity between 2D map, 3D terrain, banners, and UI panels.
 */
export function getPoliticalMapColor(factionId: string, isNeutral = false): string {
  if (factionId === 'timurid') return CORE_POLITICAL_COLORS.timurid;
  if (factionId === 'ottoman') return CORE_POLITICAL_COLORS.ottoman;
  if (factionId === 'golden') return CORE_POLITICAL_COLORS.golden;
  if (factionId === 'ming') return CORE_POLITICAL_COLORS.ming;
  if (isNeutral) return NEUTRAL_MUTED_PURPLE;
  return MUTED_PURPLE_SHADES[hashString(factionId) % MUTED_PURPLE_SHADES.length];
}

/** Subtle muted ocean & map backdrop colors for comfortable long-session readability. */
export const MAP_BACKDROP_COLORS = {
  oceanDeep: 0x3b5369,
  oceanShallow: 0x516e87,
  parchmentBg: 0xc9c2b2,
  borderNational: 0x26201a,
  borderProvince: 0x51473b,
  selectedHighlight: 0xdcc27e,
} as const;
