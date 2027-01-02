/**
 * V10 Organic Curved Internal Province Boundaries & Capital Anchors
 *
 * Replaces straight-line Voronoi triangles with geographically grounded,
 * Catmull-Rom smoothed administrative boundary curves modeled on major rivers
 * (Amu Darya, Syr Darya, Zeravshan, Helmand, Tigris/Euphrates, Volga, Yangtze,
 * Yellow River) and mountain ridges (Pamir, Hindu Kush, Kopet Dag, Zagros).
 *
 * CRITICAL HISTORICAL FIX: Timurid Empire capital is strictly SAMARKAND [482, 224],
 * NOT Merv [428, 254].
 *
 * Preserves the 80-region gameplay graph and save compatibility untouched.
 * See PROVINCE_MIGRATION_V10.md for the full migration plan.
 */

export interface InternalProvinceDef {
  id: string;
  parentRegionId: string;
  name: string;
  /** Approximate V4 map coordinates (0..997.2 x 0..504) strictly inside parent polygon */
  pos: [number, number];
  biomeLabel: string;
  isCapital?: boolean;
  toneIdx: number;
  specialty?: string;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface OrganicBorderCurve {
  id: string;
  parentRegionId: string;
  /** Geographic rationale (river, mountain ridge, valley divide) */
  geographyNote: string;
  /** Control points in V4 map coordinates (smoothed into organic curves via Catmull-Rom) */
  controlPoints: [number, number][];
}

export interface ClippedInternalCell {
  def: InternalProvinceDef;
  polygon: Point2D[];
  /** Smooth curved internal boundary segments clipped strictly inside parentPolygon */
  internalEdges: [Point2D, Point2D][];
}

/** Exact historical empire capital coordinates on the V4 map canvas. */
export const EMPIRE_CAPITALS: Record<string, { name: string; pos: [number, number] }> = {
  timurid: { name: 'Samarkand', pos: [482, 224] },
  ottoman: { name: 'Edirne', pos: [262, 209] },
  golden: { name: 'Sarai', pos: [368, 152] },
  ming: { name: 'Nanjing', pos: [792, 258] },
};

/** Historically grounded internal provinces inside major 1404 empires. */
export const INTERNAL_PROVINCES: InternalProvinceDef[] = [
  // === TIMURID EMPIRE (bb: x 327.8–545.3, y 179.3–336.8) ===
  // Capital is strictly SAMARKAND — NOT Merv!
  { id: 'tim_samarkand', parentRegionId: 'timurid', name: 'Samarqand', pos: [482, 224], biomeLabel: 'Zeravshan Valley', isCapital: true, toneIdx: 0, specialty: 'Imperial Capital & Craft' },
  { id: 'tim_bukhara', parentRegionId: 'timurid', name: 'Bukhara', pos: [452, 226], biomeLabel: 'Oasis Plains', toneIdx: 1, specialty: 'Silk Trade & Scholarship' },
  { id: 'tim_khiva', parentRegionId: 'timurid', name: 'Khiva', pos: [418, 214], biomeLabel: 'Khwarazm Delta', toneIdx: 2, specialty: 'Irrigated Agriculture' },
  { id: 'tim_urganch', parentRegionId: 'timurid', name: 'Urganch', pos: [406, 198], biomeLabel: 'Lower Amu Darya', toneIdx: 5, specialty: 'Steppe Crossroads' },
  { id: 'tim_tashkent', parentRegionId: 'timurid', name: 'Tashkent', pos: [494, 196], biomeLabel: 'Chirchiq Foothills', toneIdx: 3, specialty: 'Northern Garrison' },
  { id: 'tim_andijan', parentRegionId: 'timurid', name: 'Andijan', pos: [522, 212], biomeLabel: 'Fergana Valley', toneIdx: 4, specialty: 'Horse Breeding & Orchards' },
  { id: 'tim_balkh', parentRegionId: 'timurid', name: 'Balkh', pos: [486, 256], biomeLabel: 'Bactrian Plains', toneIdx: 5, specialty: 'Highland Pass Hub' },
  { id: 'tim_herat', parentRegionId: 'timurid', name: 'Herat', pos: [454, 276], biomeLabel: 'Hari Rud Valley', toneIdx: 6, specialty: 'Khorasan Court & Trade' },
  { id: 'tim_merv', parentRegionId: 'timurid', name: 'Merv', pos: [426, 254], biomeLabel: 'Murghab Oasis', toneIdx: 7, specialty: 'Desert Caravan Post' },
  { id: 'tim_tabriz', parentRegionId: 'timurid', name: 'Tabriz', pos: [358, 224], biomeLabel: 'Azerbaijan Highlands', toneIdx: 1, specialty: 'Western Silk Entrepot' },
  { id: 'tim_baghdad', parentRegionId: 'timurid', name: 'Baghdad', pos: [354, 268], biomeLabel: 'Tigris River Valley', toneIdx: 4, specialty: 'River Granaries' },
  { id: 'tim_isfahan', parentRegionId: 'timurid', name: 'Isfahan', pos: [392, 272], biomeLabel: 'Persian Plateau', toneIdx: 2, specialty: 'Metalwork & Textiles' },
  { id: 'tim_shiraz', parentRegionId: 'timurid', name: 'Shiraz', pos: [398, 306], biomeLabel: 'Fars Highlands', toneIdx: 5, specialty: 'Gulf Trade Approach' },
  { id: 'tim_kerman', parentRegionId: 'timurid', name: 'Kerman', pos: [446, 312], biomeLabel: 'Arid Basin', toneIdx: 3, specialty: 'Caravan & Copper' },
  { id: 'tim_kabul', parentRegionId: 'timurid', name: 'Kabul', pos: [514, 266], biomeLabel: 'Hindu Kush Pass', toneIdx: 7, specialty: 'Mountain Gate to India' },

  // === OTTOMAN EMPIRE (bb: x 246.5–321.6, y 198–250.3) ===
  { id: 'ott_edirne', parentRegionId: 'ottoman', name: 'Edirne', pos: [262, 209], biomeLabel: 'Thracian Plains', isCapital: true, toneIdx: 0 },
  { id: 'ott_bursa', parentRegionId: 'ottoman', name: 'Bursa', pos: [274, 225], biomeLabel: 'Bithynian Hills', toneIdx: 2 },
  { id: 'ott_ankara', parentRegionId: 'ottoman', name: 'Ankara', pos: [298, 222], biomeLabel: 'Anatolian Plateau', toneIdx: 1 },
  { id: 'ott_konya', parentRegionId: 'ottoman', name: 'Konya', pos: [296, 238], biomeLabel: 'Central Highlands', toneIdx: 3 },

  // === GOLDEN HORDE (bb: x 291.7–405.4, y 68.5–206.9) ===
  { id: 'gh_sarai', parentRegionId: 'golden', name: 'Sarai', pos: [368, 152], biomeLabel: 'Volga Steppe', isCapital: true, toneIdx: 0 },
  { id: 'gh_astrakhan', parentRegionId: 'golden', name: 'Astrakhan', pos: [380, 178], biomeLabel: 'Volga Delta', toneIdx: 2 },
  { id: 'gh_kazan', parentRegionId: 'golden', name: 'Kazan', pos: [360, 102], biomeLabel: 'Forest Steppe', toneIdx: 1 },
  { id: 'gh_crimea', parentRegionId: 'golden', name: 'Crimea', pos: [318, 168], biomeLabel: 'Black Sea Steppe', toneIdx: 3 },

  // === MING DYNASTY (bb: x 572.7–861.1, y 129.1–377.3) ===
  { id: 'ming_nanjing', parentRegionId: 'ming', name: 'Nanjing', pos: [792, 258], biomeLabel: 'Yangtze Plains', isCapital: true, toneIdx: 0 },
  { id: 'ming_beijing', parentRegionId: 'ming', name: 'Beijing', pos: [778, 178], biomeLabel: 'North China Plain', toneIdx: 1 },
  { id: 'ming_xian', parentRegionId: 'ming', name: 'Xi’an', pos: [714, 224], biomeLabel: 'Loess Plateau', toneIdx: 2 },
  { id: 'ming_chengdu', parentRegionId: 'ming', name: 'Chengdu', pos: [662, 268], biomeLabel: 'Sichuan Basin', toneIdx: 3 },
  { id: 'ming_guangzhou', parentRegionId: 'ming', name: 'Guangzhou', pos: [744, 336], biomeLabel: 'Pearl River Delta', toneIdx: 4 },
  { id: 'ming_hangzhou', parentRegionId: 'ming', name: 'Hangzhou', pos: [814, 294], biomeLabel: 'Jiangnan Coast', toneIdx: 5 },
  { id: 'ming_lanzhou', parentRegionId: 'ming', name: 'Lanzhou', pos: [646, 200], biomeLabel: 'Hexi Corridor', toneIdx: 6 },
];

/**
 * Hand-crafted, geographically plausible curved administrative boundary lines.
 * NO Voronoi tessellation, NO straight triangular edges!
 */
export const ORGANIC_INTERNAL_CURVES: OrganicBorderCurve[] = [
  // === TIMURID EMPIRE: natural river & ridge divisions ===
  {
    id: 'tim_amu_darya',
    parentRegionId: 'timurid',
    geographyNote: 'Amu Darya river arc dividing Transoxiana (Samarqand/Bukhara/Tashkent/Andijan) from Khorasan (Merv/Herat/Balkh)',
    controlPoints: [[392, 232], [412, 238], [434, 240], [456, 242], [478, 244], [502, 245], [526, 239], [546, 234]],
  },
  {
    id: 'tim_khwarazm_split',
    parentRegionId: 'timurid',
    geographyNote: 'Lower Amu Darya oasis curve separating Khiva/Urganch from Bukhara',
    controlPoints: [[432, 182], [436, 198], [432, 214], [438, 229], [434, 240]],
  },
  {
    id: 'tim_urganch_khiva',
    parentRegionId: 'timurid',
    geographyNote: 'Delta channel separating Urganch (north) from Khiva (south)',
    controlPoints: [[386, 204], [402, 209], [418, 204], [434, 206]],
  },
  {
    id: 'tim_zeravshan_divide',
    parentRegionId: 'timurid',
    geographyNote: 'Curved oasis boundary separating Bukhara from Samarqand',
    controlPoints: [[466, 206], [463, 218], [469, 229], [467, 243]],
  },
  {
    id: 'tim_syr_darya_tashkent',
    parentRegionId: 'timurid',
    geographyNote: 'Turkestan foothills separating Tashkent from Samarqand & Fergana',
    controlPoints: [[464, 184], [466, 198], [478, 209], [496, 211], [516, 198], [532, 188]],
  },
  {
    id: 'tim_fergana_ridge',
    parentRegionId: 'timurid',
    geographyNote: 'Pamir-Alay ridge curving around Andijan / Fergana Valley',
    controlPoints: [[504, 210], [502, 224], [506, 238], [504, 246]],
  },
  {
    id: 'tim_kopet_dag_iran',
    parentRegionId: 'timurid',
    geographyNote: 'Caspian-to-Hormuz divide separating Persia (Isfahan/Shiraz/Tabriz) from Khorasan (Merv/Herat/Kerman)',
    controlPoints: [[402, 235], [408, 252], [414, 268], [420, 286], [424, 308], [428, 334]],
  },
  {
    id: 'tim_merv_herat',
    parentRegionId: 'timurid',
    geographyNote: 'Murghab-Hari Rud divide separating Merv from Herat',
    controlPoints: [[411, 262], [428, 266], [446, 264], [464, 262]],
  },
  {
    id: 'tim_khorasan_balkh',
    parentRegionId: 'timurid',
    geographyNote: 'Band-i Turkestan ridge separating Herat/Merv from Balkh',
    controlPoints: [[468, 243], [464, 256], [470, 270], [466, 286]],
  },
  {
    id: 'tim_hindu_kush_kabul',
    parentRegionId: 'timurid',
    geographyNote: 'Hindu Kush curved pass separating Kabul from Balkh & eastern frontier',
    controlPoints: [[500, 245], [496, 259], [498, 274], [488, 289]],
  },
  {
    id: 'tim_kerman_north',
    parentRegionId: 'timurid',
    geographyNote: 'Dasht-e Lut desert rim separating Kerman from Herat/Balkh',
    controlPoints: [[422, 294], [440, 290], [458, 294], [474, 290], [490, 296]],
  },
  {
    id: 'tim_zagros_baghdad',
    parentRegionId: 'timurid',
    geographyNote: 'Zagros Mountains curved spine separating Baghdad/Mesopotamia from Isfahan/Tabriz',
    controlPoints: [[374, 240], [372, 256], [376, 274], [374, 292], [370, 312]],
  },
  {
    id: 'tim_azerbaijan_south',
    parentRegionId: 'timurid',
    geographyNote: 'Alborz-Azerbaijan ridge separating Tabriz from Baghdad and Isfahan',
    controlPoints: [[332, 244], [352, 242], [373, 244], [394, 248], [412, 246]],
  },
  {
    id: 'tim_fars_isfahan',
    parentRegionId: 'timurid',
    geographyNote: 'Fars highland curve separating Isfahan from Shiraz',
    controlPoints: [[375, 290], [392, 287], [408, 291], [422, 288]],
  },

  // === OTTOMAN EMPIRE ===
  {
    id: 'ott_bosphorus_curve',
    parentRegionId: 'ottoman',
    geographyNote: 'Marmara corridor dividing Thrace (Edirne) from Bithynia (Bursa)',
    controlPoints: [[252, 219], [264, 217], [276, 215], [286, 206]],
  },
  {
    id: 'ott_anatolia_west',
    parentRegionId: 'ottoman',
    geographyNote: 'Sangarius hills separating Bursa from Ankara & Konya',
    controlPoints: [[283, 212], [284, 224], [282, 236], [284, 248]],
  },
  {
    id: 'ott_ankara_konya',
    parentRegionId: 'ottoman',
    geographyNote: 'Salt Lake steppe arc dividing Ankara from Konya',
    controlPoints: [[283, 231], [298, 229], [312, 232], [322, 228]],
  },

  // === GOLDEN HORDE ===
  {
    id: 'gh_volga_kazan',
    parentRegionId: 'golden',
    geographyNote: 'Forest-steppe boundary separating Kazan from Sarai',
    controlPoints: [[312, 126], [336, 128], [360, 124], [386, 128], [404, 124]],
  },
  {
    id: 'gh_sarai_astrakhan',
    parentRegionId: 'golden',
    geographyNote: 'Lower Volga arc separating Sarai from Astrakhan',
    controlPoints: [[346, 166], [366, 163], [384, 168], [402, 164]],
  },
  {
    id: 'gh_don_crimea',
    parentRegionId: 'golden',
    geographyNote: 'Don-Pontic curve separating Crimean Khanate lands from Sarai',
    controlPoints: [[336, 130], [342, 152], [346, 174], [344, 194]],
  },

  // === MING DYNASTY ===
  {
    id: 'ming_yellow_river',
    parentRegionId: 'ming',
    geographyNote: 'Yellow River & Great Wall arc separating Beijing/North Plain from Nanjing & Xi’an',
    controlPoints: [[696, 164], [712, 186], [734, 196], [762, 198], [790, 204], [824, 200]],
  },
  {
    id: 'ming_yangtze_main',
    parentRegionId: 'ming',
    geographyNote: 'Yangtze River valley dividing northern provinces from Chengdu, Hangzhou & Guangzhou',
    controlPoints: [[636, 248], [670, 244], [706, 250], [744, 266], [778, 274], [834, 272]],
  },
  {
    id: 'ming_hexi_divide',
    parentRegionId: 'ming',
    geographyNote: 'Qilian-Loess rim separating Lanzhou from Xi’an & Chengdu',
    controlPoints: [[676, 148], [682, 182], [686, 218], [688, 254], [692, 294]],
  },
  {
    id: 'ming_xian_nanjing',
    parentRegionId: 'ming',
    geographyNote: 'Huai-Central Plains ridge separating Xi’an from Nanjing',
    controlPoints: [[746, 198], [750, 224], [754, 246], [752, 268]],
  },
  {
    id: 'ming_nanling_south',
    parentRegionId: 'ming',
    geographyNote: 'Nanling mountain range curving above Guangzhou & coastal Fujian/Jiangnan',
    controlPoints: [[686, 312], [724, 306], [762, 312], [792, 318], [828, 308]],
  },
];

export function getInternalProvincesForRegion(parentRegionId: string): InternalProvinceDef[] {
  return INTERNAL_PROVINCES.filter((p) => p.parentRegionId === parentRegionId);
}

/** Exact point-in-polygon check (ray casting) in 2D map coordinates. */
export function pointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const intersect = yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Smooth Catmull-Rom spline sampler generating organic curved line points. */
function sampleCatmullRomCurve(pts: [number, number][], samplesPerSegment = 8): Point2D[] {
  if (pts.length < 2) return pts.map(([x, y]) => ({ x, y }));
  const out: Point2D[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < samplesPerSegment; s++) {
      const t = s / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push({ x, y });
    }
  }
  out.push({ x: pts[pts.length - 1][0], y: pts[pts.length - 1][1] });
  return out;
}

/**
 * Generates organic, smooth curved internal border segments clipped cleanly
 * inside parentPolygon. NO straight-line Voronoi triangles!
 */
export function computeOrganicInternalEdges(
  parentRegionId: string,
  parentPolygon: Point2D[]
): [Point2D, Point2D][] {
  if (parentPolygon.length < 3) return [];
  const curves = ORGANIC_INTERNAL_CURVES.filter((c) => c.parentRegionId === parentRegionId);
  const edges: [Point2D, Point2D][] = [];

  for (const curve of curves) {
    const smoothPts = sampleCatmullRomCurve(curve.controlPoints, 8);
    for (let i = 0; i < smoothPts.length - 1; i++) {
      const a = smoothPts[i];
      const b = smoothPts[i + 1];
      const mid = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
      if (pointInPolygon(mid, parentPolygon)) {
        edges.push([a, b]);
      }
    }
  }
  return edges;
}

/**
 * Backwards-compatible wrapper returning province records paired with organic curved edges
 * (NO triangular Voronoi polygons!).
 */
export function computeInternalProvinceCells(
  parentRegionId: string,
  parentPolygon: Point2D[]
): ClippedInternalCell[] {
  const defs = getInternalProvincesForRegion(parentRegionId);
  if (defs.length === 0 || parentPolygon.length < 3) return [];
  const allEdges = computeOrganicInternalEdges(parentRegionId, parentPolygon);
  // Distribute curved edges cleanly on the first cell so callers receive every curved segment once
  return defs.map((def, idx) => ({
    def,
    polygon: [],
    internalEdges: idx === 0 ? allEdges : [],
  }));
}

/** Find the closest internal province inside a parent empire to a given 2D map coordinate. */
export function pickInternalProvince(parentRegionId: string, mapX: number, mapY: number): InternalProvinceDef | null {
  const defs = getInternalProvincesForRegion(parentRegionId);
  if (defs.length === 0) return null;
  let best = defs[0];
  let bestD = Infinity;
  for (const d of defs) {
    const dist = Math.hypot(d.pos[0] - mapX, d.pos[1] - mapY);
    if (dist < bestD) {
      bestD = dist;
      best = d;
    }
  }
  return best;
}

// === V10.1 REAL CENTRAL ASIAN PHYSICAL GEOGRAPHY FEATURES ===
// Aligned to Wikimedia Commons topographic references (Zentralasien_topo.png,
// Central_Asia_Geographical_Map_HUN.svg) in V4 map coordinates (0..997.2 x 0..504).

export interface RiverFeature {
  id: string;
  name: string;
  width: number;
  points: [number, number][];
}

export interface LakeFeature {
  id: string;
  name: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rot: number;
}

export interface MountainRangeFeature {
  id: string;
  name: string;
  peaks: [number, number, number][];
}

export interface DesertFeature {
  id: string;
  name: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rot: number;
}

export const CENTRAL_ASIA_RIVERS: RiverFeature[] = [
  {
    id: 'amu_darya',
    name: 'Amu Darya',
    width: 0.42,
    points: [
      [528, 244], [506, 246], [484, 244], [462, 240], [440, 234],
      [422, 218], [408, 202], [402, 189],
    ],
  },
  {
    id: 'syr_darya',
    name: 'Syr Darya',
    width: 0.38,
    points: [
      [530, 212], [510, 204], [492, 194], [472, 184], [448, 178],
      [424, 176], [409, 182],
    ],
  },
  {
    id: 'zeravshan',
    name: 'Zeravshan',
    width: 0.24,
    points: [[506, 226], [486, 224], [466, 226], [448, 230]],
  },
  {
    id: 'hari_rud',
    name: 'Hari Rud',
    width: 0.22,
    points: [[478, 278], [456, 276], [438, 266], [426, 250]],
  },
  {
    id: 'volga',
    name: 'Volga',
    width: 0.46,
    points: [[364, 92], [358, 118], [364, 144], [374, 166], [386, 186]],
  },
];

export const CENTRAL_ASIA_LAKES: LakeFeature[] = [
  { id: 'aral_sea', name: 'Aral Sea', cx: 405, cy: 184, rx: 12, ry: 10, rot: -0.25 },
  { id: 'balkhash', name: 'Lake Balkhash', cx: 516, cy: 158, rx: 14, ry: 4.5, rot: 0.22 },
  { id: 'issyk_kul', name: 'Issyk-Kul', cx: 544, cy: 194, rx: 6.5, ry: 2.8, rot: -0.1 },
];

export const CENTRAL_ASIA_MOUNTAINS: MountainRangeFeature[] = [
  {
    id: 'hindu_kush',
    name: 'Hindu Kush',
    peaks: [[482, 268, 1.0], [496, 266, 1.25], [510, 262, 1.4], [524, 256, 1.3], [536, 252, 1.15]],
  },
  {
    id: 'pamir',
    name: 'Pamir',
    peaks: [[528, 236, 1.55], [540, 234, 1.75], [534, 246, 1.45], [548, 242, 1.5]],
  },
  {
    id: 'tian_shan',
    name: 'Tian Shan',
    peaks: [[530, 198, 1.2], [544, 190, 1.4], [558, 186, 1.55], [574, 182, 1.45], [590, 178, 1.3]],
  },
  {
    id: 'kopet_dag',
    name: 'Kopet Dag',
    peaks: [[402, 242, 0.78], [414, 248, 0.85], [428, 256, 0.72]],
  },
];

export const CENTRAL_ASIA_DESERTS: DesertFeature[] = [
  { id: 'kyzylkum', name: 'Kyzylkum', cx: 446, cy: 204, rx: 22, ry: 12, rot: -0.22 },
  { id: 'karakum', name: 'Karakum', cx: 416, cy: 232, rx: 20, ry: 11, rot: 0.14 },
];

/** Subset of world capitals shown even at distant zoom (clean overview, zero clutter). */
export const MAJOR_WORLD_CAPITAL_IDS = new Set<string>([
  'timurid',
  'ottoman',
  'golden',
  'ming',
  'mamluk',
  'delhi',
  'france',
  'moscow',
]);

