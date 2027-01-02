/**
 * V10.1 Restful Historical Atlas Political Palette
 *
 * Single canonical color source shared across:
 *   - 2D Strategic Map & 2D Tactical Planner
 *   - 3D Relief Terrain & Occupation Blends
 *   - Province Panels, Diplomacy Cards & Army Markers
 *   - 3D Battle Uniforms & Military Camps
 *
 * Palette design principles:
 *   - Muted, mineral/parchment-balanced historical hues (comfortable for long sessions)
 *   - Zero neon primaries, zero harsh saturation, zero excessive outlines/glow
 *   - Clear value/hue contrast between every adjacent 1404 state
 */

export const CORE_POLITICAL_COLORS = {
  timurid: '#4C6B8A', // Muted lapis-slate blue (consistent 2D & 3D)
  ottoman: '#8B4D54', // Dusty Anatolian madder crimson
  golden: '#B89B62',  // Soft antique steppe ochre
  ming: '#5F7F66',    // Muted celadon-jade green
} as const;

export const HISTORICAL_STATE_COLORS: Record<string, string> = {
  ...CORE_POLITICAL_COLORS,
  // Central Asia, Iran & Steppe
  chagatai: '#8E8262',     // Dry olive-parchment
  white: '#ABA492',        // Pale warm limestone
  khanate: '#8C6858',      // Soft terracotta steppe
  tibet: '#96685C',        // Muted monastery clay
  kashmir: '#63848E',      // Soft alpine slate teal

  // Levant, Anatolia, Caucasus & Balkans
  mamluk: '#A98358',       // Warm sandstone bronze
  georgia: '#7E6474',      // Dusty mulberry
  trebizond: '#737694',    // Soft Pontic indigo
  byzantium: '#7C4B62',    // Imperial muted tyrian
  aydin: '#548478',        // Aegean sage teal
  bulgaria: '#968B5C',     // Balkan dry olive
  wallachia: '#6E7D60',    // Carpathian moss
  bosnia: '#5B7487',       // Dinaric steel blue
  hungary: '#995E60',      // Muted carmine clay

  // Europe
  hre: '#AA9A66',          // Imperial antique parchment gold
  france: '#4E6E96',       // Capetian muted blue
  england: '#995555',      // Plantagenet dusty brick red
  scotland: '#5A7B99',     // Highland slate blue
  brittany: '#69857F',     // Armorican sea-sage
  castile: '#B08F58',      // Castilian sand gold
  aragon: '#9A5A56',       // Aragonese muted rust
  navarre: '#6C845B',      // Pyrenean sage
  granada: '#4E8272',      // Nasrid muted teal
  portugal: '#5A8268',     // Atlantic moss
  sicily: '#8A697B',       // Muted mauve
  sardinia: '#608094',     // Tyrrhenian slate
  corsica: '#8D8270',      // Corsican stone
  papal: '#B3A478',        // Papal soft parchment
  venice: '#9C5C5E',       // Venetian faded brick
  cyprus: '#628A8E',       // Levantine sea slate
  teutonic: '#59616B',     // Order iron slate
  kalmar: '#648099',       // Nordic fjord slate
  poland: '#A1686E',       // Jagiellonian muted rose
  moldova: '#6C7F94',      // Moldavian slate
  novgorod: '#68845D',     // Taiga sage
  moscow: '#8D645A',       // Muscovite russet earth

  // North & Sub-Saharan Africa
  marinid: '#618466',      // Maghreb olive
  hafsid: '#AA895A',       // Ifriqiya sand ochre
  alwa: '#8E7B64',         // Nubian warm earth
  ethiopia: '#708756',     // Abyssinian highland sage
  shoa: '#839666',         // Warm highland olive
  kanem: '#997C58',        // Sahel ochre
  mali: '#B09254',         // Mali antique gold
  benin: '#8B6052',        // Edo clay

  // South & East Asia
  delhi: '#A66F54',        // Tughluq warm sienna
  vijayanagara: '#B2865A', // Deccan soft saffron
  orissa: '#98695C',       // Kalinga terracotta
  sinhalese: '#9A6570',    // Ceylon rosewood
  ava: '#7E6E7C',          // Burmese muted plum
  ayutthaya: '#9C8A5C',    // Siamese bronze wheat
  sukhothai: '#AB9A6C',    // Upper Siam parchment
  khmer: '#6B7E5C',        // Angkor moss
  champa: '#A67E66',       // Cham sandstone
  daviet: '#577E76',       // Dai Viet jade slate
  joseon: '#5E7A94',       // Joseon celadon slate
  ashikaga: '#9A686C',     // Muromachi dusty lacquer

  // Arabia & Indian Ocean
  rasulid: '#A5805C',      // Yemeni coffee ochre
  hadramaut: '#9E8C70',    // Arid canyon sand
  muscat: '#638885',       // Omani sea slate
};

// Restful muted fallback hues (varied earth/stone pigments — never harsh purples)
const FALLBACK_HISTORICAL_TONES = [
  '#7D8272', // Lichen sage
  '#8C7C6B', // Warm umber
  '#707E86', // River slate
  '#87746D', // Weathered clay
  '#768476', // Pale olive
  '#868070', // Dry meadow
  '#727A86', // Dusk stone
  '#8A7B74', // Sandstone dust
] as const;

const NEUTRAL_STONE_TONE = '#847F74';

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Canonical V10.1 political map color shared identically across 2D and 3D. */
export function getPoliticalMapColor(factionId: string, isNeutral = false): string {
  if (HISTORICAL_STATE_COLORS[factionId]) return HISTORICAL_STATE_COLORS[factionId];
  if (isNeutral) return NEUTRAL_STONE_TONE;
  return FALLBACK_HISTORICAL_TONES[hashString(factionId) % FALLBACK_HISTORICAL_TONES.length];
}

/** Blends two hex colors (e.g., owner + occupier for occupied provinces without transferring ownership). */
export function blendHexColors(hexA: string, hexB: string, t: number): string {
  const clamp = Math.max(0, Math.min(1, t));
  const a = hexA.replace('#', '');
  const b = hexB.replace('#', '');
  const ar = parseInt(a.slice(0, 2), 16), ag = parseInt(a.slice(2, 4), 16), ab = parseInt(a.slice(4, 6), 16);
  const br = parseInt(b.slice(0, 2), 16), bg = parseInt(b.slice(2, 4), 16), bb = parseInt(b.slice(4, 6), 16);
  const mix = (x: number, y: number) => Math.round(x + (y - x) * clamp).toString(16).padStart(2, '0');
  return `#${mix(ar, br)}${mix(ag, bg)}${mix(ab, bb)}`;
}

/** Subtle tonal modifier for internal provinces within an empire. */
export function getInternalProvinceTint(baseHex: string, variantIndex: number): string {
  const offsets = [0.035, -0.03, 0.02, -0.04, 0.045, -0.02, 0.015, -0.035];
  const delta = offsets[variantIndex % offsets.length];
  const clean = baseHex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const adj = (c: number) => Math.max(0, Math.min(255, Math.round(c + 255 * delta)));
  return `#${adj(r).toString(16).padStart(2, '0')}${adj(g).toString(16).padStart(2, '0')}${adj(b).toString(16).padStart(2, '0')}`;
}

/** Restful cartographic surface, water, border & geographic feature tokens. */
export const MAP_BACKDROP_COLORS = {
  oceanDeep: 0x4b6376,
  oceanShallow: 0x627d91,
  riverWater: 0x567c96,
  lakeWater: 0x51748d,
  desertSand: 0xc2b08e,
  mountainRock: 0x867e72,
  mountainSnow: 0xdbd6cc,
  parchmentBg: 0xcbc4b5,
  empireBorder: 0x2a2520,       // Quiet thin international border
  provinceBorder: 0xded6c4,     // Subtle curved internal river/ridge seam
  provinceBorderDark: 0x342f28,
  selectedHighlight: 0xd0b46b,  // Antique brass selection highlight
  occupationStripe: 0xa64e44,   // Subtle muted crimson cue for contested/occupied provinces
  routeLine: 0xc9ae68,          // Thin non-glowing movement ribbon
  routeHostile: 0xb0564e,
  labelInk: '#221E1A',
  labelHalo: 'rgba(235,230,220,0.9)',
} as const;

/** Clean flat dark-slate UI tokens (zero blur, zero wood clutter). */
export const UI_TOKENS = {
  surface: '#16191E',
  surfaceElevated: '#1E2229',
  surfaceHover: '#262C35',
  border: '#303742',
  accent: '#C9AE70',
  accentText: '#14171C',
  textPrimary: '#F0F2F5',
  textSecondary: '#B6BEC9',
  textMuted: '#86909F',
  positive: '#6DAE7B',
  negative: '#D16C62',
} as const;
