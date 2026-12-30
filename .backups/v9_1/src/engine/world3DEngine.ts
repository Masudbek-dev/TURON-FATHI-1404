import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  RAW_BORDERS,
  RAW_REGIONS,
  SEA_ZONES,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../data/historicalData';
import { getHistoricalFlag } from '../data/historicalFlags';
import {
  computeInternalProvinceCells,
  getInternalProvincesForRegion,
  INTERNAL_PROVINCES,
} from '../data/internalProvinces';
import {
  getInternalProvinceTint,
  getPoliticalMapColor,
  MAP_BACKDROP_COLORS,
} from '../data/politicalPalette';
import type {
  BattleState,
  BiomeType,
  CampaignState,
  SettingsState,
  ZoomLevel,
} from '../types/game';
import { createSculptedUnitGroup } from './unitMeshFactory';

const MAP_SCALE = 0.22; // 997.2 -> ~219.4 units wide, 504 -> ~110.9 units deep
const HALF_MAP_W = (WORLD_WIDTH * MAP_SCALE) / 2;
const HALF_MAP_H = (WORLD_HEIGHT * MAP_SCALE) / 2;

export function mapToWorld(px: number, py: number): [number, number] {
  return [px * MAP_SCALE - HALF_MAP_W, py * MAP_SCALE - HALF_MAP_H];
}

export interface ProjectedArmyBanner {
  armyId: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface ProjectedProvinceLabel {
  provinceId: string;
  x: number;
  y: number;
  visible: boolean;
  isInternal?: boolean;
  displayName?: string;
  parentRegionId?: string;
}

export interface EngineCallbacks {
  onProvinceClick: (provinceId: string, rightClick: boolean) => void;
  onZoomLevelChange: (level: ZoomLevel) => void;
  onBattleViewModeChange?: (mode: '2d' | '3d') => void;
  onOverlayProjections?: (
    banners: ProjectedArmyBanner[],
    labels: ProjectedProvinceLabel[],
    zoomLevel: ZoomLevel,
    morph3d: number
  ) => void;
  onBattleUnitClick: (unitId: string, additive: boolean) => void;
  onBattleGroundOrder: (x: number, z: number, targetUnitId: string | null) => void;
  onContextLost: () => void;
  onContextRestored: () => void;
}

function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const info = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /swiftshader|llvmpipe|software|warp|mesa|basic render/i.test(info);
  } catch {
    return false;
  }
}

function createProceduralNoiseTexture(
  baseHex: string,
  contrast = 0.08,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 4.5;
    const bright = Math.random() > 0.5;
    ctx.fillStyle = bright
      ? `rgba(248,242,226,${(Math.random() * contrast).toFixed(3)})`
      : `rgba(38,32,24,${(Math.random() * contrast).toFixed(3)})`;
    ctx.fillRect(x, y, r, r);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createFlagCanvasTex(factionId: string, flagKey?: string | null): THREE.CanvasTexture {
  const entry = getHistoricalFlag(factionId, flagKey);
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = getPoliticalMapColor(factionId);
  ctx.fillRect(0, 0, 96, 64);
  ctx.strokeStyle = '#C8A96A';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 92, 60);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const img = new Image();
  img.onload = () => {
    ctx.clearRect(0, 0, 96, 64);
    ctx.drawImage(img, 0, 0, 96, 64);
    ctx.strokeStyle = '#2B2218';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 94, 62);
    tex.needsUpdate = true;
  };
  img.src = entry.src;
  return tex;
}

function disposeObjectTree(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (m && typeof m.dispose === 'function') {
          m.dispose();
        }
      }
    }
  });
}

export class World3DEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private pmrem: THREE.PMREMGenerator;
  private maxAniso = 4;
  private isSoftwareGl = false;
  private rafId: number | null = null;
  // Monotonic performance.now() timestamps (never THREE.Clock!)
  private startTs = performance.now();
  private lastFrameTs = performance.now();
  private lastProjectionTs = 0;
  private destroyed = false;

  // Campaign groups
  private campaignGroup = new THREE.Group();
  private provincesReliefGroup = new THREE.Group();
  private provinceMeshes = new Map<string, THREE.Mesh>();
  private provinceMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private provinceEdgeLines = new Map<string, THREE.LineSegments>();
  private provinceLandmarks = new Map<string, { group: THREE.Group; wx: number; wz: number; baseY: number }>();
  private roadsGroup = new THREE.Group();
  private borderLinesGroup = new THREE.Group();
  private internalBordersGroup = new THREE.Group();
  private empireOutlineGroup = new THREE.Group();
  private renderedBorderCount = 0;
  private renderedInternalBorderCount = 0;
  private selectionHalo: THREE.Mesh;
  private routeLineGroup = new THREE.Group();
  private armiesGroup = new THREE.Group();
  private armyAnchorPositions = new Map<string, { wx: number; wz: number }>();
  private fleetsGroup = new THREE.Group();
  private capitalFlagsGroup = new THREE.Group();
  private oceanMat!: THREE.ShaderMaterial;
  private currentMorph3d = 0.08;

  // Battle group (2D tactical overview smoothly morphing into 3D close combat)
  private battleGroup = new THREE.Group();
  private battleFloor: THREE.Mesh | null = null;
  private battleWallsGroup = new THREE.Group();
  private battleEnvGroup = new THREE.Group();
  private battleGateMesh: THREE.Mesh | null = null;
  private battleRubbleGroup: THREE.Group | null = null;
  private battleUnitMeshes = new Map<string, THREE.Group>();
  private battleUnitRings = new Map<string, THREE.Mesh>();
  private battleUnitBars = new Map<string, { group: THREE.Group; hpFill: THREE.Mesh; morFill: THREE.Mesh }>();
  private battleOrderLinesGroup = new THREE.Group();
  private battleOrderMarker: THREE.Mesh;
  private battleOrderMarkerTimer = 0;
  private battleProjMeshes: THREE.Mesh[] = [];
  private battlePartMeshes: THREE.Mesh[] = [];
  private activeBattleMode = false;
  private battleViewMode: '2d' | '3d' = '2d';
  private activeBattleBiome: BiomeType | null = null;
  private activeBattleSiege = false;

  // Camera state (starts at Level 1 crisp 2D Empire Map showing all 80 provinces)
  private camTarget = new THREE.Vector3(0, 0, -2);
  private desiredTarget = new THREE.Vector3(0, 0, -2);
  private camDist = 178;
  private desiredDist = 178;
  private camYaw = 0;
  private desiredYaw = 0;
  private lastReportedLod: ZoomLevel = 1;

  // Interaction & touch pinch state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private isDragging = false;
  private dragMoved = false;
  private dragButton = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private activeTouches = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;
  private keysDown = new Set<string>();
  private lastMoveCheck = 0;
  private settings: SettingsState;
  private hoveredProvince: string | null = null;

  // Reusable math temps (zero GC inside rAF)
  private tmpVec = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();
  private tmpProj = new THREE.Vector3();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private currentCampaign: CampaignState | null = null;
  private currentBattle: BattleState | null = null;

  // Lighting refs
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;

  constructor(container: HTMLElement, settings: SettingsState, callbacks: EngineCallbacks) {
    this.container = container;
    this.settings = settings;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(MAP_BACKDROP_COLORS.parchmentBg);
    this.scene.fog = new THREE.FogExp2(MAP_BACKDROP_COLORS.parchmentBg, 0.0014);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.5, 950);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.isSoftwareGl = detectSoftwareWebGL(this.renderer);
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && settings.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyQuality(settings);
    this.renderer.setSize(w, h);

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    // Mandatory RoomEnvironment IBL
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;

    // Refined natural daylight rig (warm sun key + cool sky hemi + soft rim fill)
    this.hemiLight = new THREE.HemisphereLight(0xaec4db, 0x6f624e, 0.88);
    this.hemiLight.position.set(0, 140, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffebd0, 1.35);
    this.sunLight.position.set(92, 145, 78);
    this.sunLight.castShadow = !this.isSoftwareGl && settings.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(this.isSoftwareGl ? 512 : 2048, this.isSoftwareGl ? 512 : 2048);
    const sd = 130;
    this.sunLight.shadow.camera.left = -sd;
    this.sunLight.shadow.camera.right = sd;
    this.sunLight.shadow.camera.top = sd;
    this.sunLight.shadow.camera.bottom = -sd;
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 420;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0x9fb8d4, 0.35);
    this.fillLight.position.set(-85, 65, -75);
    this.scene.add(this.fillLight);

    this.buildOcean();

    // Subtle restrained selection highlight ring
    const haloGeo = new THREE.RingGeometry(2.5, 3.0, 32);
    haloGeo.rotateX(-Math.PI / 2);
    this.selectionHalo = new THREE.Mesh(
      haloGeo,
      new THREE.MeshBasicMaterial({
        color: MAP_BACKDROP_COLORS.selectedHighlight,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      })
    );
    this.selectionHalo.position.y = 1.65;
    this.selectionHalo.visible = false;
    this.campaignGroup.add(this.selectionHalo);

    // Build 80 provinces (scaled smoothly from 2D flat -> 3D terrain relief!), 161 border markers, and subtle roads
    this.buildWorldProvinces();
    this.buildRoadNetwork();
    this.buildBorderMarkers();
    this.provincesReliefGroup.add(this.internalBordersGroup);
    this.provincesReliefGroup.add(this.empireOutlineGroup);
    this.campaignGroup.add(this.provincesReliefGroup);
    this.campaignGroup.add(this.roadsGroup);
    this.campaignGroup.add(this.borderLinesGroup);
    this.campaignGroup.add(this.routeLineGroup);
    this.campaignGroup.add(this.armiesGroup);
    this.campaignGroup.add(this.fleetsGroup);
    this.campaignGroup.add(this.capitalFlagsGroup);
    this.scene.add(this.campaignGroup);

    // Battle group (initially hidden until explicit battle action)
    const orderGeo = new THREE.RingGeometry(1.3, 1.9, 24);
    orderGeo.rotateX(-Math.PI / 2);
    this.battleOrderMarker = new THREE.Mesh(
      orderGeo,
      new THREE.MeshBasicMaterial({
        color: MAP_BACKDROP_COLORS.selectedHighlight,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      })
    );
    this.battleOrderMarker.visible = false;
    this.battleGroup.visible = false;
    this.battleGroup.add(this.battleEnvGroup);
    this.battleGroup.add(this.battleWallsGroup);
    this.battleGroup.add(this.battleOrderLinesGroup);
    this.battleGroup.add(this.battleOrderMarker);
    this.scene.add(this.battleGroup);

    this.attachEvents();
    this.animate();
  }

  private buildBorderMarkers() {
    if (!RAW_BORDERS.length) return;
    const geo = new THREE.CylinderGeometry(0.18, 0.22, 0.14, 6);
    const mat = new THREE.MeshStandardMaterial({ color: 0xb99d66, roughness: 0.55, metalness: 0.25 });
    const inst = new THREE.InstancedMesh(geo, mat, RAW_BORDERS.length);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const b of RAW_BORDERS) {
      const tuple = b as unknown as [number, number];
      if (!Array.isArray(tuple) || tuple.length < 2) continue;
      const [wx, wz] = mapToWorld(tuple[0], tuple[1]);
      dummy.position.set(wx, 0.35, wz);
      dummy.updateMatrix();
      inst.setMatrixAt(idx++, dummy.matrix);
    }
    inst.count = idx;
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    this.renderedBorderCount = idx;
    this.borderLinesGroup.add(inst);
  }

  private buildRoadNetwork() {
    const linePts: number[] = [];
    const seen = new Set<string>();
    for (const [id, raw] of Object.entries(RAW_REGIONS)) {
      const [x1, z1] = mapToWorld(raw.pos[0], raw.pos[1]);
      for (const nbId of raw.adj || []) {
        const key = id < nbId ? `${id}_${nbId}` : `${nbId}_${id}`;
        if (seen.has(key)) continue;
        const nb = RAW_REGIONS[nbId];
        if (!nb) continue;
        seen.add(key);
        const [x2, z2] = mapToWorld(nb.pos[0], nb.pos[1]);
        linePts.push(x1, 0.22, z1, x2, 0.22, z2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0x3b3126, transparent: true, opacity: 0.28 });
    this.roadsGroup.add(new THREE.LineSegments(geo, mat));
  }

  public getProvinceAudit() {
    const rawIds = Object.keys(RAW_REGIONS);
    const renderedIds = Array.from(this.provinceMeshes.keys());
    const missing = rawIds.filter((id) => !this.provinceMeshes.has(id));
    return {
      totalRecords: rawIds.length,
      renderedCount: renderedIds.length,
      missing,
      borderMarkers: this.renderedBorderCount,
      internalProvinceBorders: this.renderedInternalBorderCount,
      internalProvinces: INTERNAL_PROVINCES.length,
    };
  }

  public resetCamera() {
    if (this.activeBattleMode) {
      this.setBattleViewMode(this.battleViewMode);
    } else {
      this.desiredTarget.set(0, 0, -2);
      this.desiredDist = 178;
      this.desiredYaw = 0;
      this.lastReportedLod = 1;
      this.callbacks.onZoomLevelChange(1);
    }
  }

  private applyQuality(settings: SettingsState) {
    const baseDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const maxDpr = this.isSoftwareGl
      ? 1
      : settings.graphicsQuality === 'high'
        ? 1.75
        : settings.graphicsQuality === 'medium'
          ? 1.35
          : 1;
    this.renderer.setPixelRatio(Math.min(baseDpr, maxDpr));
    const shadows = !this.isSoftwareGl && settings.shadowsEnabled && settings.graphicsQuality !== 'low';
    this.renderer.shadowMap.enabled = shadows;
    if (this.sunLight) this.sunLight.castShadow = shadows;
  }

  public updateSettings(settings: SettingsState) {
    this.settings = settings;
    this.applyQuality(settings);
  }

  private buildOcean() {
    const geo = new THREE.PlaneGeometry(540, 380, 1, 1);
    geo.rotateX(-Math.PI / 2);
    this.oceanMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color(MAP_BACKDROP_COLORS.oceanDeep) },
        uShallow: { value: new THREE.Color(MAP_BACKDROP_COLORS.oceanShallow) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uDeep;
        uniform vec3 uShallow;
        varying vec2 vUv;
        void main() {
          float w1 = sin(vUv.x * 38.0 + uTime * 0.45) * cos(vUv.y * 26.0 - uTime * 0.3);
          float w2 = sin((vUv.x + vUv.y) * 62.0 - uTime * 0.35) * 0.4;
          float f = clamp(0.45 + (w1 + w2) * 0.1, 0.0, 1.0);
          vec3 col = mix(uDeep, uShallow, f);
          float sheen = smoothstep(0.75, 0.96, f) * 0.04;
          gl_FragColor = vec4(col + sheen, 1.0);
        }
      `,
    });
    const ocean = new THREE.Mesh(geo, this.oceanMat);
    ocean.position.y = -0.18;
    ocean.receiveShadow = true;
    this.campaignGroup.add(ocean);
  }

  private buildWorldProvinces() {
    const loader = new SVGLoader();
    const grainTex = createProceduralNoiseTexture('#ffffff', 0.075, this.maxAniso);
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x3f5e3b, roughness: 0.92 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4630, roughness: 0.95 });
    const peakMat = new THREE.MeshStandardMaterial({ color: 0x7b7569, roughness: 0.94 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xe6e0d5, roughness: 0.82 });
    const domeMat = new THREE.MeshStandardMaterial({ color: 0x2a6f87, roughness: 0.28, metalness: 0.18 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xcdc0a8, roughness: 0.86 });
    const darkRoofMat = new THREE.MeshStandardMaterial({ color: 0x56483e, roughness: 0.8 });

    for (const [id, raw] of Object.entries(RAW_REGIONS)) {
      if (!raw.d) continue;
      const svgXml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}"><path d="${raw.d}"/></svg>`;
      const parsed = loader.parse(svgXml);
      if (parsed.paths.length === 0) continue;

      const shapes = SVGLoader.createShapes(parsed.paths[0]);
      if (shapes.length === 0) continue;

      const baseDepth =
        id === 'tibet' || id === 'kashmir'
          ? 2.2
          : id === 'timurid' || id === 'chagatai'
            ? 1.5
            : id === 'ottoman' || id === 'ming' || id === 'golden'
              ? 1.3
              : 0.95;

      const extrudeGeo = new THREE.ExtrudeGeometry(shapes, {
        depth: baseDepth,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.08,
        bevelSegments: 1,
        curveSegments: 3,
      });

      // Lay flat in XZ plane with Y up
      extrudeGeo.scale(MAP_SCALE, MAP_SCALE, 1);
      extrudeGeo.rotateX(Math.PI / 2);
      extrudeGeo.translate(-HALF_MAP_W, baseDepth, -HALF_MAP_H);

      const polColor = getPoliticalMapColor(id, raw.type === 'neutral');
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(polColor),
        map: grainTex,
        roughness: 0.88,
        metalness: 0.02,
      });

      const mesh = new THREE.Mesh(extrudeGeo, mat);
      mesh.userData.provinceId = id;
      mesh.receiveShadow = true;
      mesh.castShadow = !this.isSoftwareGl;
      this.provincesReliefGroup.add(mesh);
      this.provinceMeshes.set(id, mesh);
      this.provinceMaterials.set(id, mat);

      // V9.1 Thick flat ribbon EMPIRE border (clearly thicker than internal provincial boundaries!)
      const edges = new THREE.EdgesGeometry(extrudeGeo, 28);
      const edgeMat = new THREE.LineBasicMaterial({
        color: MAP_BACKDROP_COLORS.empireBorder,
        transparent: true,
        opacity: raw.type === 'neutral' ? 0.55 : 0.92,
      });
      const lineSeg = new THREE.LineSegments(edges, edgeMat);
      this.provincesReliefGroup.add(lineSeg);
      this.provinceEdgeLines.set(id, lineSeg);

      // Build thicker outer empire border ribbon using shape perimeter points
      const perimeterPts = shapes[0].getPoints(4);
      if (perimeterPts.length >= 3 && raw.type !== 'neutral') {
        const ribMat = new THREE.MeshBasicMaterial({
          color: MAP_BACKDROP_COLORS.empireBorder,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
        });
        const ribGeo = this.buildBorderRibbonGeometry(
          perimeterPts.map((pt) => ({ x: pt.x, y: pt.y })),
          0.32,
          baseDepth + 0.13,
          true
        );
        if (ribGeo) this.empireOutlineGroup.add(new THREE.Mesh(ribGeo, ribMat));
      }

      // V9.1 INTERNAL PROVINCE SUBDIVISIONS (Samarkand, Bukhara, Khiva, Herat, Balkh, Tashkent, Andijan, etc.)
      if (getInternalProvincesForRegion(id).length >= 2) {
        const polyPts = shapes[0].getPoints(3).map((pt) => ({ x: pt.x, y: pt.y }));
        const cells = computeInternalProvinceCells(id, polyPts);
        const topY = baseDepth + 0.12;
        const seamMat = new THREE.MeshBasicMaterial({
          color: MAP_BACKDROP_COLORS.provinceBorderDark,
          transparent: true,
          opacity: 0.52,
          side: THREE.DoubleSide,
        });
        const lineMat = new THREE.MeshBasicMaterial({
          color: MAP_BACKDROP_COLORS.provinceBorder,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
        });
        const townMat = new THREE.MeshBasicMaterial({
          color: MAP_BACKDROP_COLORS.provinceBorder,
          transparent: true,
          opacity: 0.85,
        });
        const capitalMat = new THREE.MeshBasicMaterial({
          color: MAP_BACKDROP_COLORS.selectedHighlight,
        });

        for (const cell of cells) {
          // Subtle tonal overlay polygon (very light opacity so empire core color stays unmistakable!)
          const tintHex = getInternalProvinceTint(polColor, cell.def.toneIdx);
          const subVerts: number[] = [];
          const [cx, cz] = mapToWorld(cell.def.pos[0], cell.def.pos[1]);
          // Small crisp settlement marker dot for every internal province
          const dot = new THREE.Mesh(
            new THREE.CircleGeometry(cell.def.isCapital ? 0.52 : 0.34, 12),
            cell.def.isCapital ? capitalMat : townMat
          );
          dot.rotation.x = -Math.PI / 2;
          dot.position.set(cx, topY + 0.04, cz);
          this.internalBordersGroup.add(dot);
          void subVerts;
          void tintHex;

          // Thin internal province boundary edges (double-layer: subtle dark under-seam + crisp ivory hairline)
          for (const [p0, p1] of cell.internalEdges) {
            const segSeam = this.buildSingleSegmentRibbon(p0, p1, 0.18, topY + 0.015);
            if (segSeam) this.internalBordersGroup.add(new THREE.Mesh(segSeam, seamMat));
            const segTop = this.buildSingleSegmentRibbon(p0, p1, 0.095, topY + 0.028);
            if (segTop) this.internalBordersGroup.add(new THREE.Mesh(segTop, lineMat));
            this.renderedInternalBorderCount++;
          }
        }
      }

      // ONE principal historical landmark + limited secondary structures per province (distance-culled!)
      const [wx, wz] = mapToWorld(raw.pos[0], raw.pos[1]);
      const propY = baseDepth + 0.1;
      const landmark = new THREE.Group();
      landmark.position.set(wx, propY, wz);

      if (id === 'timurid') {
        // Samarkand turquoise-domed Gur-e-Amir / Registan citadel
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.4, 3.1), stoneMat);
        plinth.position.y = 0.2;
        landmark.add(plinth);
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 1.2, 12), stoneMat);
        drum.position.y = 0.95;
        drum.castShadow = true;
        landmark.add(drum);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(1.18, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), domeMat);
        dome.position.y = 1.5;
        landmark.add(dome);
        for (const [mx, mz] of [[-1.35, -1.35], [1.35, -1.35], [-1.35, 1.35], [1.35, 1.35]]) {
          const min = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 2.7, 7), stoneMat);
          min.position.set(mx, 1.35, mz);
          landmark.add(min);
        }
      } else if (id === 'tibet' || id === 'kashmir' || id === 'georgia' || id === 'chagatai') {
        for (let i = 0; i < 3; i++) {
          const ox = (i - 1) * 1.8;
          const oz = i === 1 ? -1.2 : 0.9;
          const h = 2.4 + (i === 1 ? 1.2 : 0);
          const cone = new THREE.Mesh(new THREE.ConeGeometry(1.3, h, 6), peakMat);
          cone.position.set(ox, h / 2, oz);
          cone.castShadow = true;
          landmark.add(cone);
          const cap = new THREE.Mesh(new THREE.ConeGeometry(0.55, h * 0.4, 6), snowMat);
          cap.position.set(ox, h * 0.8, oz);
          landmark.add(cap);
        }
      } else if (id === 'ming') {
        // Curved tiered Ming citadel pavilion
        const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 2.6), stoneMat);
        base.position.y = 0.5;
        landmark.add(base);
        const roof1 = new THREE.Mesh(new THREE.ConeGeometry(2.2, 0.7, 4), new THREE.MeshStandardMaterial({ color: 0x3b5840, roughness: 0.72 }));
        roof1.rotation.y = Math.PI / 4;
        roof1.position.y = 1.3;
        landmark.add(roof1);
        const upper = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 1.4), stoneMat);
        upper.position.y = 1.65;
        landmark.add(upper);
        const roof2 = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.65, 4), new THREE.MeshStandardMaterial({ color: 0x3b5840, roughness: 0.72 }));
        roof2.rotation.y = Math.PI / 4;
        roof2.position.y = 2.25;
        landmark.add(roof2);
      } else if (id === 'moscow' || id === 'poland' || id === 'hre' || id === 'novgorod' || id === 'kalmar') {
        const keep = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.35, 1.5), stoneMat);
        keep.position.y = 0.68;
        landmark.add(keep);
        const spire = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.1, 4), darkRoofMat);
        spire.rotation.y = Math.PI / 4;
        spire.position.y = 1.85;
        landmark.add(spire);
        for (let i = 0; i < 3; i++) {
          const ang = (i / 3) * Math.PI * 2;
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.55, 5), trunkMat);
          trunk.position.set(Math.cos(ang) * 1.9, 0.28, Math.sin(ang) * 1.7);
          landmark.add(trunk);
          const crown = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.3, 6), treeMat);
          crown.position.set(Math.cos(ang) * 1.9, 1.05, Math.sin(ang) * 1.7);
          landmark.add(crown);
        }
      } else if (raw.type !== 'neutral') {
        const keep = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 1.5), stoneMat);
        keep.position.y = 0.65;
        keep.castShadow = true;
        landmark.add(keep);
        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(1.15, 0.78, 4),
          new THREE.MeshStandardMaterial({ color: polColor, roughness: 0.72 })
        );
        roof.position.y = 1.65;
        roof.rotation.y = Math.PI / 4;
        landmark.add(roof);
        // One modest secondary tower
        const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 1.7, 7), stoneMat);
        turret.position.set(1.05, 0.85, 0.65);
        landmark.add(turret);
      } else {
        // Minor settlement stone wall marker
        const fort = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.65, 1.0), stoneMat);
        fort.position.y = 0.32;
        landmark.add(fort);
      }

      landmark.visible = false; // Enabled dynamically in Level 3/4 by view-distance culling!
      this.campaignGroup.add(landmark);
      this.provinceLandmarks.set(id, { group: landmark, wx, wz, baseY: propY });

      // Verified flag poles on major capitals (centralized registry!)
      if (id === 'timurid' || id === 'ottoman' || id === 'golden' || id === 'ming' || id === 'hre' || id === 'england' || id === 'france' || id === 'mamluk' || id === 'delhi' || id === 'byzantium' || id === 'venice') {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.2, 5), trunkMat);
        pole.position.set(wx + 1.9, propY + 2.1, wz - 0.6);
        this.capitalFlagsGroup.add(pole);
        const banner = new THREE.Mesh(
          new THREE.PlaneGeometry(2.6, 1.7),
          new THREE.MeshBasicMaterial({ map: createFlagCanvasTex(id, raw.flag), side: THREE.DoubleSide })
        );
        banner.position.set(wx + 3.25, propY + 3.25, wz - 0.6);
        banner.userData.baseY = banner.position.y;
        banner.userData.phase = Math.random() * Math.PI * 2;
        this.capitalFlagsGroup.add(banner);
      }
    }
  }

  public syncCampaign(state: CampaignState) {
    this.currentCampaign = state;

    for (const [id, prov] of Object.entries(state.provinces)) {
      const mat = this.provinceMaterials.get(id);
      if (!mat) continue;
      const ownerFac = state.factions[prov.owner];
      const baseColor = new THREE.Color(
        getPoliticalMapColor(prov.owner, ownerFac?.isNeutral ?? false)
      );
      if (id === state.selectedProvinceId) {
        baseColor.lerp(new THREE.Color(MAP_BACKDROP_COLORS.selectedHighlight), 0.2);
      } else if (id === this.hoveredProvince) {
        baseColor.lerp(new THREE.Color(0xf2ead6), 0.12);
      }
      mat.color.copy(baseColor);
    }

    if (state.selectedProvinceId && state.provinces[state.selectedProvinceId]) {
      const p = state.provinces[state.selectedProvinceId];
      const [wx, wz] = mapToWorld(p.pos[0], p.pos[1]);
      this.selectionHalo.position.set(wx, 1.8 * this.currentMorph3d + 0.28, wz);
      this.selectionHalo.visible = true;
    } else {
      this.selectionHalo.visible = false;
    }

    // V9.1 Restrained directional route arrow (shown ONLY when an army is selected & has a planned route)
    this.clearGroup(this.routeLineGroup);
    if (state.selectedArmyId && state.plannedRoute.length > 0) {
      const army = state.armies[state.selectedArmyId];
      if (army && state.provinces[army.provinceId]) {
        const pts: THREE.Vector3[] = [];
        const startP = state.provinces[army.provinceId];
        const [sx, sz] = mapToWorld(startP.pos[0], startP.pos[1]);
        const routeY = 1.68 * this.currentMorph3d + 0.24;
        pts.push(new THREE.Vector3(sx, routeY, sz));
        for (const nid of state.plannedRoute) {
          const np = state.provinces[nid];
          if (!np) continue;
          const [nx, nz] = mapToWorld(np.pos[0], np.pos[1]);
          pts.push(new THREE.Vector3(nx, routeY, nz));
        }
        if (pts.length >= 2) {
          const targetId = state.plannedRoute[state.plannedRoute.length - 1];
          const isHostile =
            state.provinces[targetId]?.owner !== army.owner &&
            state.factions[army.owner]?.relations[state.provinces[targetId]?.owner]?.status === 'war';
          const routeColor = isHostile ? MAP_BACKDROP_COLORS.routeHostile : MAP_BACKDROP_COLORS.routeLine;
          const lineMat = new THREE.MeshBasicMaterial({
            color: routeColor,
            transparent: true,
            opacity: 0.78,
            side: THREE.DoubleSide,
          });
          // Thin segmented flat ribbon (never bright/glowing, never hiding province borders!)
          const curve = new THREE.CatmullRomCurve3(pts);
          const samples = curve.getPoints(pts.length * 10);
          for (let i = 0; i < samples.length - 1; i++) {
            if (i % 3 === 2) continue; // subtle marching dash spacing
            const a = samples[i];
            const b = samples[i + 1];
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const len = Math.hypot(dx, dz);
            if (len < 0.05) continue;
            const segGeo = new THREE.PlaneGeometry(0.28, len);
            segGeo.rotateX(-Math.PI / 2);
            const seg = new THREE.Mesh(segGeo, lineMat);
            seg.position.set((a.x + b.x) * 0.5, routeY, (a.z + b.z) * 0.5);
            seg.rotation.y = Math.atan2(dx, dz);
            this.routeLineGroup.add(seg);
          }
          // Subtle directional arrowhead at destination
          const last = samples[samples.length - 1];
          const prev = samples[Math.max(0, samples.length - 2)];
          const arrowGeo = new THREE.ConeGeometry(0.68, 1.4, 3);
          arrowGeo.rotateX(Math.PI / 2);
          const arrow = new THREE.Mesh(arrowGeo, lineMat);
          arrow.position.set(last.x, routeY + 0.03, last.z);
          arrow.rotation.y = Math.atan2(last.x - prev.x, last.z - prev.z);
          this.routeLineGroup.add(arrow);
        }
      }
    }

    // Rebuild lightweight physical army base markers (Option C military banners live in razor-sharp screen-space overlay!)
    this.clearGroup(this.armiesGroup);
    this.armyAnchorPositions.clear();
    const armiesByProv = new Map<string, number>();
    for (const army of Object.values(state.armies)) {
      const prov = state.provinces[army.provinceId];
      if (!prov) continue;
      const offsetIdx = armiesByProv.get(prov.id) || 0;
      armiesByProv.set(prov.id, offsetIdx + 1);
      const [px, pz] = mapToWorld(prov.pos[0], prov.pos[1]);
      const wx = px - 1.6 + offsetIdx * 2.1;
      const wz = pz + 1.8;
      this.armyAnchorPositions.set(army.id, { wx, wz });

      const color = getPoliticalMapColor(army.owner, state.factions[army.owner]?.isNeutral);
      const marker = new THREE.Group();
      marker.position.set(wx, 1.55 * this.currentMorph3d + 0.15, wz);
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.78, 0.32, 8),
        new THREE.MeshStandardMaterial({
          color: army.id === state.selectedArmyId ? MAP_BACKDROP_COLORS.selectedHighlight : color,
          roughness: 0.5,
          metalness: 0.28,
        })
      );
      marker.add(base);
      const mast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.06, 1.8, 5),
        new THREE.MeshStandardMaterial({ color: 0x4b3825 })
      );
      mast.position.y = 0.9;
      marker.add(mast);
      this.armiesGroup.add(marker);
    }

    // Rebuild naval fleet markers in exact SEA_ZONES coordinates
    this.clearGroup(this.fleetsGroup);
    for (const fl of Object.values(state.fleets)) {
      const sea = SEA_ZONES[fl.seaZoneId];
      if (!sea) continue;
      const [wx, wz] = mapToWorld(sea.center[0], sea.center[1]);
      const color = getPoliticalMapColor(fl.owner);
      const ship = new THREE.Group();
      ship.position.set(wx + (fl.owner === 'timurid' ? -1.8 : 1.8), 0.12, wz);
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 0.38, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x523922, roughness: 0.88 })
      );
      ship.add(hull);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 5), new THREE.MeshStandardMaterial({ color: 0x452f1b }));
      mast.position.y = 0.9;
      ship.add(mast);
      const sail = new THREE.Mesh(
        new THREE.PlaneGeometry(1.3, 1.1),
        new THREE.MeshStandardMaterial({ color: 0xeae2d2, side: THREE.DoubleSide, roughness: 0.85 })
      );
      sail.position.set(0, 1.15, 0.1);
      ship.add(sail);
      const pennant = new THREE.Mesh(
        new THREE.PlaneGeometry(0.65, 0.3),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
      );
      pennant.position.set(0.32, 1.85, 0);
      ship.add(pennant);
      ship.userData.phase = Math.random() * Math.PI * 2;
      this.fleetsGroup.add(ship);
    }
  }

  public focusProvince(provinceId: string) {
    const raw = RAW_REGIONS[provinceId];
    if (!raw) return;
    const [wx, wz] = mapToWorld(raw.pos[0], raw.pos[1]);
    this.desiredTarget.set(wx, 0, wz);
    if (this.desiredDist > 68) this.desiredDist = 52;
  }

  public setZoomLevel(level: ZoomLevel) {
    if (this.activeBattleMode) return;
    if (level === 1) {
      this.desiredDist = 178;
      this.desiredTarget.set(0, 0, -2);
    } else if (level === 2) {
      this.desiredDist = 108;
    } else if (level === 3) {
      this.desiredDist = 66;
    } else if (level === 4) {
      this.desiredDist = 34;
    }
    this.lastReportedLod = level;
    this.callbacks.onZoomLevelChange(level);
  }

  public setBattleViewMode(mode: '2d' | '3d') {
    this.battleViewMode = mode;
    if (!this.activeBattleMode) return;
    if (mode === '2d') {
      this.desiredTarget.set(0, 0, 2);
      this.desiredDist = 76;
      this.desiredYaw = 0;
    } else {
      this.desiredTarget.set(0, 0, 2);
      this.desiredDist = 50;
      this.desiredYaw = 0;
    }
    this.callbacks.onBattleViewModeChange?.(mode);
  }

  public setBattleMode(active: boolean, battle: BattleState | null) {
    this.activeBattleMode = active;
    this.currentBattle = battle;
    this.campaignGroup.visible = !active;
    this.battleGroup.visible = active;

    if (active && battle) {
      // Battle starts in 2D Tactical Planning Overview — player zooms in smoothly into 3D!
      this.battleViewMode = '2d';
      this.scene.background = new THREE.Color(
        battle.biome === 'desert' ? 0xd2c09d : battle.biome === 'mountain' ? 0xbfc7cd : 0xc6c1b3
      );
      (this.scene.fog as THREE.FogExp2).color.copy(this.scene.background as THREE.Color);
      (this.scene.fog as THREE.FogExp2).density = 0.0028;
      this.desiredTarget.set(0, 0, 2);
      this.camTarget.set(0, 0, 2);
      this.desiredDist = 76;
      this.camDist = 78;
      this.desiredYaw = 0;
      this.camYaw = 0;
      this.buildBattleArena(battle);
      this.syncBattle(battle);
      this.callbacks.onBattleViewModeChange?.('2d');
      this.lastReportedLod = 4;
      this.callbacks.onZoomLevelChange(4);
    } else {
      this.scene.background = new THREE.Color(MAP_BACKDROP_COLORS.parchmentBg);
      (this.scene.fog as THREE.FogExp2).color.setHex(MAP_BACKDROP_COLORS.parchmentBg);
      (this.scene.fog as THREE.FogExp2).density = 0.0014;
      this.clearBattleMeshes();
      this.desiredDist = 66;
      if (this.currentCampaign?.selectedProvinceId) {
        this.focusProvince(this.currentCampaign.selectedProvinceId);
      }
      this.lastReportedLod = 3;
      this.callbacks.onZoomLevelChange(3);
    }
  }

  public pulseOrderMarker(x: number, z: number, hostile = false) {
    this.battleOrderMarker.position.set(x, 0.35, z);
    (this.battleOrderMarker.material as THREE.MeshBasicMaterial).color.setHex(hostile ? 0xc84c3d : MAP_BACKDROP_COLORS.selectedHighlight);
    this.battleOrderMarker.scale.setScalar(0.6);
    this.battleOrderMarker.visible = true;
    this.battleOrderMarkerTimer = 0.9;
  }

  private buildBattleArena(battle: BattleState) {
    if (this.activeBattleBiome === battle.biome && this.battleFloor && this.activeBattleSiege === battle.isSiege) {
      return;
    }
    this.activeBattleBiome = battle.biome;
    this.activeBattleSiege = battle.isSiege;

    if (this.battleFloor) {
      this.battleGroup.remove(this.battleFloor);
      disposeObjectTree(this.battleFloor);
    }
    disposeObjectTree(this.battleWallsGroup);
    disposeObjectTree(this.battleEnvGroup);
    this.clearGroup(this.battleWallsGroup);
    this.clearGroup(this.battleEnvGroup);
    this.battleGateMesh = null;
    this.battleRubbleGroup = null;

    const palette: Record<BiomeType, string> = {
      plains: '#7d8e5e',
      steppe: '#988e61',
      highland: '#7e7d62',
      mountain: '#7d776c',
      forest: '#556e48',
      desert: '#b89b6d',
      river: '#6f8558',
      coastal: '#8b956f',
    };
    const floorTex = createProceduralNoiseTexture(palette[battle.biome] || '#8f8864', 0.13, this.maxAniso);
    floorTex.repeat.set(8, 6);

    // Extended outdoor terrain horizon (no floating square box!)
    const floorGeo = new THREE.PlaneGeometry(180, 140, 34, 26);
    floorGeo.rotateX(-Math.PI / 2);
    const pos = floorGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const rimLift = Math.max(0, (Math.hypot(x / 62, z / 48) - 0.95) * 4.5);
      const base =
        battle.biome === 'mountain' || battle.biome === 'highland'
          ? Math.sin(x * 0.08) * 1.4 + Math.cos(z * 0.09) * 1.1 + (z < -12 ? 1.8 : 0)
          : battle.biome === 'river'
            ? Math.abs(x) < 5.5 ? -0.45 : 0.4
            : Math.sin(x * 0.05) * 0.35 + Math.cos(z * 0.07) * 0.25;
      pos.setY(i, base + rimLift * (0.6 + 0.4 * Math.sin(x * 0.09 + z * 0.07)));
    }
    floorGeo.computeVertexNormals();

    this.battleFloor = new THREE.Mesh(
      floorGeo,
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.94, metalness: 0.02 })
    );
    this.battleFloor.receiveShadow = true;
    this.battleFloor.name = 'battleFloor';
    this.battleGroup.add(this.battleFloor);

    // Instanced forest trees + rocks around perimeter & forest flanks (single draw call each!)
    const treeCount = battle.biome === 'forest' ? 68 : battle.biome === 'desert' ? 10 : 34;
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.3, 6);
    const crownGeo = new THREE.ConeGeometry(1.1, 2.8, 7);
    const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x573f2a, roughness: 0.95 }), treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), treeCount);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    let placed = 0;
    for (let i = 0; i < treeCount * 3 && placed < treeCount; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const rad = battle.biome === 'forest' ? 22 + (i % 7) * 5.2 : 34 + (i % 6) * 5.8;
      const tx = Math.cos(ang) * rad * 1.15;
      const tz = Math.sin(ang) * rad * 0.78;
      if (battle.isSiege && Math.abs(tz + 9.5) < 6.5 && Math.abs(tx) < 42) continue;
      if (battle.biome === 'river' && Math.abs(tx) < 8) continue;
      const s = 0.85 + (i % 5) * 0.08;
      dummy.position.set(tx, 0.65 * s, tz);
      dummy.scale.set(s, s, s);
      dummy.rotation.set(0, ang, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);
      dummy.position.set(tx, 2.4 * s, tz);
      dummy.updateMatrix();
      crowns.setMatrixAt(placed, dummy.matrix);
      tint.setHex(i % 3 === 0 ? 0x3b5936 : i % 3 === 1 ? 0x4b6a3f : 0x567346);
      crowns.setColorAt(placed, tint);
      placed++;
    }
    trunks.count = placed;
    crowns.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    this.battleEnvGroup.add(trunks);
    this.battleEnvGroup.add(crowns);

    // River ribbon + stone arched bridge crossing bottleneck
    if (battle.biome === 'river') {
      const river = new THREE.Mesh(
        new THREE.PlaneGeometry(10.5, 138),
        new THREE.MeshStandardMaterial({ color: 0x3f6885, roughness: 0.22, metalness: 0.1 })
      );
      river.rotation.x = -Math.PI / 2;
      river.position.y = -0.14;
      this.battleWallsGroup.add(river);

      const bridgeMat = new THREE.MeshStandardMaterial({ color: 0xaa9c84, roughness: 0.88 });
      const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.58, 7.6), bridgeMat);
      bridgeDeck.position.set(0, 0.36, 3);
      bridgeDeck.receiveShadow = true;
      bridgeDeck.castShadow = true;
      this.battleWallsGroup.add(bridgeDeck);
      for (const side of [-1, 1]) {
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.62, 0.5), bridgeMat);
        parapet.position.set(0, 0.82, 3 + side * 3.5);
        this.battleWallsGroup.add(parapet);
      }
    }

    // Fortress walls, crenelations, towers & breakable gate for sieges
    if (battle.isSiege) {
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0xbcae93, roughness: 0.88 });
      const darkStone = new THREE.MeshStandardMaterial({ color: 0x7d705e, roughness: 0.92 });
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x573b23, roughness: 0.92 });

      for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(36, 4.4, 2.9), stoneMat);
        wall.position.set(side * 22.5, 2.2, -9.5);
        wall.castShadow = true;
        wall.receiveShadow = true;
        this.battleWallsGroup.add(wall);

        // Battlement merlons
        for (let m = 0; m < 10; m++) {
          const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.9, 0.65), darkStone);
          merlon.position.set(side * (7.5 + m * 3.3), 4.85, -8.35);
          this.battleWallsGroup.add(merlon);
        }

        const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 6.4, 10), darkStone);
        tower.position.set(side * 7.5, 3.2, -9.5);
        tower.castShadow = true;
        this.battleWallsGroup.add(tower);

        const outerTower = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.3, 6.8, 10), darkStone);
        outerTower.position.set(side * 38, 3.4, -9.5);
        outerTower.castShadow = true;
        this.battleWallsGroup.add(outerTower);
      }

      this.battleGateMesh = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.9, 1.4), woodMat);
      this.battleGateMesh.position.set(0, 1.95, -9.5);
      this.battleGateMesh.castShadow = true;
      this.battleWallsGroup.add(this.battleGateMesh);

      const rubble = new THREE.Group();
      for (let i = 0; i < 8; i++) {
        const blk = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.65 + (i % 3) * 0.25, 0),
          i % 2 === 0 ? darkStone : woodMat
        );
        blk.position.set((i - 3.5) * 1.1, 0.35 + (i % 2) * 0.2, -8.5 + (i % 3) * 0.65);
        blk.rotation.set(i * 0.4, i * 0.7, i * 0.2);
        rubble.add(blk);
      }
      rubble.visible = false;
      this.battleRubbleGroup = rubble;
      this.battleWallsGroup.add(rubble);
    }

    // === V9.1 BATTLEFIELD ENVIRONMENT: Roads, Camps, Tents, Earthworks & Supply Depots ===
    this.buildBattlefieldDetails(battle);
  }

  private buildBorderRibbonGeometry(
    pts: { x: number; y: number }[],
    halfWidth: number,
    yHeight: number,
    closed: boolean
  ): THREE.BufferGeometry | null {
    if (pts.length < 2) return null;
    const verts: number[] = [];
    const count = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < count; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const [ax, az] = mapToWorld(a.x, a.y);
      const [bx, bz] = mapToWorld(b.x, b.y);
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.02) continue;
      const nx = (-dz / len) * halfWidth;
      const nz = (dx / len) * halfWidth;
      verts.push(
        ax - nx, yHeight, az - nz,
        ax + nx, yHeight, az + nz,
        bx + nx, yHeight, bz + nz,
        ax - nx, yHeight, az - nz,
        bx + nx, yHeight, bz + nz,
        bx - nx, yHeight, bz - nz
      );
    }
    if (verts.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    return geo;
  }

  private buildSingleSegmentRibbon(
    a: { x: number; y: number },
    b: { x: number; y: number },
    halfWidth: number,
    yHeight: number
  ): THREE.BufferGeometry | null {
    return this.buildBorderRibbonGeometry([a, b], halfWidth, yHeight, false);
  }

  private buildBattlefieldDetails(battle: BattleState) {
    // 1. Central earthen campaign road approaching the gate / stone bridge
    const roadMat = new THREE.MeshStandardMaterial({
      color: battle.biome === 'desert' ? 0xa3855a : 0x8a795c,
      roughness: 0.96,
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 86), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.06, 2);
    road.receiveShadow = true;
    this.battleEnvGroup.add(road);

    // 2. Attacker (South) & Defender (North) Military Camps + Command Pavilions + Supply Crates
    const tentCanvasMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc7, roughness: 0.88 });
    const attTrimMat = new THREE.MeshStandardMaterial({ color: getPoliticalMapColor(battle.attackerFaction), roughness: 0.72 });
    const defTrimMat = new THREE.MeshStandardMaterial({ color: getPoliticalMapColor(battle.defenderFaction), roughness: 0.72 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5d4128, roughness: 0.92 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x7a5b38, roughness: 0.88 });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xd97a36 });

    const buildCamp = (sideZ: number, trimMat: THREE.MeshStandardMaterial) => {
      const camp = new THREE.Group();
      camp.position.set(0, 0.25, sideZ);

      // Command pavilion tent
      const pavBase = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.2, 1.8, 8), tentCanvasMat);
      pavBase.position.y = 0.9;
      pavBase.castShadow = true;
      camp.add(pavBase);
      const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.9, 8), trimMat);
      pavRoof.position.y = 2.7;
      pavRoof.castShadow = true;
      camp.add(pavRoof);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.6, 5), woodMat);
      pole.position.y = 2.3;
      camp.add(pole);

      // Surrounding troop tents
      for (const [tx, tz] of [[-9.5, 1.5], [-5.5, -1.8], [5.8, -1.6], [10.2, 1.2], [-13.5, -0.5], [13.2, -0.8]]) {
        const tBase = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.1, 4), tentCanvasMat);
        tBase.rotation.y = Math.PI / 4;
        tBase.position.set(tx, 1.05, tz);
        tBase.castShadow = true;
        camp.add(tBase);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.7, 4), trimMat);
        cap.rotation.y = Math.PI / 4;
        cap.position.set(tx, 1.85, tz);
        camp.add(cap);
      }

      // Supply wagons / crates
      for (const [cx, cz] of [[-3.8, 2.4], [3.6, 2.3], [4.9, 2.6]]) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.75, 0.8), crateMat);
        crate.position.set(cx, 0.38, cz);
        crate.castShadow = true;
        camp.add(crate);
      }

      // Low campfire ember ring
      const fire = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), emberMat);
      fire.position.set(-1.6, 0.16, 2.8);
      camp.add(fire);
      this.battleEnvGroup.add(camp);
    };

    buildCamp(29.5, attTrimMat);
    if (!battle.isSiege) {
      buildCamp(-29.5, defTrimMat);
    }

    // 3. Defensive Earthworks & Angled Wooden Palisade Stakes
    const stakeGeo = new THREE.CylinderGeometry(0.06, 0.14, 1.65, 5);
    const bermGeo = new THREE.BoxGeometry(5.5, 0.7, 1.2);
    const bermMat = new THREE.MeshStandardMaterial({ color: 0x6e5d46, roughness: 0.96 });
    for (const side of [-1, 1]) {
      const bermX = side * 14;
      const bermZ = battle.isSiege ? 13 : 10;
      const berm = new THREE.Mesh(bermGeo, bermMat);
      berm.position.set(bermX, 0.35, bermZ);
      berm.receiveShadow = true;
      this.battleEnvGroup.add(berm);
      for (let s = -2; s <= 2; s++) {
        const stake = new THREE.Mesh(stakeGeo, woodMat);
        stake.position.set(bermX + s * 1.1, 0.85, bermZ - 0.5);
        stake.rotation.x = -0.45;
        this.battleEnvGroup.add(stake);
      }
    }

    // 4. Siege battery mound facing the castle gate
    if (battle.isSiege) {
      const mound = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.4, 0.75, 10), bermMat);
      mound.position.set(0, 0.38, 12.5);
      mound.receiveShadow = true;
      this.battleEnvGroup.add(mound);
    }
  }

  public syncBattle(battle: BattleState) {
    this.currentBattle = battle;
    if (!this.activeBattleMode) return;

    const gateBreached = battle.gateHp <= 0 || battle.wallHp <= 0;
    if (this.battleGateMesh) {
      if (gateBreached) {
        this.battleGateMesh.scale.y = 0.12;
        this.battleGateMesh.position.y = 0.25;
        this.battleGateMesh.rotation.x = Math.PI * 0.48;
      } else {
        this.battleGateMesh.scale.y = 1;
        this.battleGateMesh.position.y = 1.95;
        this.battleGateMesh.rotation.x = 0;
      }
    }
    if (this.battleRubbleGroup) {
      this.battleRubbleGroup.visible = gateBreached;
    }

    const aliveIds = new Set<string>();
    const time = (performance.now() - this.startTs) * 0.001;

    this.clearGroup(this.battleOrderLinesGroup);
    for (const u of battle.units) {
      if (u.side !== 'attacker' || u.count <= 0) continue;
      // Show player-drawn multi-waypoint tactical plan arrows even in 3D view!
      if (u.plannedPath && u.plannedPath.length > 0) {
        const pts: THREE.Vector3[] = [new THREE.Vector3(u.x, u.elevation + 0.38, u.z)];
        for (const wp of u.plannedPath) {
          pts.push(new THREE.Vector3(wp.x, u.elevation + 0.38, wp.z));
        }
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineBasicMaterial({
          color:
            u.formation === 'tolgama' || u.order === 'flank'
              ? 0xc9ae70
              : u.order === 'attack' || u.order === 'charge' || u.order === 'siege_gate'
                ? 0xc4584f
                : 0x7da4cf,
          transparent: true,
          opacity: 0.78,
        });
        this.battleOrderLinesGroup.add(new THREE.Line(lineGeo, lineMat));
      } else if (u.selected && Math.hypot(u.targetX - u.x, u.targetZ - u.z) > 1.2) {
        const lineGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(u.x, u.elevation + 0.35, u.z),
          new THREE.Vector3(u.targetX, u.elevation + 0.35, u.targetZ),
        ]);
        const lineMat = new THREE.LineBasicMaterial({
          color: u.order === 'attack' || u.order === 'charge' || u.order === 'siege_gate' ? 0xc4584f : 0xc9ae70,
          transparent: true,
          opacity: 0.65,
        });
        this.battleOrderLinesGroup.add(new THREE.Line(lineGeo, lineMat));
      }
    }

    const useProxyLod = this.camDist > 72;

    for (const u of battle.units) {
      if (u.count <= 0) continue;
      aliveIds.add(u.id);

      let mesh = this.battleUnitMeshes.get(u.id);
      if (!mesh) {
        const ownerFac = this.currentCampaign?.factions[u.owner];
        const facColor = getPoliticalMapColor(u.owner, ownerFac?.isNeutral);
        mesh = createSculptedUnitGroup(u.type, u.owner, facColor, ownerFac?.flagKey);
        mesh.userData.battleUnitId = u.id;
        this.battleGroup.add(mesh);
        this.battleUnitMeshes.set(u.id, mesh);

        const ringGeo = new THREE.RingGeometry(2.25, 2.65, 24);
        ringGeo.rotateX(-Math.PI / 2);
        const ring = new THREE.Mesh(
          ringGeo,
          new THREE.MeshBasicMaterial({
            color: u.side === 'attacker' ? MAP_BACKDROP_COLORS.selectedHighlight : 0xb8473c,
            transparent: true,
            opacity: u.selected ? 0.9 : 0.25,
            side: THREE.DoubleSide,
          })
        );
        this.battleGroup.add(ring);
        this.battleUnitRings.set(u.id, ring);

        // Subtle floating HP & morale bar strip
        const barGroup = new THREE.Group();
        barGroup.add(
          new THREE.Mesh(
            new THREE.PlaneGeometry(3.2, 0.52),
            new THREE.MeshBasicMaterial({ color: 0x181512, transparent: true, opacity: 0.76, side: THREE.DoubleSide })
          )
        );
        const hpFill = new THREE.Mesh(
          new THREE.PlaneGeometry(3.0, 0.19),
          new THREE.MeshBasicMaterial({ color: u.side === 'attacker' ? 0x4f84c4 : 0xbd534a, side: THREE.DoubleSide })
        );
        hpFill.position.set(0, 0.1, 0.02);
        barGroup.add(hpFill);
        const morFill = new THREE.Mesh(
          new THREE.PlaneGeometry(3.0, 0.15),
          new THREE.MeshBasicMaterial({ color: 0xd4b262, side: THREE.DoubleSide })
        );
        morFill.position.set(0, -0.11, 0.02);
        barGroup.add(morFill);
        this.battleGroup.add(barGroup);
        this.battleUnitBars.set(u.id, { group: barGroup, hpFill, morFill });
      }

      // Distance-based LOD toggle between sculpted group & readable silhouette block
      const detail = mesh.getObjectByName('lodDetail');
      const proxy = mesh.getObjectByName('lodProxy');
      if (detail && proxy) {
        detail.visible = !useProxyLod;
        proxy.visible = useProxyLod;
      }

      const moving = Math.hypot(u.targetX - u.x, u.targetZ - u.z) > 0.8 && !battle.paused;
      const isCav = u.type === 'horse_archers' || u.type === 'light_cavalry' || u.type === 'heavy_cavalry' || u.type === 'armored_cavalry';
      const isRanged = u.type === 'archers' || u.type === 'crossbowmen';
      const bobFreq = isCav ? 12 : u.type === 'war_elephant' ? 4.5 : 8.5;
      const bobAmp = isCav ? 0.22 : u.type === 'war_elephant' ? 0.18 : 0.12;
      const movingBob = moving ? Math.abs(Math.sin(time * bobFreq + u.x)) * bobAmp : 0;
      const fighting = u.attackCooldown > 0.1 && !battle.paused;

      mesh.position.set(u.x, u.elevation + movingBob, u.z);
      mesh.rotation.y = u.facing;
      if (isCav && u.charging) {
        mesh.rotation.x = 0.15;
        mesh.rotation.z = moving ? Math.sin(time * 12 + u.z) * 0.045 : 0;
      } else if (u.type === 'war_elephant') {
        mesh.rotation.x = 0;
        mesh.rotation.z = moving ? Math.sin(time * 3.8 + u.x) * 0.065 : 0;
      } else if (isRanged && fighting) {
        mesh.rotation.x = -0.08;
        mesh.rotation.z = 0;
      } else if (fighting) {
        mesh.rotation.x = Math.sin(time * 13 + u.x) * 0.09;
        mesh.rotation.z = Math.cos(time * 10 + u.z) * 0.045;
      } else {
        mesh.rotation.x = 0;
        mesh.rotation.z = 0;
      }

      const scaleF = 0.72 + 0.36 * Math.max(0.25, u.count / u.maxCount);
      mesh.scale.setScalar(u.type === 'war_elephant' ? 1.05 : scaleF);

      const siegeArm = mesh.getObjectByName('siegeArm');
      if (siegeArm) {
        siegeArm.rotation.x = u.attackCooldown > 1.2 ? -0.9 : -0.22;
      }
      const bannerCloth = mesh.getObjectByName('bannerCloth');
      if (bannerCloth) {
        bannerCloth.rotation.y = Math.sin(time * 4.5 + u.x) * 0.12;
      }

      const ring = this.battleUnitRings.get(u.id);
      if (ring) {
        ring.position.set(u.x, u.elevation + 0.1, u.z);
        const mat = ring.material as THREE.MeshBasicMaterial;
        mat.opacity = u.selected ? 0.92 : u.routing ? 0.12 : 0.25;
        mat.color.setHex(u.selected ? MAP_BACKDROP_COLORS.selectedHighlight : u.side === 'attacker' ? 0x4f84c4 : 0xb8473c);
      }

      const bar = this.battleUnitBars.get(u.id);
      if (bar) {
        const barH = u.type === 'war_elephant' ? 4.4 : isCav ? 3.8 : 3.5;
        bar.group.position.set(u.x, u.elevation + barH, u.z);
        bar.group.rotation.y = this.camYaw;
        const hpRatio = Math.max(0.04, Math.min(1, u.count / Math.max(1, u.maxCount)));
        const morRatio = Math.max(0.04, Math.min(1, u.morale / 100));
        bar.hpFill.scale.x = hpRatio;
        bar.hpFill.position.x = -1.5 * (1 - hpRatio);
        bar.morFill.scale.x = morRatio;
        bar.morFill.position.x = -1.5 * (1 - morRatio);
        (bar.morFill.material as THREE.MeshBasicMaterial).color.setHex(
          u.routing ? 0xc84c3d : u.morale < 45 ? 0xd98a3f : 0xd4b262
        );
      }
    }

    for (const [id, mesh] of this.battleUnitMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.battleGroup.remove(mesh);
        this.battleUnitMeshes.delete(id);
        const r = this.battleUnitRings.get(id);
        if (r) {
          this.battleGroup.remove(r);
          this.battleUnitRings.delete(id);
        }
        const b = this.battleUnitBars.get(id);
        if (b) {
          this.battleGroup.remove(b.group);
          this.battleUnitBars.delete(id);
        }
      }
    }

    // Projectiles sync
    while (this.battleProjMeshes.length < battle.projectiles.length) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0xf4e4b8 })
      );
      this.battleGroup.add(m);
      this.battleProjMeshes.push(m);
    }
    this.battleProjMeshes.forEach((m, i) => {
      const p = battle.projectiles[i];
      if (!p) {
        m.visible = false;
        return;
      }
      m.visible = true;
      m.position.set(p.x, p.y, p.z);
      m.scale.setScalar(p.kind === 'boulder' ? 2.2 : 0.85);
      (m.material as THREE.MeshBasicMaterial).color.setHex(p.kind === 'boulder' ? 0x5c5346 : 0xf7e7bd);
    });

    // Particles sync
    while (this.battlePartMeshes.length < battle.particles.length) {
      const m = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.26, 0),
        new THREE.MeshBasicMaterial({ color: 0xd0c1a4, transparent: true, opacity: 0.65 })
      );
      this.battleGroup.add(m);
      this.battlePartMeshes.push(m);
    }
    this.battlePartMeshes.forEach((m, i) => {
      const pt = battle.particles[i];
      if (!pt) {
        m.visible = false;
        return;
      }
      m.visible = true;
      m.position.set(pt.x, pt.y, pt.z);
      const t = pt.life / pt.maxLife;
      m.scale.setScalar(Math.max(0.2, 1.25 * (1 - t)));
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 0.72 * (1 - t));
      mat.color.setHex(pt.kind === 'spark' ? 0xeda64c : pt.kind === 'debris' ? 0x6f614d : 0xd3c4aa);
    });
  }

  private clearBattleMeshes() {
    for (const m of this.battleUnitMeshes.values()) this.battleGroup.remove(m);
    this.battleUnitMeshes.clear();
    for (const r of this.battleUnitRings.values()) this.battleGroup.remove(r);
    this.battleUnitRings.clear();
    for (const b of this.battleUnitBars.values()) this.battleGroup.remove(b.group);
    this.battleUnitBars.clear();
    this.battleProjMeshes.forEach((m) => this.battleGroup.remove(m));
    this.battleProjMeshes = [];
    this.battlePartMeshes.forEach((m) => this.battleGroup.remove(m));
    this.battlePartMeshes = [];
    this.clearGroup(this.battleOrderLinesGroup);
    this.battleOrderMarker.visible = false;
  }

  private clearGroup(g: THREE.Group) {
    while (g.children.length > 0) {
      g.remove(g.children[0]);
    }
  }

  private attachEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('webglcontextlost', this.onWebglLost);
    dom.addEventListener('webglcontextrestored', this.onWebglRestored);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  private onContextMenu = (e: MouseEvent) => e.preventDefault();
  private onWebglLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost();
  };
  private onWebglRestored = () => this.callbacks.onContextRestored();

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.keysDown.add(e.key.toLowerCase());
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysDown.delete(e.key.toLowerCase());
  };

  private onResize = () => {
    if (this.destroyed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const minD = this.activeBattleMode ? 18 : 22;
    const maxD = this.activeBattleMode ? 96 : 235;
    const prevDist = this.desiredDist;
    const zoomFactor = e.deltaY > 0 ? 1.13 : 0.885;
    const sensitivity = Math.max(0.5, Math.min(2, this.settings.cameraSensitivity));
    const adjustedFactor = 1 + (zoomFactor - 1) * sensitivity;
    const nextDist = Math.max(minD, Math.min(maxD, prevDist * adjustedFactor));

    // Cursor-anchored continuous zoom
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const cursorGround = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, cursorGround)) {
      const pull = e.deltaY < 0 ? 0.16 : -0.05;
      this.desiredTarget.lerp(cursorGround, Math.max(-0.07, Math.min(0.22, pull)));
      this.clampCameraTarget();
    }

    this.desiredDist = nextDist;

    // On battle map, continuous zoom toggles 2D overview <-> 3D combat smoothly
    if (this.activeBattleMode) {
      const newMode: '2d' | '3d' = nextDist >= 64 ? '2d' : '3d';
      if (newMode !== this.battleViewMode) {
        this.battleViewMode = newMode;
        this.callbacks.onBattleViewModeChange?.(newMode);
      }
    }
    // NOTE: On campaign map, zooming NEVER starts a battle!
  };

  private onPointerDown = (e: PointerEvent) => {
    this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.activeTouches.size === 2) {
      const pts = Array.from(this.activeTouches.values());
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      this.isDragging = false;
      return;
    }
    this.isDragging = true;
    this.dragMoved = false;
    this.dragButton = e.button;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.activeTouches.has(e.pointerId)) {
      this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouches.size === 2) {
        const pts = Array.from(this.activeTouches.values());
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.lastPinchDist > 0) {
          const delta = (this.lastPinchDist - d) * 0.25;
          const minD = this.activeBattleMode ? 18 : 22;
          const maxD = this.activeBattleMode ? 96 : 235;
          this.desiredDist = Math.max(minD, Math.min(maxD, this.desiredDist + delta));
        }
        this.lastPinchDist = d;
        return;
      }
    }

    const now = performance.now();
    if (this.isDragging) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (this.dragButton === 1 || (this.dragButton === 0 && e.shiftKey)) {
        this.desiredYaw -= dx * 0.006 * this.settings.cameraSensitivity;
      } else {
        const panScale = this.camDist * 0.0014 * this.settings.cameraSensitivity;
        const sinY = Math.sin(this.camYaw);
        const cosY = Math.cos(this.camYaw);
        this.desiredTarget.x -= (dx * cosY + dy * sinY) * panScale;
        this.desiredTarget.z -= (-dx * sinY + dy * cosY) * panScale;
        this.clampCameraTarget();
      }
      return;
    }

    if (now - this.lastMoveCheck < 55 || this.activeBattleMode) return;
    this.lastMoveCheck = now;
    const hit = this.pickProvince(e.clientX, e.clientY);
    if (hit !== this.hoveredProvince) {
      this.hoveredProvince = hit;
      if (this.currentCampaign) this.syncCampaign(this.currentCampaign);
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    this.activeTouches.delete(e.pointerId);
    if (this.activeTouches.size < 2) this.lastPinchDist = 0;
    if (!this.isDragging) return;
    this.isDragging = false;
    if (this.dragMoved) return;

    if (this.activeBattleMode && this.currentBattle) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);

      const hits = this.raycaster.intersectObjects(Array.from(this.battleUnitMeshes.values()), true);
      let hitUnitId: string | null = null;
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj) {
          if (obj.userData.battleUnitId) {
            hitUnitId = obj.userData.battleUnitId;
            break;
          }
          obj = obj.parent;
        }
      }

      if (e.button === 2) {
        const pt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.groundPlane, pt)) {
          this.callbacks.onBattleGroundOrder(pt.x, pt.z, hitUnitId);
        }
      } else if (hitUnitId) {
        this.callbacks.onBattleUnitClick(hitUnitId, e.shiftKey);
      }
      return;
    }

    const provId = this.pickProvince(e.clientX, e.clientY);
    if (provId) {
      this.callbacks.onProvinceClick(provId, e.button === 2);
    }
  };

  private pickProvince(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(Array.from(this.provinceMeshes.values()), false);
    if (hits.length > 0 && hits[0].object.userData.provinceId) {
      return hits[0].object.userData.provinceId;
    }
    return null;
  }

  private clampCameraTarget() {
    const maxW = this.activeBattleMode ? 48 : HALF_MAP_W;
    const maxH = this.activeBattleMode ? 32 : HALF_MAP_H;
    this.desiredTarget.x = Math.max(-maxW, Math.min(maxW, this.desiredTarget.x));
    this.desiredTarget.z = Math.max(-maxH, Math.min(maxH, this.desiredTarget.z));
  }

  private emitOverlayProjections(lod: ZoomLevel) {
    if (!this.callbacks.onOverlayProjections || !this.currentCampaign || this.activeBattleMode) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w <= 0 || h <= 0) return;

    const banners: ProjectedArmyBanner[] = [];
    for (const [armyId, anchor] of this.armyAnchorPositions.entries()) {
      this.tmpProj.set(anchor.wx, 1.55 * this.currentMorph3d + 2.0, anchor.wz);
      this.tmpProj.project(this.camera);
      const sx = (this.tmpProj.x * 0.5 + 0.5) * w;
      const sy = (-this.tmpProj.y * 0.5 + 0.5) * h;
      const visible = this.tmpProj.z > 0 && this.tmpProj.z < 1 && sx > -60 && sx < w + 60 && sy > 20 && sy < h - 20;
      banners.push({ armyId, x: sx, y: sy, visible });
    }

    const labels: ProjectedProvinceLabel[] = [];
    const maxDistForLabel = lod === 1 ? 0 : lod === 2 ? 128 : 88;
    if (maxDistForLabel > 0) {
      // Major region labels (skip parent empires whose internal provinces are displayed cleanly at close zoom)
      for (const [provId, p] of Object.entries(this.currentCampaign.provinces)) {
        const hasInternal = getInternalProvincesForRegion(provId).length >= 2;
        if (hasInternal && lod >= 3) continue;
        const [wx, wz] = mapToWorld(p.pos[0], p.pos[1]);
        if (Math.hypot(wx - this.camTarget.x, wz - this.camTarget.z) > maxDistForLabel) continue;
        this.tmpProj.set(wx, 1.2 * this.currentMorph3d + 0.3, wz);
        this.tmpProj.project(this.camera);
        const sx = (this.tmpProj.x * 0.5 + 0.5) * w;
        const sy = (-this.tmpProj.y * 0.5 + 0.5) * h;
        const visible = this.tmpProj.z > 0 && this.tmpProj.z < 1 && sx > 16 && sx < w - 16 && sy > 46 && sy < h - 56;
        if (visible) {
          labels.push({
            provinceId: provId,
            x: sx,
            y: sy,
            visible: true,
            isInternal: false,
            displayName: p.name,
          });
        }
      }

      // Internal province labels (Samarkand, Bukhara, Khiva, Herat, Balkh, Tashkent, Andijan, etc.)
      if (lod >= 2) {
        const internalMaxDist = lod === 2 ? 78 : 74;
        for (const ip of INTERNAL_PROVINCES) {
          // On Level 2 show Timurid core provinces first for clean readability; on Levels 3–4 show all visible!
          if (lod === 2 && ip.parentRegionId !== 'timurid' && !ip.isCapital) continue;
          const [wx, wz] = mapToWorld(ip.pos[0], ip.pos[1]);
          if (Math.hypot(wx - this.camTarget.x, wz - this.camTarget.z) > internalMaxDist) continue;
          this.tmpProj.set(wx, 1.55 * this.currentMorph3d + 0.25, wz);
          this.tmpProj.project(this.camera);
          const sx = (this.tmpProj.x * 0.5 + 0.5) * w;
          const sy = (-this.tmpProj.y * 0.5 + 0.5) * h;
          const visible = this.tmpProj.z > 0 && this.tmpProj.z < 1 && sx > 20 && sx < w - 20 && sy > 48 && sy < h - 56;
          if (visible) {
            labels.push({
              provinceId: ip.id,
              parentRegionId: ip.parentRegionId,
              x: sx,
              y: sy,
              visible: true,
              isInternal: true,
              displayName: ip.name,
            });
          }
        }
      }
    }
    this.callbacks.onOverlayProjections(banners, labels, lod, this.currentMorph3d);
  }

  private animate = () => {
    if (this.destroyed) return;
    this.rafId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTs) * 0.001));
    this.lastFrameTs = now;
    const time = (now - this.startTs) * 0.001;

    // Keyboard panning
    const panSpd = this.camDist * 0.65 * dt * this.settings.cameraSensitivity;
    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    if (this.keysDown.has('w') || this.keysDown.has('arrowup')) {
      this.desiredTarget.x -= sinY * panSpd;
      this.desiredTarget.z -= cosY * panSpd;
    }
    if (this.keysDown.has('s') || this.keysDown.has('arrowdown')) {
      this.desiredTarget.x += sinY * panSpd;
      this.desiredTarget.z += cosY * panSpd;
    }
    if (this.keysDown.has('a') || this.keysDown.has('arrowleft')) {
      this.desiredTarget.x -= cosY * panSpd;
      this.desiredTarget.z += sinY * panSpd;
    }
    if (this.keysDown.has('d') || this.keysDown.has('arrowright')) {
      this.desiredTarget.x += cosY * panSpd;
      this.desiredTarget.z -= sinY * panSpd;
    }
    if (this.keysDown.has('q')) this.desiredYaw -= 1.4 * dt;
    if (this.keysDown.has('e')) this.desiredYaw += 1.4 * dt;
    this.clampCameraTarget();

    // Silky-smooth damped camera interpolation
    const damp = 1 - Math.exp(-8.5 * dt);
    this.camTarget.lerp(this.desiredTarget, damp);
    this.camDist += (this.desiredDist - this.camDist) * damp;
    this.camYaw += (this.desiredYaw - this.camYaw) * damp;

    // Smooth 2D -> 3D pitch transformation:
    // Campaign: ~84° flat 2D Empire Map (dist>=132) -> smoothly tilts down to ~36° Close 3D View (dist<=35)
    // Battle: ~82° 2D Tactical Planning (dist>=68) -> smoothly tilts down to ~34° Close 3D Combat (dist<=35)
    let pitchDeg: number;
    if (this.activeBattleMode) {
      const t = THREE.MathUtils.clamp((this.camDist - 36) / 36, 0, 1);
      pitchDeg = THREE.MathUtils.lerp(34, 82, t * t);
    } else {
      const t = THREE.MathUtils.clamp((this.camDist - 34) / 108, 0, 1);
      pitchDeg = THREE.MathUtils.lerp(36, 84, Math.pow(t, 1.35));
    }

    const pitch = THREE.MathUtils.degToRad(pitchDeg);
    const horiz = Math.cos(pitch) * this.camDist;
    this.tmpDir.set(Math.sin(this.camYaw) * horiz, Math.sin(pitch) * this.camDist, Math.cos(this.camYaw) * horiz);
    this.tmpVec.copy(this.camTarget).add(this.tmpDir);
    this.camera.position.copy(this.tmpVec);
    this.camera.lookAt(this.camTarget);

    if (!this.activeBattleMode) {
      // Continuous 2D-to-3D relief morph factor (0.06 flat 2D -> 1.0 full 3D!)
      const targetMorph = THREE.MathUtils.clamp(1.0 - (this.camDist - 40) / 88, 0.06, 1.0);
      this.currentMorph3d += (targetMorph - this.currentMorph3d) * damp;
      this.provincesReliefGroup.scale.y = this.currentMorph3d;
      this.borderLinesGroup.position.y = 0.06 + this.currentMorph3d * 1.1;
      this.roadsGroup.position.y = this.currentMorph3d * 1.1;
      this.roadsGroup.visible = this.camDist < 126;

      const lod: ZoomLevel = this.camDist >= 132 ? 1 : this.camDist >= 92 ? 2 : this.camDist >= 52 ? 3 : 4;
      if (lod !== this.lastReportedLod) {
        this.lastReportedLod = lod;
        this.callbacks.onZoomLevelChange(lod);
      }

      // View-distance culled 3D province landmarks (only visible near camera in Level 3/4!)
      const showLandmarks = this.currentMorph3d > 0.36;
      const landmarkRadius = lod === 4 ? 46 : 38;
      for (const [provId, lm] of this.provinceLandmarks.entries()) {
        const isSelected = provId === this.currentCampaign?.selectedProvinceId;
        const near = showLandmarks && (isSelected || Math.hypot(lm.wx - this.camTarget.x, lm.wz - this.camTarget.z) < landmarkRadius);
        lm.group.visible = near;
        if (near) {
          lm.group.position.y = lm.baseY * this.currentMorph3d;
          lm.group.scale.y = Math.max(0.25, this.currentMorph3d);
        }
      }

      // Capital flags visible primarily in 3D modes
      this.capitalFlagsGroup.visible = this.currentMorph3d > 0.42;
      for (const ch of this.capitalFlagsGroup.children) {
        if (ch.userData.baseY !== undefined) {
          ch.position.y = ch.userData.baseY * this.currentMorph3d + Math.sin(time * 2.6 + ch.userData.phase) * 0.06;
        }
      }

      // Subtle ocean shimmer & fleet bob
      this.oceanMat.uniforms.uTime.value = time;
      for (const fl of this.fleetsGroup.children) {
        fl.position.y = 0.12 + Math.sin(time * 2.0 + (fl.userData.phase || 0)) * 0.05;
      }

      if (this.selectionHalo.visible) {
        this.selectionHalo.position.y = 1.65 * this.currentMorph3d + 0.15;
      }

      if (now - this.lastProjectionTs > 65) {
        this.lastProjectionTs = now;
        this.emitOverlayProjections(lod);
      }
    } else if (this.battleOrderMarkerTimer > 0) {
      this.battleOrderMarkerTimer = Math.max(0, this.battleOrderMarkerTimer - dt);
      const t = 1 - this.battleOrderMarkerTimer / 0.9;
      this.battleOrderMarker.scale.setScalar(0.6 + t * 1.4);
      (this.battleOrderMarker.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
      if (this.battleOrderMarkerTimer <= 0) this.battleOrderMarker.visible = false;
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    this.destroyed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('webglcontextlost', this.onWebglLost);
    dom.removeEventListener('webglcontextrestored', this.onWebglRestored);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    disposeObjectTree(this.scene);
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}
