import * as THREE from 'three';
import { getHistoricalFlag } from '../data/historicalFlags';
import type { UnitClass } from '../types/game';

/**
 * V9.0 Sculpted Medieval Unit & Landmark Geometry Factory.
 * Replaces boxy LEGO-like primitives with tapered Lathe/Extrude silhouettes,
 * realistic multi-part horses, armor pauldrons, curved shields, and verified historical banners.
 * Uses shared material caching & proper texture color spaces for modest PC performance.
 */

const sharedTexCache = new Map<string, THREE.Texture>();
const sharedMatCache = new Map<string, THREE.Material>();

function getFlagCanvasTexture(factionId: string, flagKey?: string | null): THREE.Texture {
  const entry = getHistoricalFlag(factionId, flagKey);
  const key = `flag_${entry.id}`;
  const existing = sharedTexCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#5D4F69';
  ctx.fillRect(0, 0, 96, 64);
  ctx.strokeStyle = '#C8A96A';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 92, 60);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedTexCache.set(key, tex);

  const img = new Image();
  img.onload = () => {
    ctx.clearRect(0, 0, 96, 64);
    ctx.drawImage(img, 0, 0, 96, 64);
    ctx.strokeStyle = '#33281b';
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
  sharedMatCache.set(key, m);
  return m;
}

// Tapered medieval helmet/turban dome profile (LatheGeometry)
function createHelmGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.24),
    new THREE.Vector2(0.09, 0.18),
    new THREE.Vector2(0.18, 0.08),
    new THREE.Vector2(0.21, -0.02),
    new THREE.Vector2(0.19, -0.07),
  ];
  return new THREE.LatheGeometry(pts, 10);
}

// Sculpted horse barrel profile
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
  const g = new THREE.LatheGeometry(pts, 10);
  g.rotateX(Math.PI / 2);
  return g;
}

// Tapered medieval torso / lamellar tunic
function createTunicGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.27, 0.02),
    new THREE.Vector2(0.21, 0.26),
    new THREE.Vector2(0.19, 0.44),
    new THREE.Vector2(0.26, 0.66),
    new THREE.Vector2(0.14, 0.76),
    new THREE.Vector2(0.01, 0.78),
  ];
  return new THREE.LatheGeometry(pts, 8);
}

// Heater / kite shield shape
function createShieldGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.22, 0.34);
  s.lineTo(0.22, 0.34);
  s.lineTo(0.22, 0.02);
  s.quadraticCurveTo(0.18, -0.26, 0, -0.38);
  s.quadraticCurveTo(-0.18, -0.26, -0.22, 0.02);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1 });
}

// Lazy shared geometries
let geoCache: {
  helm: THREE.LatheGeometry;
  tunic: THREE.LatheGeometry;
  horseBody: THREE.LatheGeometry;
  shield: THREE.ExtrudeGeometry;
  head: THREE.SphereGeometry;
  leg: THREE.CylinderGeometry;
  spearShaft: THREE.CylinderGeometry;
  spearHead: THREE.ConeGeometry;
} | null = null;

function ensureGeometries() {
  if (geoCache) return geoCache;
  geoCache = {
    helm: createHelmGeometry(),
    tunic: createTunicGeometry(),
    horseBody: createHorseBodyGeometry(),
    shield: createShieldGeometry(),
    head: new THREE.SphereGeometry(0.15, 8, 8),
    leg: new THREE.CylinderGeometry(0.075, 0.06, 0.56, 6),
    spearShaft: new THREE.CylinderGeometry(0.025, 0.028, 2.25, 5),
    spearHead: new THREE.ConeGeometry(0.065, 0.32, 4),
  };
  return geoCache;
}

export function createSculptedUnitGroup(
  type: UnitClass,
  factionId: string,
  colorHex: string,
  flagKey?: string | null
): THREE.Group {
  const root = new THREE.Group();
  const detailGroup = new THREE.Group();
  detailGroup.name = 'lodDetail';
  const proxyGroup = new THREE.Group();
  proxyGroup.name = 'lodProxy';

  const geo = ensureGeometries();
  const teamMat = getCachedStandardMat(`team_${colorHex}`, { color: colorHex, roughness: 0.62, metalness: 0.08 });
  const skinMat = getCachedStandardMat('skin', { color: 0xcfaa86, roughness: 0.86, metalness: 0.0 });
  const steelMat = getCachedStandardMat('steel', { color: 0x8d949c, roughness: 0.34, metalness: 0.78 });
  const darkIronMat = getCachedStandardMat('iron', { color: 0x45494e, roughness: 0.42, metalness: 0.7 });
  const leatherMat = getCachedStandardMat('leather', { color: 0x5c3e26, roughness: 0.85, metalness: 0.02 });
  const woodMat = getCachedStandardMat('wood', { color: 0x6a4b2e, roughness: 0.9, metalness: 0.0 });
  const brassMat = getCachedStandardMat('brass', { color: 0xc8a962, roughness: 0.36, metalness: 0.74 });
  const horseCoatMat = getCachedStandardMat(
    type === 'horse_archers' ? 'horse_bay' : type === 'heavy_cavalry' ? 'horse_dark' : 'horse_chestnut',
    { color: type === 'horse_archers' ? 0x6a4a31 : type === 'heavy_cavalry' ? 0x3b2e26 : 0x5b3d28, roughness: 0.82, metalness: 0.03 }
  );
  const ivoryMat = getCachedStandardMat('ivory', { color: 0xe6dcc6, roughness: 0.42, metalness: 0.04 });

  // Distant silhouette proxy (LOD >= 2) — readable formation block + banner
  const isCav = type === 'horse_archers' || type === 'light_cavalry' || type === 'heavy_cavalry' || type === 'armored_cavalry';
  const proxyBlock = new THREE.Mesh(
    new THREE.BoxGeometry(isCav ? 3.8 : 4.2, type === 'war_elephant' ? 2.6 : 1.35, isCav ? 2.0 : 1.6),
    teamMat
  );
  proxyBlock.position.y = type === 'war_elephant' ? 1.3 : 0.68;
  proxyGroup.add(proxyBlock);
  proxyGroup.visible = false;
  root.add(proxyGroup);

  // Soft ground contact shadow disc (grounds every regiment flush on terrain)
  const contact = new THREE.Mesh(
    new THREE.CircleGeometry(type === 'war_elephant' ? 2.3 : 2.5, 16),
    getCachedStandardMat('contactShadow', { color: 0x16120e, transparent: true, opacity: 0.28, roughness: 1, depthWrite: false })
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.04;
  root.add(contact);

  // War Elephant (sculpted curved body, tusks, legs, howdah tower with brass trim)
  if (type === 'war_elephant') {
    const hideMat = getCachedStandardMat('elephantHide', { color: 0x6c6962, roughness: 0.92 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 10), hideMat);
    body.scale.set(0.92, 0.86, 1.38);
    body.position.set(0, 1.55, 0);
    body.castShadow = true;
    detailGroup.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.76, 10, 8), hideMat);
    head.position.set(0, 1.88, 1.48);
    head.castShadow = true;
    detailGroup.add(head);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.11, 1.5, 8), hideMat);
    trunk.position.set(0, 1.15, 2.08);
    trunk.rotation.x = 0.35;
    detailGroup.add(trunk);

    for (const s of [-0.58, 0.58]) {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.4, 0.1, 8), hideMat);
      ear.rotation.z = Math.PI / 2;
      ear.position.set(s * 1.15, 1.98, 1.25);
      detailGroup.add(ear);

      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.095, 1.25, 7), ivoryMat);
      tusk.position.set(s * 0.62, 1.45, 2.25);
      tusk.rotation.x = Math.PI * 0.44;
      detailGroup.add(tusk);
    }

    for (const [lx, lz] of [[-0.64, 0.78], [0.64, 0.78], [-0.64, -0.78], [0.64, -0.78]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.15, 8), hideMat);
      leg.position.set(lx, 0.58, lz);
      leg.castShadow = true;
      detailGroup.add(leg);
    }

    // Caparison cloth & wooden howdah
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.85, 2.0), teamMat);
    cloth.position.set(0, 1.85, -0.05);
    detailGroup.add(cloth);
    const howdah = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.78, 0.85, 8), woodMat);
    howdah.position.set(0, 2.65, -0.08);
    howdah.castShadow = true;
    detailGroup.add(howdah);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.06, 6, 12), brassMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.set(0, 3.06, -0.08);
    detailGroup.add(trim);
    root.add(detailGroup);
  } else if (type === 'battering_ram') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.05, 3.1), woodMat);
    frame.position.y = 0.72;
    frame.castShadow = true;
    detailGroup.add(frame);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.65, 1.05, 4), leatherMat);
    roof.position.y = 1.68;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.0, 1.0, 1.75);
    roof.castShadow = true;
    detailGroup.add(roof);
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 3.8, 10), woodMat);
    log.rotation.x = Math.PI / 2;
    log.position.set(0, 0.84, 0.35);
    detailGroup.add(log);
    const ramHead = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.55, 8), darkIronMat);
    ramHead.rotation.x = Math.PI / 2;
    ramHead.position.set(0, 0.84, 2.35);
    detailGroup.add(ramHead);
    for (const [wx, wz] of [[-1.02, 0.9], [1.02, 0.9], [-1.02, -0.9], [1.02, -0.9]]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.16, 10), woodMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.38, wz);
      detailGroup.add(wheel);
    }
    root.add(detailGroup);
  } else if (type === 'trebuchet' || type === 'catapult') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.28, 2.8), woodMat);
    base.position.y = 0.18;
    base.castShadow = true;
    detailGroup.add(base);
    for (const s of [-0.78, 0.78]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, type === 'trebuchet' ? 2.55 : 1.4, 0.22), woodMat);
      post.position.set(s, type === 'trebuchet' ? 1.4 : 0.9, 0);
      post.castShadow = true;
      detailGroup.add(post);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, 0.14), woodMat);
      brace.position.set(s, 0.95, 0.72);
      brace.rotation.x = -0.58;
      detailGroup.add(brace);
    }
    const armGroup = new THREE.Group();
    armGroup.name = 'siegeArm';
    armGroup.position.set(0, type === 'trebuchet' ? 2.35 : 1.35, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, type === 'trebuchet' ? 3.5 : 2.5), woodMat);
    beam.position.z = -0.25;
    armGroup.add(beam);
    if (type === 'trebuchet') {
      const counterweight = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.65), darkIronMat);
      counterweight.position.set(0, -0.42, 1.15);
      armGroup.add(counterweight);
    }
    const slingStone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), getCachedStandardMat('stone', { color: 0x8a8377, roughness: 0.95 }));
    slingStone.position.set(0, 0.05, -1.75);
    armGroup.add(slingStone);
    detailGroup.add(armGroup);
    root.add(detailGroup);
  } else {
    // Sculpted soldiers / cavalry (NO LEGO boxes!)
    const figCount = isCav ? 3 : 6;
    const spread = isCav ? 1.6 : 1.02;

    for (let i = 0; i < figCount; i++) {
      const fig = new THREE.Group();
      const row = isCav ? 0 : i % 2;
      const col = isCav ? i : Math.floor(i / 2);
      const cols = isCav ? figCount : Math.ceil(figCount / 2);
      const ox = (col - (cols - 1) / 2) * spread;
      const oz = isCav ? (i === 1 ? 0.5 : -0.35) : (row === 0 ? 0.55 : -0.55);
      fig.position.set(ox, 0, oz);

      let riderY = 0;
      if (isCav) {
        const hBody = new THREE.Mesh(geo.horseBody, horseCoatMat);
        hBody.position.set(0, 0.86, 0);
        hBody.castShadow = true;
        fig.add(hBody);

        // Saddle cloth in faction color
        const saddle = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.36, 0.62, 8, 1, true, 0, Math.PI * 1.4), teamMat);
        saddle.rotation.x = Math.PI / 2;
        saddle.rotation.z = -Math.PI * 0.2;
        saddle.position.set(0, 0.89, -0.05);
        fig.add(saddle);

        const hNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.23, 0.72, 7), horseCoatMat);
        hNeck.position.set(0, 1.24, 0.62);
        hNeck.rotation.x = 0.52;
        fig.add(hNeck);

        const hHead = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.52, 7), horseCoatMat);
        hHead.position.set(0, 1.46, 0.96);
        hHead.rotation.x = Math.PI * 0.68;
        fig.add(hHead);

        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.62, 6), darkIronMat);
        tail.position.set(0, 0.76, -0.82);
        tail.rotation.x = -0.38;
        fig.add(tail);

        for (const [lx, lz] of [[-0.18, 0.48], [0.18, 0.48], [-0.18, -0.46], [0.18, -0.46]]) {
          const leg = new THREE.Mesh(geo.leg, horseCoatMat);
          leg.scale.set(0.85, 1.25, 0.85);
          leg.position.set(lx, 0.36, lz);
          fig.add(leg);
        }

        if (type === 'armored_cavalry') {
          const barding = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.52), steelMat);
          barding.position.set(0, 1.12, 0.58);
          barding.rotation.x = 0.45;
          fig.add(barding);
        }
        riderY = 1.02;
      } else {
        // Articulated boots & legs
        for (const lx of [-0.1, 0.1]) {
          const leg = new THREE.Mesh(geo.leg, leatherMat);
          leg.position.set(lx, 0.28, 0);
          fig.add(leg);
        }
      }

      // Tapered armored tunic
      const isHeavy = type === 'armored_cavalry' || type === 'heavy_cavalry' || type === 'shield_infantry';
      const tunic = new THREE.Mesh(geo.tunic, isHeavy ? steelMat : teamMat);
      tunic.position.y = riderY + 0.38;
      tunic.castShadow = true;
      fig.add(tunic);

      // Shoulder pauldrons for contrast & realistic silhouette
      for (const sx of [-0.24, 0.24]) {
        const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), isHeavy ? brassMat : steelMat);
        pauldron.position.set(sx, riderY + 1.02, 0);
        fig.add(pauldron);
      }

      // Head + tapered nasal/pointed Timurid-era helmet
      const head = new THREE.Mesh(geo.head, skinMat);
      head.position.y = riderY + 1.26;
      fig.add(head);

      const helm = new THREE.Mesh(geo.helm, isHeavy ? steelMat : type === 'archers' || type === 'horse_archers' ? leatherMat : darkIronMat);
      helm.position.y = riderY + 1.38;
      fig.add(helm);

      // Class-specific weaponry & curved shields
      if (type === 'spearmen' || type === 'garrison' || type === 'heavy_cavalry' || type === 'armored_cavalry') {
        const shaft = new THREE.Mesh(geo.spearShaft, woodMat);
        shaft.position.set(0.27, riderY + 1.28, 0.18);
        shaft.rotation.x = isCav ? 0.96 : 0.2;
        fig.add(shaft);
        const tip = new THREE.Mesh(geo.spearHead, steelMat);
        tip.position.set(0.27, riderY + (isCav ? 1.88 : 2.38), isCav ? 1.18 : 0.42);
        tip.rotation.x = isCav ? 0.96 : 0.2;
        fig.add(tip);
      }

      if (type === 'shield_infantry' || type === 'spearmen' || type === 'swordsmen') {
        const sh = new THREE.Mesh(geo.shield, type === 'shield_infantry' ? teamMat : leatherMat);
        sh.position.set(-0.24, riderY + 0.85, 0.22);
        fig.add(sh);
      }

      if (type === 'archers' || type === 'horse_archers' || type === 'crossbowmen') {
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.025, 5, 10, Math.PI), woodMat);
        bow.position.set(0.24, riderY + 0.96, 0.26);
        bow.rotation.z = Math.PI / 2;
        fig.add(bow);
        const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.44, 6), leatherMat);
        quiver.position.set(-0.14, riderY + 0.96, -0.2);
        quiver.rotation.z = 0.28;
        fig.add(quiver);
      }

      if (type === 'swordsmen' || type === 'light_cavalry') {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.82, 0.06), steelMat);
        blade.position.set(0.29, riderY + 1.05, 0.25);
        blade.rotation.x = 0.55;
        fig.add(blade);
      }

      detailGroup.add(fig);
    }
    root.add(detailGroup);
  }

  // Verified historical faction banner from centralized registry
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 3.2, 6), woodMat);
  pole.position.set(0, 1.6, -0.35);
  root.add(pole);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), brassMat);
  finial.position.set(0, 3.25, -0.35);
  root.add(finial);
  const bannerTex = getFlagCanvasTexture(factionId, flagKey);
  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 0.76),
    new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide })
  );
  cloth.position.set(0.6, 2.76, -0.35);
  cloth.name = 'bannerCloth';
  root.add(cloth);

  return root;
}
