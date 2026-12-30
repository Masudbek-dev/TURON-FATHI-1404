/**
 * V10 Political Map & Grand Strategy UI Palette
 *
 * Every independent 1404 state receives a distinct, historically inspired,
 * low-to-moderate saturation political color with clear neighbor contrast
 * and comfortable long-session luminance. Avoids identical purple clusters
 * and removes garish high-saturation neon fills.
 */

export const CORE_POLITICAL_COLORS = {
  timurid: '#284B7A', // Deep royal blue
  ottoman: '#7A2C38', // Restrained dark burgundy
  golden: '#B88A40',  // Muted golden ochre
  ming: '#3D6B4A',    // Natural dark green
} as const;

/**
 * Curated historical 1404 political map colors designed for neighbor contrast.
 * Every neighboring empire/kingdom uses a clearly distinct hue/value pair.
 */
export const HISTORICAL_STATE_COLORS: Record<string, string> = {
  ...CORE_POLITICAL_COLORS,
  // Central Asia, Iran & Steppe
  chagatai: '#7F6A42',     // Dry olive-amber
  white: '#9C9684',        // Pale warm stone
  khanate: '#7E5748',      // Muted terracotta steppe
  tibet: '#8A5248',        // Monastery russet
  kashmir: '#4F7785',      // Alpine slate teal

  // Levant, Anatolia, Caucasus & Balkans
  mamluk: '#9B6E41',       // Warm sandstone bronze
  georgia: '#6E4F61',      // Dusty plum
  trebizond: '#686A8B',    // Muted indigo slate
  byzantium: '#6B344E',    // Imperial muted tyrian
  aydin: '#3F7568',        // Aegean sage teal
  bulgaria: '#8F804A',     // Balkan wheat olive
  wallachia: '#5F6E51',    // Forest moss
  bosnia: '#4A657A',       // Dinaric steel blue
  hungary: '#8E494D',      // Muted carmine

  // Europe
  hre: '#9E8B4D',          // Imperial antique ochre
  france: '#375A8C',       // Capetian muted blue
  england: '#8F3C3C',      // Plantagenet muted red
  scotland: '#446A8E',     // Highland slate blue
  brittany: '#587872',     // Armorican sea-green
  castile: '#A87D3E',      // Castilian ochre gold
  aragon: '#8D4242',       // Aragonese rust crimson
  navarre: '#597546',      // Pyrenean green
  granada: '#3A7463',      // Nasrid emerald slate
  portugal: '#467458',     // Atlantic green
  sicily: '#7D546B',       // Muted mauve
  sardinia: '#4C728A',     // Tyrrhenian slate
  corsica: '#7D705B',      // Corsican stone
  papal: '#A89763',        // Papal parchment gold
  venice: '#91464A',       // Venetian muted brick
  cyprus: '#4E7D82',       // Levantine sea blue
  teutonic: '#434A54',     // Order iron slate
  kalmar: '#51718D',       // Nordic fjord blue
  poland: '#965159',       // Jagiellonian muted rose
  moldova: '#5A6F88',      // Moldavian slate blue
  novgorod: '#56754B',     // Taiga sage green
  moscow: '#7D4E45',       // Muscovite russet ochre

  // North & Sub-Saharan Africa
  marinid: '#4E7755',      // Maghreb olive green
  hafsid: '#A07840',       // Ifriqiya warm ochre
  alwa: '#826C52',         // Nubian earth
  ethiopia: '#607B43',     // Abyssinian highland green
  shoa: '#758A52',         // Warm highland sage
  kanem: '#8C6B42',        // Sahel ochre
  mali: '#A9823A',         // Mali muted gold
  benin: '#7C4B3B',        // Edo clay brown

  // South & East Asia
  delhi: '#9C5C3D',        // Tughluq burnt sienna
  vijayanagara: '#AA7442', // Deccan saffron ochre
  orissa: '#8C5447',       // Kalinga terracotta
  sinhalese: '#8F505E',    // Ceylon rosewood
  ava: '#6E5A6C',          // Burmese muted plum
  ayutthaya: '#8F7B45',    // Siamese bronze gold
  sukhothai: '#A28E56',    // Upper Siam wheat
  khmer: '#586E4A',        // Angkor moss
  champa: '#9E6E52',       // Cham sandstone
  daviet: '#427067',       // Dai Viet jade slate
  joseon: '#496A8A',       // Joseon celadon blue
  ashikaga: '#8D5258',     // Muromachi muted lacquer

  // Arabia & Indian Ocean
  rasulid: '#9B7048',      // Yemeni coffee ochre
  hadramaut: '#937C5B',    // Arid canyon sand
  muscat: '#4F7A77',       // Omani sea slate
};

// Muted historical fallback tones (varied hues, low saturation — NOT identical purples)
const FALLBACK_HISTORICAL_TONES = [
  '#6E7262', // Warm lichen
  '#7D6B5A', // Earth umber
  '#627078', // River slate
  '#7A655D', // Weathered clay
  '#687568', // Pale sage
  '#777160', // Dry grass
  '#636B78', // Dusk steel
  '#7C6A64', // Sandstone dust
] as const;

const NEUTRAL_STONE_TONE = '#706C62';

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Returns the canonical V10 political map color for any faction ID.
 * Guarantees strong neighbor differentiation and comfortable saturation across
 * the 2D map, 3D relief terrain, battle uniforms, banners, and UI panels.
 */
export function getPoliticalMapColor(factionId: string, isNeutral = false): string {
  if (HISTORICAL_STATE_COLORS[factionId]) return HISTORICAL_STATE_COLORS[factionId];
  if (isNeutral) return NEUTRAL_STONE_TONE;
  return FALLBACK_HISTORICAL_TONES[hashString(factionId) % FALLBACK_HISTORICAL_TONES.length];
}

/**
 * Subtle tonal modifier for internal provinces within an empire so administrative
 * divisions read naturally without breaking imperial color unity.
 */
export function getInternalProvinceTint(baseHex: string, variantIndex: number): string {
  const offsets = [0.05, -0.04, 0.025, -0.055, 0.06, -0.025, 0.015, -0.045];
  const delta = offsets[variantIndex % offsets.length];
  const clean = baseHex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const adj = (c: number) => Math.max(0, Math.min(255, Math.round(c + 255 * delta)));
  return `#${adj(r).toString(16).padStart(2, '0')}${adj(g).toString(16).padStart(2, '0')}${adj(b).toString(16).padStart(2, '0')}`;
}

/** Restrained cartographic hierarchy tokens (thin clean borders, no glow clutter). */
export const MAP_BACKDROP_COLORS = {
  oceanDeep: 0x32485c,
  oceanShallow: 0x456178,
  parchmentBg: 0xc2baa9,
  empireBorder: 0x1a1713,       // Thin crisp international border
  provinceBorder: 0xd6cdb8,     // Subtle curved internal administrative boundary
  provinceBorderDark: 0x221e19, // Quiet seam for legibility on lighter ochre/green states
  selectedHighlight: 0xd9be72,  // Clean antique brass selection highlight
  routeLine: 0xd4b668,          // Thin non-glowing movement ribbon
  routeHostile: 0xc0554c,       // Attack arrow
  labelInk: '#1A1713',
  labelHalo: 'rgba(232,226,214,0.9)',
} as const;

/** Clean Dummynation-inspired flat slate UI tokens (zero heavy wood textures, zero blur). */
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
