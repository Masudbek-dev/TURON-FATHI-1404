/**
 * V9.1 Internal Province Subdivisions
 *
 * The preserved V4 map represents the Timurid Empire, Ottoman Empire, Golden Horde,
 * and Ming Dynasty as single outer SVG polygons inside the 80-region world.
 * To satisfy internal provincial readability (Samarkand vs Bukhara vs Khiva vs Herat
 * vs Balkh vs Tashkent vs Andijan, etc.) WITHOUT altering the 80-region gameplay graph,
 * 161 border markers, or save compatibility, this module defines historically placed
 * internal provinces and clips true Voronoi cells directly inside each parent polygon.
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
}

export interface Point2D {
  x: number;
  y: number;
}

export interface ClippedInternalCell {
  def: InternalProvinceDef;
  polygon: Point2D[];
  /** Internal boundary segments shared with another cell inside the same empire */
  internalEdges: [Point2D, Point2D][];
}

/** Historically grounded internal provinces within major 1404 empires. */
export const INTERNAL_PROVINCES: InternalProvinceDef[] = [
  // === TIMURID EMPIRE (bb: x 327.8–545.3, y 179.3–336.8) ===
  { id: 'tim_samarkand', parentRegionId: 'timurid', name: 'Samarkand', pos: [478, 224], biomeLabel: 'River Valley', isCapital: true, toneIdx: 0 },
  { id: 'tim_bukhara', parentRegionId: 'timurid', name: 'Bukhara', pos: [452, 232], biomeLabel: 'Oasis Plains', toneIdx: 1 },
  { id: 'tim_khiva', parentRegionId: 'timurid', name: 'Khiva', pos: [422, 212], biomeLabel: 'Steppe Delta', toneIdx: 2 },
  { id: 'tim_tashkent', parentRegionId: 'timurid', name: 'Tashkent', pos: [492, 198], biomeLabel: 'Foothills', toneIdx: 3 },
  { id: 'tim_andijan', parentRegionId: 'timurid', name: 'Andijan', pos: [520, 214], biomeLabel: 'Fergana Valley', toneIdx: 4 },
  { id: 'tim_balkh', parentRegionId: 'timurid', name: 'Balkh', pos: [484, 256], biomeLabel: 'Highland Pass', toneIdx: 5 },
  { id: 'tim_herat', parentRegionId: 'timurid', name: 'Herat', pos: [454, 276], biomeLabel: 'Khorasan Plains', toneIdx: 6 },
  { id: 'tim_merv', parentRegionId: 'timurid', name: 'Merv', pos: [428, 254], biomeLabel: 'Desert Oasis', toneIdx: 7 },
  { id: 'tim_tabriz', parentRegionId: 'timurid', name: 'Tabriz', pos: [358, 224], biomeLabel: 'Highland', toneIdx: 1 },
  { id: 'tim_baghdad', parentRegionId: 'timurid', name: 'Baghdad', pos: [354, 268], biomeLabel: 'River Valley', toneIdx: 4 },
  { id: 'tim_isfahan', parentRegionId: 'timurid', name: 'Isfahan', pos: [392, 274], biomeLabel: 'Plateau', toneIdx: 2 },
  { id: 'tim_shiraz', parentRegionId: 'timurid', name: 'Shiraz', pos: [398, 308], biomeLabel: 'Coastal Highland', toneIdx: 5 },
  { id: 'tim_kerman', parentRegionId: 'timurid', name: 'Kerman', pos: [446, 314], biomeLabel: 'Arid Basin', toneIdx: 3 },
  { id: 'tim_kabul', parentRegionId: 'timurid', name: 'Kabul', pos: [512, 266], biomeLabel: 'Mountain', toneIdx: 7 },

  // === OTTOMAN EMPIRE (bb: x 246.5–321.6, y 198–250.3) ===
  { id: 'ott_edirne', parentRegionId: 'ottoman', name: 'Edirne', pos: [262, 209], biomeLabel: 'Plains', isCapital: true, toneIdx: 0 },
  { id: 'ott_bursa', parentRegionId: 'ottoman', name: 'Bursa', pos: [274, 225], biomeLabel: 'Highland', toneIdx: 2 },
  { id: 'ott_ankara', parentRegionId: 'ottoman', name: 'Ankara', pos: [298, 222], biomeLabel: 'Steppe Plateau', toneIdx: 1 },
  { id: 'ott_konya', parentRegionId: 'ottoman', name: 'Konya', pos: [296, 238], biomeLabel: 'Highland', toneIdx: 3 },

  // === GOLDEN HORDE (bb: x 291.7–405.4, y 68.5–206.9) ===
  { id: 'gh_sarai', parentRegionId: 'golden', name: 'Sarai', pos: [368, 152], biomeLabel: 'Volga Steppe', isCapital: true, toneIdx: 0 },
  { id: 'gh_astrakhan', parentRegionId: 'golden', name: 'Astrakhan', pos: [380, 178], biomeLabel: 'Delta Steppe', toneIdx: 2 },
  { id: 'gh_kazan', parentRegionId: 'golden', name: 'Kazan', pos: [360, 102], biomeLabel: 'Forest Steppe', toneIdx: 1 },
  { id: 'gh_crimea', parentRegionId: 'golden', name: 'Crimea', pos: [318, 168], biomeLabel: 'Coastal Steppe', toneIdx: 3 },

  // === MING DYNASTY (bb: x 572.7–861.1, y 129.1–377.3) ===
  { id: 'ming_nanjing', parentRegionId: 'ming', name: 'Nanjing', pos: [792, 258], biomeLabel: 'River Plains', isCapital: true, toneIdx: 0 },
  { id: 'ming_beijing', parentRegionId: 'ming', name: 'Beijing', pos: [778, 178], biomeLabel: 'North Plains', toneIdx: 1 },
  { id: 'ming_xian', parentRegionId: 'ming', name: 'Xi’an', pos: [714, 224], biomeLabel: 'Loess Plateau', toneIdx: 2 },
  { id: 'ming_chengdu', parentRegionId: 'ming', name: 'Chengdu', pos: [662, 268], biomeLabel: 'Basin', toneIdx: 3 },
  { id: 'ming_guangzhou', parentRegionId: 'ming', name: 'Guangzhou', pos: [744, 336], biomeLabel: 'Subtropical Coast', toneIdx: 4 },
  { id: 'ming_hangzhou', parentRegionId: 'ming', name: 'Hangzhou', pos: [814, 294], biomeLabel: 'Coastal Plains', toneIdx: 5 },
  { id: 'ming_lanzhou', parentRegionId: 'ming', name: 'Lanzhou', pos: [646, 200], biomeLabel: 'Corridor Highland', toneIdx: 6 },
];

export function getInternalProvincesForRegion(parentRegionId: string): InternalProvinceDef[] {
  return INTERNAL_PROVINCES.filter((p) => p.parentRegionId === parentRegionId);
}

/**
 * Sutherland-Hodgman half-plane clip: keeps all points p where
 * (p - mid) · normal <= 0 (i.e. closer to site A than site B).
 */
function clipPolygonHalfPlane(poly: Point2D[], mid: Point2D, normal: Point2D): Point2D[] {
  if (poly.length === 0) return [];
  const out: Point2D[] = [];
  const dot = (p: Point2D) => (p.x - mid.x) * normal.x + (p.y - mid.y) * normal.y;

  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = dot(a);
    const db = dot(b);
    const inA = da <= 1e-4;
    const inB = db <= 1e-4;

    if (inA && inB) {
      out.push(b);
    } else if (inA && !inB) {
      const t = da / (da - db);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    } else if (!inA && inB) {
      const t = da / (da - db);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      out.push(b);
    }
  }
  return out;
}

/** Compute exact point-in-polygon check (ray casting) in 2D map coordinates. */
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

/**
 * Generates clipped Voronoi internal province cells inside a parent empire bounding box
 * and extracts internal boundary segments clipped cleanly to the parent empire outline.
 */
export function computeInternalProvinceCells(
  parentRegionId: string,
  parentPolygon: Point2D[]
): ClippedInternalCell[] {
  const defs = getInternalProvincesForRegion(parentRegionId);
  if (defs.length < 2 || parentPolygon.length < 3) return [];

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of parentPolygon) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const pad = 4;
  const bboxPoly: Point2D[] = [
    { x: minX - pad, y: minY - pad },
    { x: maxX + pad, y: minY - pad },
    { x: maxX + pad, y: maxY + pad },
    { x: minX - pad, y: maxY + pad },
  ];

  const cells: ClippedInternalCell[] = [];
  for (let i = 0; i < defs.length; i++) {
    const site = defs[i];
    const sx = site.pos[0];
    const sy = site.pos[1];
    let poly = [...bboxPoly];

    for (let j = 0; j < defs.length; j++) {
      if (i === j) continue;
      const other = defs[j];
      const mid = { x: (sx + other.pos[0]) * 0.5, y: (sy + other.pos[1]) * 0.5 };
      const normal = { x: other.pos[0] - sx, y: other.pos[1] - sy };
      poly = clipPolygonHalfPlane(poly, mid, normal);
      if (poly.length < 3) break;
    }

    // Subdivide each Voronoi edge and keep ONLY sub-segments whose midpoint lies inside parentPolygon
    // so internal borders NEVER bleed outside the empire silhouette!
    const internalEdges: [Point2D, Point2D][] = [];
    for (let e = 0; e < poly.length; e++) {
      const a = poly[e];
      const b = poly[(e + 1) % poly.length];
      // Skip edges hugging outer bounding box
      const nearBox =
        (Math.abs(a.x - (minX - pad)) < 0.2 && Math.abs(b.x - (minX - pad)) < 0.2) ||
        (Math.abs(a.x - (maxX + pad)) < 0.2 && Math.abs(b.x - (maxX + pad)) < 0.2) ||
        (Math.abs(a.y - (minY - pad)) < 0.2 && Math.abs(b.y - (minY - pad)) < 0.2) ||
        (Math.abs(a.y - (maxY + pad)) < 0.2 && Math.abs(b.y - (maxY + pad)) < 0.2);
      if (nearBox) continue;

      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(4, Math.ceil(len / 2.2));
      for (let s = 0; s < steps; s++) {
        const t0 = s / steps;
        const t1 = (s + 1) / steps;
        const p0 = { x: a.x + (b.x - a.x) * t0, y: a.y + (b.y - a.y) * t0 };
        const p1 = { x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1 };
        const mid = { x: (p0.x + p1.x) * 0.5, y: (p0.y + p1.y) * 0.5 };
        if (pointInPolygon(mid, parentPolygon)) {
          internalEdges.push([p0, p1]);
        }
      }
    }

    cells.push({ def: site, polygon: poly, internalEdges });
  }
  return cells;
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
