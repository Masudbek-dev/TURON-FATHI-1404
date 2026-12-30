import rawFlags from './rawFlags.json';

export type FlagConfidence = 'DOCUMENTED FACT' | 'SCHOLARLY RECONSTRUCTION' | 'UNCERTAIN';
export type FlagAssetKind = 'embedded-archive' | 'scholarly-svg';
export type FlagAssetType = 'flag' | 'military_standard' | 'tamga' | 'ruler_banner';

export interface HistoricalFlagEntry {
  id: string;
  factionName: string;
  period: string;
  src: string;
  kind: FlagAssetKind;
  assetType?: FlagAssetType;
  confidence: FlagConfidence;
  source: string;
  notes: string;
}

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

/**
 * Clean heraldic SVG reconstructions grounded strictly in documented medieval evidence
 * (NO AI-generated historical flags, NO modern national flags).
 */
const SVG_RECONSTRUCTIONS = {
  // Golden Horde (Ulus of Jochi): taraq/bow-form dynastic tamga + crescent on ochre-ivory field
  golden: svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 64">
      <rect width="96" height="64" fill="#B88B44"/>
      <rect x="4" y="4" width="88" height="56" fill="none" stroke="#3D2B14" stroke-width="2.5"/>
      <path d="M48 16 C39 16 33 23 33 32 C33 41 39 48 48 48 C43 45 40 39 40 32 C40 25 43 19 48 16 Z" fill="#F2E6CE"/>
      <path d="M56 20 L66 20 L66 24 L62 24 L62 40 L67 40 L67 44 L55 44 L55 40 L58 40 L58 24 L56 24 Z" fill="#2B1D0E"/>
      <path d="M50 30 L72 30 L72 34 L50 34 Z" fill="#2B1D0E"/>
    </svg>
  `),
  // Ottoman Interregnum (1402-1404): burgundy sancak cloth referencing early horse-tail tugh authority (NOT modern flag)
  ottoman: svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 64">
      <rect width="96" height="64" fill="#752E3A"/>
      <rect x="4" y="4" width="88" height="56" fill="none" stroke="#C8A96A" stroke-width="2"/>
      <rect x="46" y="12" width="4" height="40" fill="#C8A96A"/>
      <circle cx="48" cy="14" r="4" fill="#C8A96A"/>
      <path d="M36 22 Q48 18 60 22 L56 36 Q48 31 40 36 Z" fill="#E8DCC4"/>
      <path d="M40 36 L34 50 M48 34 L48 51 M56 36 L62 50" stroke="#E8DCC4" stroke-width="2.2" stroke-linecap="round"/>
    </svg>
  `),
  // White Horde (Aq Orda): pale bone-ivory steppe standard with dark tamga mark
  white: svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 64">
      <rect width="96" height="64" fill="#D4CCC0"/>
      <rect x="4" y="4" width="88" height="56" fill="none" stroke="#5B4D3F" stroke-width="2"/>
      <circle cx="48" cy="32" r="14" fill="none" stroke="#4D423A" stroke-width="3"/>
      <path d="M48 18 L48 46 M36 32 L60 32" stroke="#4D423A" stroke-width="2.5"/>
    </svg>
  `),
  // Chagatai Khanate: muted plum-violet field with stylized circular tamga emblem
  chagatai: svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 64">
      <rect width="96" height="64" fill="#6E5B7B"/>
      <rect x="4" y="4" width="88" height="56" fill="none" stroke="#D1B784" stroke-width="2"/>
      <circle cx="48" cy="32" r="13" fill="none" stroke="#EFE4CE" stroke-width="2.6"/>
      <circle cx="48" cy="32" r="4" fill="#D1B784"/>
    </svg>
  `),
  // France (Valois, Charles VI, 1404): documented three golden fleurs-de-lis on blue (adopted c. 1376)
  france: svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 64">
      <rect width="96" height="64" fill="#2C446E"/>
      <rect x="3" y="3" width="90" height="58" fill="none" stroke="#C8A96A" stroke-width="1.5"/>
      <g fill="#DEC06A">
        <path d="M32 14 C35 20 35 25 32 29 C29 25 29 20 32 14 M24 22 C28 21 31 23 32 27 C27 27 24 25 24 22 M40 22 C36 21 33 23 32 27 C37 27 40 25 40 22"/>
        <path d="M64 14 C67 20 67 25 64 29 C61 25 61 20 64 14 M56 22 C60 21 63 23 64 27 C59 27 56 25 56 22 M72 22 C68 21 65 23 64 27 C69 27 72 25 72 22"/>
        <path d="M48 34 C51 40 51 45 48 49 C45 45 45 40 48 34 M40 42 C44 41 47 43 48 47 C43 47 40 45 40 42 M56 42 C52 41 49 43 48 47 C53 47 56 45 56 42"/>
      </g>
    </svg>
  `),
  // Republic of Venice: restrained crimson-burgundy banner with golden border band (Mark lion simplified mark)
  venice: svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 64">
      <rect width="96" height="64" fill="#6D333E"/>
      <rect x="4" y="4" width="88" height="56" fill="none" stroke="#C8A65E" stroke-width="2.5"/>
      <rect x="14" y="18" width="68" height="28" fill="none" stroke="#C8A65E" stroke-width="1.5"/>
      <circle cx="48" cy="32" r="9" fill="#C8A65E"/>
      <path d="M43 32 L53 32 M48 27 L48 37" stroke="#6D333E" stroke-width="2.2"/>
    </svg>
  `),
  // Byzantine Empire (Palaiologos, Manuel II, 1404): documented red cross & four golden B firesteels
  byzantium: svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 64">
      <rect width="96" height="64" fill="#712E3B"/>
      <rect x="42" y="0" width="12" height="64" fill="#D4AF5A"/>
      <rect x="0" y="26" width="96" height="12" fill="#D4AF5A"/>
      <g fill="#D4AF5A" font-family="Georgia,serif" font-weight="bold" font-size="14" text-anchor="middle">
        <text x="21" y="19">B</text><text x="75" y="19">B</text>
        <text x="21" y="53">B</text><text x="75" y="53">B</text>
      </g>
    </svg>
  `),
  // Grand Duchy of Moscow / medieval Rus' princely standard (restrained geometric cross banner)
  moscow: svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 64">
      <rect width="96" height="64" fill="#6D4B5A"/>
      <rect x="4" y="4" width="88" height="56" fill="none" stroke="#D2B47C" stroke-width="2"/>
      <path d="M48 14 L48 50 M34 26 L62 26 M40 42 L56 42" stroke="#EDE2CE" stroke-width="3"/>
    </svg>
  `),
  // Kingdom of Poland (Jagiellon 1404): muted heraldic field with crowned shield silhouette
  poland: svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 64">
      <rect width="96" height="64" fill="#7A4452"/>
      <rect x="4" y="4" width="88" height="56" fill="none" stroke="#D6C8B2" stroke-width="2"/>
      <path d="M36 16 L60 16 L60 36 C60 44 48 50 48 50 C48 50 36 44 36 36 Z" fill="#EFE7DA"/>
      <path d="M42 26 L45 20 L48 25 L51 20 L54 26 Z" fill="#C4A052"/>
    </svg>
  `),
  // Generic scholarly fallback heraldic pennant for unverified minor principalities
  fallback: svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 64">
      <rect width="96" height="64" fill="#5D4F69"/>
      <rect x="4" y="4" width="88" height="56" fill="none" stroke="#BFA77A" stroke-width="2"/>
      <path d="M48 18 L60 32 L48 46 L36 32 Z" fill="none" stroke="#E2D6C0" stroke-width="2.2"/>
    </svg>
  `),
};

const embedded = rawFlags as Record<string, string>;

/**
 * Centralized Historical Flag Asset Registry for Turon Fathi: 1404 (V9.0).
 * Every faction uses the exact same verified asset across 2D map, 3D terrain, army banners, and UI panels.
 */
export const HISTORICAL_FLAG_REGISTRY: Record<string, HistoricalFlagEntry> = {
  timurid: {
    id: 'timurid',
    factionName: 'Timurid Empire (Amir Temur)',
    period: 'c. 1370–1405',
    src: embedded.timurid,
    kind: 'embedded-archive',
    assetType: 'tamga',
    confidence: 'SCHOLARLY RECONSTRUCTION',
    source: 'Timurid numismatic coinage bearing three-annulets tamga (studied by Yuka Kadoi, Beiträge zur islamischen Kunst und Archäologie); preserved V4/V7.1 archive PNG.',
    notes: 'Scholarly note: the three-annulets symbol is verified on Timurid coinage, though attributing it directly to the 1375 Catalan Atlas (BnF Ms. Espagnol 30) is a modern misconception — that map depicts earlier Mongol/Yuan motifs.',
  },
  ming: {
    id: 'ming',
    factionName: 'Ming Dynasty (Yongle Emperor)',
    period: 'c. 1402–1424',
    src: embedded.ming,
    kind: 'embedded-archive',
    assetType: 'ruler_banner',
    confidence: 'SCHOLARLY RECONSTRUCTION',
    source: 'Ming Shilu (Veritable Records), Wubei Zhi (1621), and imperial procession scrolls (Departure Herald); preserved V4/V7.1 archive PNG.',
    notes: 'Early Ming standards used imperial dragon iconography and Five-Element (Wu Xing) directional colors — distinct from the later 17th-century Qing Eight Banners.',
  },
  hre: {
    id: 'hre',
    factionName: 'Holy Roman Empire (Rupert)',
    period: 'c. 1400–1410',
    src: embedded.hre,
    kind: 'embedded-archive',
    assetType: 'flag',
    confidence: 'DOCUMENTED FACT',
    source: 'Imperial Heraldic Rolls & Reichsadler manuscripts (single/double-headed eagle tradition); preserved V4/V7.1 archive PNG.',
    notes: 'Black eagle on golden ground is well-attested across late-medieval imperial charters and seals.',
  },
  england: {
    id: 'england',
    factionName: 'Kingdom of England (Henry IV)',
    period: '1399–1405',
    src: embedded.england,
    kind: 'embedded-archive',
    assetType: 'ruler_banner',
    confidence: 'DOCUMENTED FACT',
    source: 'Royal Arms of England (quarterly France Ancient/Modern & three lions passant); British Library heraldic manuscripts; preserved V4/V7.1 archive PNG.',
    notes: 'Historical banner used during the Hundred Years’ War period under Henry IV.',
  },
  mamluk: {
    id: 'mamluk',
    factionName: 'Mamluk Sultanate (Nasir Faraj)',
    period: '1399–1412',
    src: embedded.mamluk,
    kind: 'embedded-archive',
    assetType: 'ruler_banner',
    confidence: 'SCHOLARLY RECONSTRUCTION',
    source: 'Mamluk blazonry studies (L. A. Mayer, Saracenic Heraldry) and Catalan Atlas portolan conventions; preserved V4/V7.1 archive PNG.',
    notes: 'Yellow/ochre sultanate banner traditions documented in contemporary Levantine accounts.',
  },
  delhi: {
    id: 'delhi',
    factionName: 'Delhi Sultanate (Mahmud Shah Tughluq)',
    period: 'c. 1394–1413',
    src: embedded.delhi,
    kind: 'embedded-archive',
    assetType: 'military_standard',
    confidence: 'SCHOLARLY RECONSTRUCTION',
    source: 'Catalan Atlas (1375) eastern portolan citations & Tughluq sultanate chronicles; preserved V4/V7.1 archive PNG.',
    notes: 'Stylized banner reflecting contemporary Indo-Islamic chronicle descriptions.',
  },
  ottoman: {
    id: 'ottoman',
    factionName: 'Ottoman Interregnum (1402–1413)',
    period: '1402–1404',
    src: SVG_RECONSTRUCTIONS.ottoman,
    kind: 'scholarly-svg',
    assetType: 'military_standard',
    confidence: 'UNCERTAIN',
    source: 'Early Ottoman chronicles (Aşıkpaşazade, Neşri) & Byzantine accounts (Doukas, Chalkokondyles).',
    notes: 'No standardized red-crescent national flag existed in 1404; rival princes used horse-tail standards (tugh) and varied dynastic sancak banners. This SVG depicts a stylized tugh emblem on burgundy.',
  },
  golden: {
    id: 'golden',
    factionName: 'Golden Horde (Ulus of Jochi)',
    period: 'c. 1339–1404',
    src: SVG_RECONSTRUCTIONS.golden,
    kind: 'scholarly-svg',
    assetType: 'tamga',
    confidence: 'SCHOLARLY RECONSTRUCTION',
    source: 'Angelino Dulcert portolan chart (1339), Catalan Atlas (1375, BnF Ms. Espagnol 30), Libro del Conoscimiento (c. 1385), and Jochid coinage tamgas.',
    notes: 'Combines the documented crescent motif and stylized Jochid dynastic tamga recorded by European merchants and Sarai coinage.',
  },
  white: {
    id: 'white',
    factionName: 'White Horde (Aq Orda)',
    period: 'c. 1404',
    src: SVG_RECONSTRUCTIONS.white,
    kind: 'scholarly-svg',
    assetType: 'tamga',
    confidence: 'UNCERTAIN',
    source: 'Regional Jochid clan tamga studies; no surviving 1404 cloth banner.',
    notes: 'Pale bone-ivory standard indicating Aq Orda designation with simplified dynastic seal geometry.',
  },
  chagatai: {
    id: 'chagatai',
    factionName: 'Chagatai / Moghulistan Khanate',
    period: 'c. 1404',
    src: SVG_RECONSTRUCTIONS.chagatai,
    kind: 'scholarly-svg',
    assetType: 'tamga',
    confidence: 'UNCERTAIN',
    source: 'Chagatayid numismatic circular tamga motifs (no surviving textile banner).',
    notes: 'Restrained scholarly reconstruction used for battlefield/map identification.',
  },
  france: {
    id: 'france',
    factionName: 'Kingdom of France (Charles VI)',
    period: 'c. 1376–1404',
    src: SVG_RECONSTRUCTIONS.france,
    kind: 'scholarly-svg',
    assetType: 'ruler_banner',
    confidence: 'DOCUMENTED FACT',
    source: 'France Moderne royal arms (three golden fleurs-de-lis on blue, adopted c. 1376 under Charles V); BnF Armorials.',
    notes: 'Well-attested royal standard during the reign of Charles VI.',
  },
  venice: {
    id: 'venice',
    factionName: 'Republic of Venice (Doge Michele Steno)',
    period: '1400–1413',
    src: SVG_RECONSTRUCTIONS.venice,
    kind: 'scholarly-svg',
    assetType: 'flag',
    confidence: 'SCHOLARLY RECONSTRUCTION',
    source: 'Museo Correr historical banner collections (Lion of Saint Mark crimson-and-gold tradition).',
    notes: 'Simplified heraldic representation retaining documented Venetian crimson and gold framing.',
  },
  byzantium: {
    id: 'byzantium',
    factionName: 'Byzantine Empire (Manuel II Palaiologos)',
    period: '1391–1425',
    src: SVG_RECONSTRUCTIONS.byzantium,
    kind: 'scholarly-svg',
    assetType: 'flag',
    confidence: 'DOCUMENTED FACT',
    source: 'Libro del Conoscimiento (c. 1385) & Palaiologan imperial cross with four B firesteels (tetragrammic cross).',
    notes: 'Widely documented late-Byzantine imperial banner motif.',
  },
  moscow: {
    id: 'moscow',
    factionName: 'Grand Principality of Moscow (Vasily I)',
    period: '1389–1425',
    src: SVG_RECONSTRUCTIONS.moscow,
    kind: 'scholarly-svg',
    assetType: 'military_standard',
    confidence: 'UNCERTAIN',
    source: 'Medieval Rus’ chronicle accounts of princely banners (styag) carrying cross emblems.',
    notes: 'Simplified cross reconstruction; exact cloth color for Vasily I varied by regiment.',
  },
  poland: {
    id: 'poland',
    factionName: 'Kingdom of Poland (Władysław II Jagiełło)',
    period: '1386–1434',
    src: SVG_RECONSTRUCTIONS.poland,
    kind: 'scholarly-svg',
    assetType: 'ruler_banner',
    confidence: 'SCHOLARLY RECONSTRUCTION',
    source: 'Banderia Prutenorum (Jan Długosz, 1448) documenting late-medieval Polish royal banners.',
    notes: 'Simplified crowned shield emblem representing royal heraldry prior to 1410.',
  },
};

export const FALLBACK_FLAG_ENTRY: HistoricalFlagEntry = {
  id: 'fallback',
  factionName: 'Regional Principality',
  period: 'c. 1404',
  src: SVG_RECONSTRUCTIONS.fallback,
  kind: 'scholarly-svg',
  assetType: 'military_standard',
  confidence: 'UNCERTAIN',
  source: 'No surviving 1404 regional flag identified; neutral heraldic diamond placeholder.',
  notes: 'Clearly marked as uncertain scholarly placeholder to avoid inventing unsupported historical emblems.',
};

/** Resolve the verified flag asset entry for any faction ID or flagKey. */
export function getHistoricalFlag(factionId: string, flagKey?: string | null): HistoricalFlagEntry {
  if (HISTORICAL_FLAG_REGISTRY[factionId]) return HISTORICAL_FLAG_REGISTRY[factionId];
  if (flagKey && HISTORICAL_FLAG_REGISTRY[flagKey]) return HISTORICAL_FLAG_REGISTRY[flagKey];
  return FALLBACK_FLAG_ENTRY;
}

/** Resolve all registry entries as an array for Codex attribution & testing. */
export function getAllHistoricalFlags(): HistoricalFlagEntry[] {
  return Object.values(HISTORICAL_FLAG_REGISTRY);
}
