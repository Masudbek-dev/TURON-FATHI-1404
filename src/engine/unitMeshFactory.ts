import * as THREE from 'three';
import { getHistoricalFlag } from '../data/historicalFlags';
import type { UnitClass } from '../types/game';

/**
 * V10 Historical Scalable Army Formation & Regional Uniform Factory.
 *
 * Replaces small 3–6 figure clusters with large, realistic multi-rank formations
 * (16–30 infantry soldiers, 8–16 cavalrymen per formation, scaled by troop count
 * and editable width/depth) rendered via batched THREE.InstancedMesh draw calls
 * so modest Windows 10 PCs remain smooth.
 *
 * Regional 1404 military identity:
 * - Timurid / Central Asian: conical helmet + turban wrap, lamellar coat, round/kite shield
 * - Ottoman: crimson/burgundy coat, tall tapered cap/helmet
 * - Golden Horde / Steppe: fur-trimmed steppe cap, ochre/leather riding coat
 * - Ming Dynasty: dark iron brigandine, wide-brimmed iron kettle helm
 * - European Feudal: steel bascinet/kettle helm, heater shield
 * - Mamluk / Levant: striped silk turban cap, bronze lamellar tunic
 */

type RegionalStyle = 'timurid' | 'ottoman' | 'steppe' | 'ming' | 'europe' | 'mamluk';

const sharedTexCache = new Map<string, THREE.Texture>();
const sharedMatCache = new Map<string, THREE.Material>();

function getRegionalStyle(factionId: string): RegionalStyle {
  if (['timurid', 'kashmir', 'delhi'].includes(factionId)) return 'timurid';
  if (['ottoman', 'aydin'].includes(factionId)) return 'ottoman';
  if (['golden', 'white', 'chagatai', 'khanate'].includes(factionId)) return 'steppe';
  if (['ming', 'joseon', 'ashikaga', 'daviet'].includes(factionId)) return 'ming';
  if (['mamluk', 'marinid', 'hafsid', 'rasulid', 'hadramaut', 'muscat', 'granada'].includes(factionId)) return 'mamluk';
  return 'europe';
}

function getFlagCanvasTexture(factionId: string, flagKey?: string | null): THREE.Texture {
  const entry = getHistoricalFlag(factionId, flagKey);
  const key = `flag_${entry.id}`;
  const existing = sharedTexCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#4E5A6A';
  ctx.fillRect(0, 0, 96, 64);
  ctx.strokeStyle = '#C8A96A';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 92, 60);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { ...tex.userData, shared: true };
  sharedTexCache.set(key, tex);

  const img = new Image();
  img.onload = () => {
    ctx.clearRect(0, 0, 96, 64);
    ctx.drawImage(img, 0, 0, 96, 64);
    ctx.strokeStyle = '#261f16';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 94, 62);
    tex.needsUpdate = true;
  };
  img.src = entry.src;
  return tex;
}

function getCachedStandardMat(key: string, params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  const existing = sharedMatCache.get(key);
  if (existing) return existing as THREE.MeshStandardMaterial;
  const m = new THREE.MeshStandardMaterial(params);
  m.userData = { ...m.userData, shared: true };
  sharedMatCache.set(key, m);
  return m;
}

// Sculpted medieval helmet profiles by region
function createHelmGeometry(style: RegionalStyle): THREE.LatheGeometry {
  if (style === 'ming') {
    // Wide-brimmed iron kettle hat
    return new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.2),
        new THREE.Vector2(0.11, 0.16),
        new THREE.Vector2(0.17, 0.04),
        new THREE.Vector2(0.31, -0.04),
        new THREE.Vector2(0.28, -0.06),
      ],
      10
    );
  }
  if (style === 'ottoman') {
    // Tall pointed Ottoman cap / börk or turbaned helm
    return new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.34),
        new THREE.Vector2(0.08, 0.27),
        new THREE.Vector2(0.16, 0.1),
        new THREE.Vector2(0.21, -0.04),
        new THREE.Vector2(0.19, -0.07),
      ],
      10
    );
  }
  if (style === 'steppe') {
    // Low fur-brimmed nomadic cap
    return new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.18),
        new THREE.Vector2(0.13, 0.15),
        new THREE.Vector2(0.21, 0.04),
        new THREE.Vector2(0.25, -0.03),
        new THREE.Vector2(0.22, -0.06),
      ],
      10
    );
  }
  // Timurid conical chichak / European bascinet / Mamluk domed steel cap
  return new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.28),
      new THREE.Vector2(0.08, 0.2),
      new THREE.Vector2(0.18, 0.07),
      new THREE.Vector2(0.22, -0.02),
      new THREE.Vector2(0.2, -0.06),
    ],
    10
  );
}

function createHorseBodyGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.01, -0.78),
    new THREE.Vector2(0.22, -0.64),
    new THREE.Vector2(0.32, -0.32),
    new THREE.Vector2(0.29, 0.08),
    new THREE.Vector2(0.34, 0.42),
    new THREE.Vector2(0.24, 0.68),
    new THREE.Vector2(0.01, 0.78),
  ];
  const g = new THREE.LatheGeometry(pts, 8);
  g.rotateX(Math.PI / 2);
  return g;
}

function createTunicGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.29, 0.02),
    new THREE.Vector2(0.22, 0.26),
    new THREE.Vector2(0.19, 0.46),
    new THREE.Vector2(0.27, 0.68),
    new THREE.Vector2(0.14, 0.78),
    new THREE.Vector2(0.01, 0.8),
  ];
  return new THREE.LatheGeometry(pts, 8);
}

function createRoundShieldGeometry(): THREE.CylinderGeometry {
  const g = new THREE.CylinderGeometry(0.28, 0.24, 0.06, 12);
  g.rotateX(Math.PI / 2);
  return g;
}

function createHeaterShieldGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.22, 0.34);
  s.lineTo(0.22, 0.34);
  s.lineTo(0.22, 0.02);
  s.quadraticCurveTo(0.18, -0.26, 0, -0.38);
  s.quadraticCurveTo(-0.18, -0.26, -0.22, 0.02);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false });
}

interface GeoCache {
  tunic: THREE.LatheGeometry;
  horseBody: THREE.LatheGeometry;
  horseNeck: THREE.CylinderGeometry;
  horseHead: THREE.ConeGeometry;
  roundShield: THREE.CylinderGeometry;
  heaterShield: THREE.ExtrudeGeometry;
  head: THREE.SphereGeometry;
  turbanRing: THREE.TorusGeometry;
  spearShaft: THREE.CylinderGeometry;
  spearHead: THREE.ConeGeometry;
  bowArc: THREE.TorusGeometry;
  swordBlade: THREE.BoxGeometry;
  helmByStyle: Record<RegionalStyle, THREE.LatheGeometry>;
}

let geoCache: GeoCache | null = null;

function ensureGeometries(): GeoCache {
  if (geoCache) return geoCache;
  geoCache = {
    tunic: createTunicGeometry(),
    horseBody: createHorseBodyGeometry(),
    horseNeck: new THREE.CylinderGeometry(0.13, 0.22, 0.72, 6),
    horseHead: new THREE.ConeGeometry(0.14, 0.5, 6),
    roundShield: createRoundShieldGeometry(),
    heaterShield: createHeaterShieldGeometry(),
    head: new THREE.SphereGeometry(0.15, 7, 7),
    turbanRing: new THREE.TorusGeometry(0.2, 0.065, 5, 10),
    spearShaft: new THREE.CylinderGeometry(0.025, 0.028, 2.55, 4),
    spearHead: new THREE.ConeGeometry(0.065, 0.32, 4),
    bowArc: new THREE.TorusGeometry(0.26, 0.025, 4, 8, Math.PI),
    swordBlade: new THREE.BoxGeometry(0.045, 0.85, 0.06),
    helmByStyle: {
      timurid: createHelmGeometry('timurid'),
      ottoman: createHelmGeometry('ottoman'),
      steppe: createHelmGeometry('steppe'),
      ming: createHelmGeometry('ming'),
      europe: createHelmGeometry('europe'),
      mamluk: createHelmGeometry('mamluk'),
    },
  };
  return geoCache;
}

const _dummy = new THREE.Object3D();
const _tint = new THREE.Color();

/**
 * Builds a complete scalable medieval formation group using batched InstancedMesh
 * draw calls for high visual troop density and smooth Windows 10 performance.
 */
export function createSculptedUnitGroup(
  type: UnitClass,
  factionId: string,
  colorHex: string,
  flagKey?: string | null,
  troopRatio = 1,
  widthMult = 1,
  depthMult = 1
): THREE.Group {
  const root = new THREE.Group();
  const detailGroup = new THREE.Group();
  detailGroup.name = 'lodDetail';
  const proxyGroup = new THREE.Group();
  proxyGroup.name = 'lodProxy';

  const style = getRegionalStyle(factionId);
  const geo = ensureGeometries();

  const isCav =
    type === 'horse_archers' ||
    type === 'light_cavalry' ||
    type === 'heavy_cavalry' ||
    type === 'armored_cavalry';
  const isHeavy = type === 'armored_cavalry' || type === 'heavy_cavalry' || type === 'shield_infantry';
  const isRanged = type === 'archers' || type === 'crossbowmen' || type === 'horse_archers';
  const hasSpear = type === 'spearmen' || type === 'garrison' || type === 'heavy_cavalry' || type === 'armored_cavalry';
  const hasShield = type === 'shield_infantry' || type === 'spearmen' || type === 'swordsmen';
  const hasSword = type === 'swordsmen' || type === 'light_cavalry';

  const teamMat = getCachedStandardMat(`team_${colorHex}`, { color: colorHex, roughness: 0.66, metalness: 0.06 });
  const skinMat = getCachedStandardMat('skin', { color: 0xcfaa86, roughness: 0.86, metalness: 0.0 });
  const steelMat = getCachedStandardMat('steel', { color: 0x8b929a, roughness: 0.36, metalness: 0.72 });
  const darkIronMat = getCachedStandardMat('iron', { color: 0x45494e, roughness: 0.45, metalness: 0.68 });
  const leatherMat = getCachedStandardMat('leather', { color: 0x5c3e26, roughness: 0.88, metalness: 0.02 });
  const woodMat = getCachedStandardMat('wood', { color: 0x6a4b2e, roughness: 0.9, metalness: 0.0 });
  const brassMat = getCachedStandardMat('brass', { color: 0xc8a962, roughness: 0.38, metalness: 0.7 });
  const ivoryMat = getCachedStandardMat('ivory', { color: 0xe6dcc6, roughness: 0.42, metalness: 0.04 });
  const turbanMat = getCachedStandardMat(
    `turban_${style}`,
    {
      color: style === 'mamluk' ? 0xd8c38c : style === 'ottoman' ? 0xe8dfd0 : style === 'steppe' ? 0x614c38 : 0xe4dccb,
      roughness: 0.88,
      metalness: 0.0,
    }
  );
  const horseCoatMat = getCachedStandardMat(
    type === 'horse_archers' ? 'horse_bay' : type === 'heavy_cavalry' ? 'horse_dark' : 'horse_chestnut',
    { color: type === 'horse_archers' ? 0x6a4a31 : type === 'heavy_cavalry' ? 0x3b2e26 : 0x5b3d28, roughness: 0.84, metalness: 0.02 }
  );

  // Determine scalable formation grid dimensions (actual visible army density!)
  const ratio = Math.max(0.2, Math.min(1, troopRatio));
  const baseCols = isCav ? 6 : 8;
  const baseRows = isCav ? 2 : 3;
  const cols = Math.max(3, Math.round(baseCols * Math.max(0.6, Math.min(1.8, widthMult))));
  const rows = Math.max(2, Math.round(baseRows * Math.max(0.6, Math.min(1.8, depthMult))));
  const spacingX = isCav ? 1.85 : 1.15;
  const spacingZ = isCav ? 2.45 : 1.35;
  const formationW = cols * spacingX;
  const formationD = rows * spacingZ;

  // Distant tactical block proxy (LOD >= far zoom) — cleanly scaled to true formation footprint
  const proxyH = type === 'war_elephant' ? 2.8 : isCav ? 1.8 : 1.35;
  const proxyBlock = new THREE.Mesh(
    new THREE.BoxGeometry(
      type === 'war_elephant' ? 6.5 : Math.max(4.5, formationW),
      proxyH,
      type === 'war_elephant' ? 4.5 : Math.max(2.6, formationD)
    ),
    teamMat
  );
  proxyBlock.position.y = proxyH * 0.5;
  proxyGroup.add(proxyBlock);
  proxyGroup.visible = false;
  root.add(proxyGroup);

  // Soft ground footprint shadow grounding the entire formation
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(
      type === 'war_elephant' ? 6.2 : formationW + 1.4,
      type === 'war_elephant' ? 4.8 : formationD + 1.4
    ),
    getCachedStandardMat('contactShadow', { color: 0x16120e, transparent: true, opacity: 0.24, roughness: 1, depthWrite: false })
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.05;
  root.add(contact);

  // Special hero formations: War Elephants, Battering Rams, Trebuchets/Catapults
  if (type === 'war_elephant') {
    const hideMat = getCachedStandardMat('elephantHide', { color: 0x6c6962, roughness: 0.92 });
    const count = 3;
    for (let i = 0; i < count; i++) {
      const eg = new THREE.Group();
      eg.position.set((i - 1) * 3.1, 0, i === 1 ? -0.6 : 0.4);
      const body = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 8), hideMat);
      body.scale.set(0.92, 0.86, 1.38);
      body.position.set(0, 1.55, 0);
      body.castShadow = true;
      eg.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.75, 9, 7), hideMat);
      head.position.set(0, 1.88, 1.48);
      eg.add(head);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.11, 1.5, 7), hideMat);
      trunk.position.set(0, 1.15, 2.08);
      trunk.rotation.x = 0.35;
      eg.add(trunk);
      for (const s of [-0.58, 0.58]) {
        const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.095, 1.25, 6), ivoryMat);
        tusk.position.set(s * 0.62, 1.45, 2.25);
        tusk.rotation.x = Math.PI * 0.44;
        eg.add(tusk);
      }
      for (const [lx, lz] of [[-0.64, 0.78], [0.64, 0.78], [-0.64, -0.78], [0.64, -0.78]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.15, 7), hideMat);
        leg.position.set(lx, 0.58, lz);
        eg.add(leg);
      }
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.85, 2.0), teamMat);
      cloth.position.set(0, 1.85, -0.05);
      eg.add(cloth);
      const howdah = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.78, 0.85, 8), woodMat);
      howdah.position.set(0, 2.65, -0.08);
      eg.add(howdah);
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.06, 5, 10), brassMat);
      trim.rotation.x = Math.PI / 2;
      trim.position.set(0, 3.06, -0.08);
      eg.add(trim);
      detailGroup.add(eg);
    }
    root.add(detailGroup);
  } else if (type === 'battering_ram') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3, 4.0), woodMat);
    frame.position.y = 0.85;
    frame.castShadow = true;
    detailGroup.add(frame);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.3, 4), leatherMat);
    roof.position.y = 2.0;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.0, 1.0, 1.7);
    detailGroup.add(roof);
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 4.8, 8), woodMat);
    log.rotation.x = Math.PI / 2;
    log.position.set(0, 0.95, 0.5);
    detailGroup.add(log);
    const ramHead = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.65, 7), darkIronMat);
    ramHead.rotation.x = Math.PI / 2;
    ramHead.position.set(0, 0.95, 3.0);
    detailGroup.add(ramHead);
    for (const [wx, wz] of [[-1.3, 1.1], [1.3, 1.1], [-1.3, -1.1], [1.3, -1.1]]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.2, 9), woodMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.45, wz);
      detailGroup.add(wheel);
    }
    root.add(detailGroup);
  } else if (type === 'trebuchet' || type === 'catapult') {
    for (const ox of [-2.0, 2.0]) {
      const sg = new THREE.Group();
      sg.position.set(ox, 0, 0);
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.28, 2.8), woodMat);
      base.position.y = 0.18;
      sg.add(base);
      for (const s of [-0.78, 0.78]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, type === 'trebuchet' ? 2.8 : 1.5, 0.22), woodMat);
        post.position.set(s, type === 'trebuchet' ? 1.5 : 0.9, 0);
        sg.add(post);
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.14), woodMat);
        brace.position.set(s, 0.98, 0.72);
        brace.rotation.x = -0.58;
        sg.add(brace);
      }
      const armGroup = new THREE.Group();
      armGroup.name = ox < 0 ? 'siegeArm' : 'siegeArm2';
      armGroup.position.set(0, type === 'trebuchet' ? 2.55 : 1.4, 0);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, type === 'trebuchet' ? 3.8 : 2.6), woodMat);
      beam.position.z = -0.25;
      armGroup.add(beam);
      if (type === 'trebuchet') {
        const counterweight = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.65), darkIronMat);
        counterweight.position.set(0, -0.42, 1.15);
        armGroup.add(counterweight);
      }
      sg.add(armGroup);
      detailGroup.add(sg);
    }
    root.add(detailGroup);
  } else {
    // === BATCHED INSTANCED FORMATION (12–30+ visible soldiers/cavalry per formation!) ===
    const maxSlots = cols * rows;
    const totalFigs = Math.max(4, Math.min(maxSlots, Math.round(maxSlots * ratio)));
    const tunicMesh = new THREE.InstancedMesh(geo.tunic, isHeavy ? steelMat : teamMat, totalFigs);
    const headMesh = new THREE.InstancedMesh(geo.head, skinMat, totalFigs);
    const helmMesh = new THREE.InstancedMesh(
      geo.helmByStyle[style],
      isHeavy ? steelMat : isRanged ? leatherMat : darkIronMat,
      totalFigs
    );
    const useTurban = style === 'timurid' || style === 'ottoman' || style === 'mamluk';
    const turbanMesh = useTurban ? new THREE.InstancedMesh(geo.turbanRing, turbanMat, totalFigs) : null;

    const horseBodyMesh = isCav ? new THREE.InstancedMesh(geo.horseBody, horseCoatMat, totalFigs) : null;
    const horseNeckMesh = isCav ? new THREE.InstancedMesh(geo.horseNeck, horseCoatMat, totalFigs) : null;
    const horseHeadMesh = isCav ? new THREE.InstancedMesh(geo.horseHead, horseCoatMat, totalFigs) : null;
    const spearShaftMesh = hasSpear ? new THREE.InstancedMesh(geo.spearShaft, woodMat, totalFigs) : null;
    const spearTipMesh = hasSpear ? new THREE.InstancedMesh(geo.spearHead, steelMat, totalFigs) : null;
    const shieldMesh = hasShield
      ? new THREE.InstancedMesh(
          style === 'europe' ? geo.heaterShield : geo.roundShield,
          type === 'shield_infantry' ? teamMat : leatherMat,
          totalFigs
        )
      : null;
    const bowMesh = isRanged ? new THREE.InstancedMesh(geo.bowArc, woodMat, totalFigs) : null;
    const swordMesh = hasSword ? new THREE.InstancedMesh(geo.swordBlade, steelMat, totalFigs) : null;

    const riderY = isCav ? 1.0 : 0.0;
    let idx = 0;

    for (let r = 0; r < rows && idx < totalFigs; r++) {
      for (let c = 0; c < cols && idx < totalFigs; c++) {
        const jx = (Math.sin(idx * 12.9898) * 0.5) * 0.14;
        const jz = (Math.cos(idx * 78.233) * 0.5) * 0.14;
        const ox = (c - (cols - 1) / 2) * spacingX + jx;
        const oz = (r - (rows - 1) / 2) * spacingZ + jz;
        const sc = 0.94 + ((idx * 7) % 11) * 0.012; // ±6% organic height variation

        if (isCav && horseBodyMesh && horseNeckMesh && horseHeadMesh) {
          _dummy.position.set(ox, 0.85 * sc, oz);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.setScalar(sc);
          _dummy.updateMatrix();
          horseBodyMesh.setMatrixAt(idx, _dummy.matrix);
          _tint.setHex(idx % 3 === 0 ? 0xffffff : idx % 3 === 1 ? 0xd9cfc2 : 0xc4b09a);
          horseBodyMesh.setColorAt(idx, _tint);

          _dummy.position.set(ox, 1.24 * sc, oz + 0.62 * sc);
          _dummy.rotation.set(0.52, 0, 0);
          _dummy.updateMatrix();
          horseNeckMesh.setMatrixAt(idx, _dummy.matrix);

          _dummy.position.set(ox, 1.46 * sc, oz + 0.95 * sc);
          _dummy.rotation.set(Math.PI * 0.68, 0, 0);
          _dummy.updateMatrix();
          horseHeadMesh.setMatrixAt(idx, _dummy.matrix);
        }

        _dummy.position.set(ox, (riderY + 0.36) * sc, oz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(sc);
        _dummy.updateMatrix();
        tunicMesh.setMatrixAt(idx, _dummy.matrix);

        _dummy.position.set(ox, (riderY + 1.25) * sc, oz);
        _dummy.updateMatrix();
        headMesh.setMatrixAt(idx, _dummy.matrix);

        _dummy.position.set(ox, (riderY + 1.38) * sc, oz);
        _dummy.updateMatrix();
        helmMesh.setMatrixAt(idx, _dummy.matrix);

        if (turbanMesh) {
          _dummy.position.set(ox, (riderY + 1.35) * sc, oz);
          _dummy.rotation.set(Math.PI / 2, 0, 0);
          _dummy.updateMatrix();
          turbanMesh.setMatrixAt(idx, _dummy.matrix);
        }

        if (spearShaftMesh && spearTipMesh) {
          const tilt = isCav ? 0.95 : r === 0 ? 0.32 : 0.14;
          _dummy.position.set(ox + 0.27 * sc, (riderY + 1.32) * sc, oz + 0.16 * sc);
          _dummy.rotation.set(tilt, 0, 0);
          _dummy.updateMatrix();
          spearShaftMesh.setMatrixAt(idx, _dummy.matrix);

          _dummy.position.set(
            ox + 0.27 * sc,
            (riderY + (isCav ? 1.98 : 2.52)) * sc,
            oz + (isCav ? 1.22 : 0.16 + Math.sin(tilt) * 1.2) * sc
          );
          _dummy.rotation.set(tilt, 0, 0);
          _dummy.updateMatrix();
          spearTipMesh.setMatrixAt(idx, _dummy.matrix);
        }

        if (shieldMesh) {
          _dummy.position.set(ox - 0.25 * sc, (riderY + 0.85) * sc, oz + 0.23 * sc);
          _dummy.rotation.set(0, 0, 0);
          _dummy.updateMatrix();
          shieldMesh.setMatrixAt(idx, _dummy.matrix);
        }

        if (bowMesh) {
          _dummy.position.set(ox + 0.24 * sc, (riderY + 0.96) * sc, oz + 0.26 * sc);
          _dummy.rotation.set(0, 0, Math.PI / 2);
          _dummy.updateMatrix();
          bowMesh.setMatrixAt(idx, _dummy.matrix);
        }

        if (swordMesh) {
          _dummy.position.set(ox + 0.28 * sc, (riderY + 1.05) * sc, oz + 0.24 * sc);
          _dummy.rotation.set(0.55, 0, 0);
          _dummy.updateMatrix();
          swordMesh.setMatrixAt(idx, _dummy.matrix);
        }

        idx++;
      }
    }

    const finalize = (m: THREE.InstancedMesh | null, shadow = false) => {
      if (!m) return;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
      m.castShadow = shadow;
      detailGroup.add(m);
    };

    finalize(tunicMesh, true);
    finalize(headMesh, false);
    finalize(helmMesh, false);
    finalize(turbanMesh, false);
    finalize(horseBodyMesh, true);
    finalize(horseNeckMesh, false);
    finalize(horseHeadMesh, false);
    finalize(spearShaftMesh, false);
    finalize(spearTipMesh, false);
    finalize(shieldMesh, false);
    finalize(bowMesh, false);
    finalize(swordMesh, false);

    root.add(detailGroup);
  }

  // Tall historical standard/banner anchored behind formation center
  const poleH = isCav ? 4.4 : 3.9;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, poleH, 6), woodMat);
  pole.position.set(0, poleH * 0.5, -0.45);
  root.add(pole);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 7), brassMat);
  finial.position.set(0, poleH + 0.06, -0.45);
  root.add(finial);
  const bannerTex = getFlagCanvasTexture(factionId, flagKey);
  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 1.0),
    new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide })
  );
  cloth.position.set(0.78, poleH - 0.52, -0.45);
  cloth.name = 'bannerCloth';
  root.add(cloth);

  return root;
}
