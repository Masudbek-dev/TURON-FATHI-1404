import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  EMBEDDED_FLAGS,
  RAW_BORDERS,
  RAW_REGIONS,
  SEA_ZONES,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../data/historicalData';
import type {
  BattleState,
  BiomeType,
  CampaignState,
  SettingsState,
  UnitClass,
  ZoomLevel,
} from '../types/game';

const MAP_SCALE = 0.22; // 997.2 -> ~219.4 units wide, 504 -> ~110.9 units deep
const HALF_MAP_W = (WORLD_WIDTH * MAP_SCALE) / 2;
const HALF_MAP_H = (WORLD_HEIGHT * MAP_SCALE) / 2;

export function mapToWorld(px: number, py: number): [number, number] {
  return [px * MAP_SCALE - HALF_MAP_W, py * MAP_SCALE - HALF_MAP_H];
}

export interface EngineCallbacks {
  onProvinceClick: (provinceId: string, rightClick: boolean) => void;
  onZoomLevelChange: (level: ZoomLevel) => void;
  onEnterBattlefieldFromZoom: (provinceId: string) => void;
  onExitBattlefieldFromZoom: () => void;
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
    return /swiftshader|llvmpipe|software|warp|mesa/i.test(info);
  } catch {
    return false;
  }
}

function createProceduralNoiseTexture(baseHex: string, contrast = 0.08): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 4;
    const bright = Math.random() > 0.5;
    ctx.fillStyle = bright
      ? `rgba(255,248,230,${(Math.random() * contrast).toFixed(3)})`
      : `rgba(40,30,18,${(Math.random() * contrast).toFixed(3)})`;
    ctx.fillRect(x, y, r, r);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFlagTexture(flagKey: string | null, fallbackColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 42;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = fallbackColor;
  ctx.fillRect(0, 0, 64, 42);
  ctx.strokeStyle = '#d4af5a';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 61, 39);
  ctx.fillStyle = 'rgba(255,245,210,0.45)';
  ctx.beginPath();
  ctx.arc(32, 21, 7, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  if (flagKey && EMBEDDED_FLAGS[flagKey]) {
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, 64, 42);
      ctx.drawImage(img, 0, 0, 64, 42);
      ctx.strokeStyle = '#d4af5a';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 62, 40);
      tex.needsUpdate = true;
    };
    img.src = EMBEDDED_FLAGS[flagKey];
  }
  return tex;
}

function createCompositeUnitMesh(type: UnitClass, colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const teamMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.55, metalness: 0.15 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9b38c, roughness: 0.85 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xaab0b6, roughness: 0.34, metalness: 0.72 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4b2a, roughness: 0.9 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4af5a, roughness: 0.38, metalness: 0.68 });
  const horseMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.88 });

  if (type === 'war_elephant') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.55, 2.9), new THREE.MeshStandardMaterial({ color: 0x76746f, roughness: 0.9 }));
    body.position.y = 1.45;
    body.castShadow = true;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.82, 8, 8), new THREE.MeshStandardMaterial({ color: 0x6f6d68, roughness: 0.9 }));
    head.position.set(0, 1.9, 1.55);
    g.add(head);
    // Tusks
    const tuskGeo = new THREE.ConeGeometry(0.11, 1.15, 6);
    for (const s of [-0.38, 0.38]) {
      const t = new THREE.Mesh(tuskGeo, new THREE.MeshStandardMaterial({ color: 0xf2e9d6, roughness: 0.45 }));
      t.position.set(s, 1.5, 2.35);
      t.rotation.x = Math.PI * 0.42;
      g.add(t);
    }
    // Legs
    for (const [lx, lz] of [[-0.75, 0.9], [0.75, 0.9], [-0.75, -0.9], [0.75, -0.9]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 1.1, 6), new THREE.MeshStandardMaterial({ color: 0x66645f, roughness: 0.9 }));
      leg.position.set(lx, 0.55, lz);
      g.add(leg);
    }
    // Howdah tower
    const howdah = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.95, 1.5), teamMat);
    howdah.position.set(0, 2.65, -0.1);
    howdah.castShadow = true;
    g.add(howdah);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 1.6), goldMat);
    trim.position.set(0, 3.15, -0.1);
    g.add(trim);
    return g;
  }

  if (type === 'battering_ram') {
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.55, 1.1, 4), woodMat);
    roof.position.y = 1.65;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1, 1, 1.75);
    roof.castShadow = true;
    g.add(roof);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.0, 2.9), woodMat);
    frame.position.y = 0.75;
    frame.castShadow = true;
    g.add(frame);
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 3.6, 8), steelMat);
    log.position.set(0, 0.85, 0.3);
    log.rotation.x = Math.PI / 2;
    g.add(log);
    return g;
  }

  if (type === 'trebuchet' || type === 'catapult') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.3, 2.6), woodMat);
    base.position.y = 0.2;
    base.castShadow = true;
    g.add(base);
    for (const s of [-0.72, 0.72]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, type === 'trebuchet' ? 2.4 : 1.4, 0.22), woodMat);
      post.position.set(s, type === 'trebuchet' ? 1.35 : 0.9, 0);
      post.castShadow = true;
      g.add(post);
    }
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, type === 'trebuchet' ? 3.2 : 2.3), woodMat);
    arm.position.set(0, type === 'trebuchet' ? 2.1 : 1.35, -0.2);
    arm.rotation.x = -0.35;
    arm.name = 'siegeArm';
    g.add(arm);
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.95 }));
    stone.position.set(0, type === 'trebuchet' ? 1.55 : 1.1, -1.3);
    g.add(stone);
    return g;
  }

  const isCav = type === 'horse_archers' || type === 'light_cavalry' || type === 'heavy_cavalry' || type === 'armored_cavalry';
  const count = isCav ? 3 : 5;
  const spread = isCav ? 1.45 : 1.15;

  for (let i = 0; i < count; i++) {
    const sub = new THREE.Group();
    const ox = (i - (count - 1) / 2) * spread;
    const oz = (i % 2 === 0 ? 0.35 : -0.35) * (isCav ? 1.0 : 1.15);
    sub.position.set(ox, 0, oz);

    let riderY = 0;
    if (isCav) {
      const hBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 1.35), type === 'armored_cavalry' ? steelMat : horseMat);
      hBody.position.y = 0.72;
      hBody.castShadow = true;
      sub.add(hBody);
      const hNeck = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, 0.36), horseMat);
      hNeck.position.set(0, 1.12, 0.6);
      hNeck.rotation.x = 0.45;
      sub.add(hNeck);
      for (const [lx, lz] of [[-0.2, 0.45], [0.2, 0.45], [-0.2, -0.45], [0.2, -0.45]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, 0.14), horseMat);
        leg.position.set(lx, 0.27, lz);
        sub.add(leg);
      }
      riderY = 1.05;
    }

    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.26, 0.72, 6),
      type === 'armored_cavalry' || type === 'heavy_cavalry' ? steelMat : teamMat
    );
    torso.position.y = riderY + 0.65;
    torso.castShadow = true;
    sub.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), skinMat);
    head.position.y = riderY + 1.18;
    sub.add(head);

    const helm = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.26, 6), steelMat);
    helm.position.y = riderY + 1.32;
    sub.add(helm);

    // Weapon / shield accents
    if (type === 'spearmen' || type === 'garrison' || type === 'heavy_cavalry' || type === 'armored_cavalry') {
      const pike = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, isCav ? 2.2 : 2.1, 5), woodMat);
      pike.position.set(0.28, riderY + 1.2, 0.2);
      pike.rotation.x = isCav ? 0.85 : 0.18;
      sub.add(pike);
    } else if (type === 'shield_infantry') {
      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.68, 0.08), teamMat);
      shield.position.set(-0.22, riderY + 0.72, 0.24);
      sub.add(shield);
    } else if (type === 'archers' || type === 'horse_archers' || type === 'crossbowmen') {
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 4, 8, Math.PI), woodMat);
      bow.position.set(0.22, riderY + 0.82, 0.26);
      bow.rotation.z = Math.PI / 2;
      sub.add(bow);
    } else {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.08), steelMat);
      blade.position.set(0.28, riderY + 0.9, 0.24);
      blade.rotation.x = 0.45;
      sub.add(blade);
    }

    g.add(sub);
  }

  // Regiment standard banner
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.9, 5), woodMat);
  pole.position.set(0, 1.45, -0.35);
  g.add(pole);
  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.56),
    new THREE.MeshStandardMaterial({ color: colorHex, side: THREE.DoubleSide, roughness: 0.75 })
  );
  cloth.position.set(0.48, 2.55, -0.35);
  g.add(cloth);

  return g;
}

export class World3DEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private pmrem: THREE.PMREMGenerator;
  private isSoftwareGl = false;
  private rafId: number | null = null;
  // Monotonic performance.now() timestamps avoid THREE.Clock getElapsedTime/getDelta starvation!
  private startTs = performance.now();
  private lastFrameTs = performance.now();
  private destroyed = false;

  // Groups
  private campaignGroup = new THREE.Group();
  private provinceMeshes = new Map<string, THREE.Mesh>();
  private provinceMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private borderLinesGroup = new THREE.Group();
  private renderedBorderCount = 0;
  private selectionHalo: THREE.Mesh;
  private routeLineGroup = new THREE.Group();
  private armiesGroup = new THREE.Group();
  private fleetsGroup = new THREE.Group();
  private capitalFlagsGroup = new THREE.Group();
  private oceanMat!: THREE.ShaderMaterial;

  // Battle group (seamless Level 4 elevated terrain plateau)
  private battleGroup = new THREE.Group();
  private battleFloor: THREE.Mesh | null = null;
  private battleWallsGroup = new THREE.Group();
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
  private activeBattleBiome: BiomeType | null = null;
  private lodTransitionCooldownUntil = 0;

  // Camera state (smooth damping — starts framed cleanly across all 80 provinces!)
  private camTarget = new THREE.Vector3(0, 0, -2);
  private desiredTarget = new THREE.Vector3(0, 0, -2);
  private camDist = 172;
  private desiredDist = 172;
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

  // Reusable math temps (zero GC in rAF)
  private tmpVec = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private currentCampaign: CampaignState | null = null;
  private currentBattle: BattleState | null = null;

  // Lighting refs for settings
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;

  constructor(container: HTMLElement, settings: SettingsState, callbacks: EngineCallbacks) {
    this.container = container;
    this.settings = settings;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xd9ceb8);
    this.scene.fog = new THREE.FogExp2(0xd9ceb8, 0.0021);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 900);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.isSoftwareGl = detectSoftwareWebGL(this.renderer);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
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

    // Warm sunlit daylight + cool sky hemisphere fill
    this.hemiLight = new THREE.HemisphereLight(0x8bb8e8, 0x7d6344, 0.85);
    this.hemiLight.position.set(0, 120, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe7be, 1.55);
    this.sunLight.position.set(95, 135, 85);
    this.sunLight.castShadow = !this.isSoftwareGl && settings.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(this.isSoftwareGl ? 512 : 2048, this.isSoftwareGl ? 512 : 2048);
    const sd = 135;
    this.sunLight.shadow.camera.left = -sd;
    this.sunLight.shadow.camera.right = sd;
    this.sunLight.shadow.camera.top = sd;
    this.sunLight.shadow.camera.bottom = -sd;
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 380;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);

    // Build ocean shader base
    this.buildOcean();

    // Build selection halo
    const haloGeo = new THREE.RingGeometry(2.8, 3.55, 32);
    haloGeo.rotateX(-Math.PI / 2);
    this.selectionHalo = new THREE.Mesh(
      haloGeo,
      new THREE.MeshBasicMaterial({ color: 0xf4c96b, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    this.selectionHalo.position.y = 3.2;
    this.selectionHalo.visible = false;
    this.campaignGroup.add(this.selectionHalo);

    // Build 80 extruded provinces + all 161 border markers from exact V4 SVG polygons
    this.buildWorldProvinces();
    this.buildBorderMarkers();
    this.campaignGroup.add(this.borderLinesGroup);
    this.campaignGroup.add(this.routeLineGroup);
    this.campaignGroup.add(this.armiesGroup);
    this.campaignGroup.add(this.fleetsGroup);
    this.campaignGroup.add(this.capitalFlagsGroup);
    this.scene.add(this.campaignGroup);

    // Battle group (initially hidden until Level 4 transition)
    const orderGeo = new THREE.RingGeometry(1.4, 2.1, 24);
    orderGeo.rotateX(-Math.PI / 2);
    this.battleOrderMarker = new THREE.Mesh(
      orderGeo,
      new THREE.MeshBasicMaterial({ color: 0xf8d46c, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    this.battleOrderMarker.visible = false;
    this.battleGroup.visible = false;
    this.battleGroup.add(this.battleWallsGroup);
    this.battleGroup.add(this.battleOrderLinesGroup);
    this.battleGroup.add(this.battleOrderMarker);
    this.scene.add(this.battleGroup);

    this.attachEvents();
    this.animate();
  }

  private buildBorderMarkers() {
    if (!RAW_BORDERS.length) return;
    const geo = new THREE.CylinderGeometry(0.28, 0.34, 0.25, 6);
    const mat = new THREE.MeshStandardMaterial({ color: 0xd4af5a, roughness: 0.5, metalness: 0.4 });
    const inst = new THREE.InstancedMesh(geo, mat, RAW_BORDERS.length);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const b of RAW_BORDERS) {
      const tuple = b as unknown as [number, number];
      if (!Array.isArray(tuple) || tuple.length < 2) continue;
      const [wx, wz] = mapToWorld(tuple[0], tuple[1]);
      dummy.position.set(wx, 1.48, wz);
      dummy.updateMatrix();
      inst.setMatrixAt(idx++, dummy.matrix);
    }
    inst.count = idx;
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    this.renderedBorderCount = idx;
    this.borderLinesGroup.add(inst);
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
    };
  }

  public resetCamera() {
    if (this.activeBattleMode) {
      this.desiredTarget.set(0, 0, 2);
      this.desiredDist = 62;
      this.desiredYaw = 0;
    } else {
      this.desiredTarget.set(0, 0, -2);
      this.desiredDist = 172;
      this.desiredYaw = 0;
      this.lastReportedLod = 1;
      this.callbacks.onZoomLevelChange(1);
    }
  }

  private applyQuality(settings: SettingsState) {
    const baseDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const maxDpr = this.isSoftwareGl ? 1 : settings.graphicsQuality === 'high' ? 2 : settings.graphicsQuality === 'medium' ? 1.5 : 1;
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
    const geo = new THREE.PlaneGeometry(520, 360, 1, 1);
    geo.rotateX(-Math.PI / 2);
    this.oceanMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color(0x1b4e73) },
        uShallow: { value: new THREE.Color(0x2f7ea6) },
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
          float w1 = sin(vUv.x * 42.0 + uTime * 0.65) * cos(vUv.y * 28.0 - uTime * 0.4);
          float w2 = sin((vUv.x + vUv.y) * 68.0 - uTime * 0.55) * 0.5;
          float f = clamp(0.45 + (w1 + w2) * 0.14, 0.0, 1.0);
          vec3 col = mix(uDeep, uShallow, f);
          float gleam = smoothstep(0.72, 0.96, f) * 0.08;
          gl_FragColor = vec4(col + gleam, 1.0);
        }
      `,
    });
    const ocean = new THREE.Mesh(geo, this.oceanMat);
    ocean.position.y = -0.35;
    ocean.receiveShadow = true;
    this.campaignGroup.add(ocean);
  }

  private buildWorldProvinces() {
    const loader = new SVGLoader();
    const grainTex = createProceduralNoiseTexture('#ffffff', 0.09);
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x3b6336, roughness: 0.9 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4228, roughness: 0.95 });
    const peakMat = new THREE.MeshStandardMaterial({ color: 0x807668, roughness: 0.92 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xefe9dc, roughness: 0.78 });
    const domeMat = new THREE.MeshStandardMaterial({ color: 0x1e8f9c, roughness: 0.24, metalness: 0.22 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd6c3a3, roughness: 0.85 });

    for (const [id, raw] of Object.entries(RAW_REGIONS)) {
      if (!raw.d) continue;
      const svgXml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}"><path d="${raw.d}"/></svg>`;
      const parsed = loader.parse(svgXml);
      if (parsed.paths.length === 0) continue;

      const shapes = SVGLoader.createShapes(parsed.paths[0]);
      if (shapes.length === 0) continue;

      // Height slightly varies by region geography for tactile relief
      const baseDepth = id === 'tibet' || id === 'kashmir' ? 2.4 : id === 'timurid' || id === 'chagatai' ? 1.55 : id === 'ottoman' || id === 'ming' ? 1.4 : 1.05;

      const extrudeGeo = new THREE.ExtrudeGeometry(shapes, {
        depth: baseDepth,
        bevelEnabled: true,
        bevelThickness: 0.16,
        bevelSize: 0.14,
        bevelSegments: 1,
        curveSegments: 3,
      });

      // Map SVG (x, y) to Three.js (x, z) lying flat with Y up!
      extrudeGeo.scale(MAP_SCALE, MAP_SCALE, 1);
      extrudeGeo.rotateX(Math.PI / 2);
      extrudeGeo.translate(-HALF_MAP_W, baseDepth, -HALF_MAP_H);

      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(raw.color || '#8d7b5d'),
        map: grainTex,
        roughness: 0.86,
        metalness: 0.04,
      });

      const mesh = new THREE.Mesh(extrudeGeo, mat);
      mesh.userData.provinceId = id;
      mesh.receiveShadow = true;
      mesh.castShadow = !this.isSoftwareGl;
      this.campaignGroup.add(mesh);
      this.provinceMeshes.set(id, mesh);
      this.provinceMaterials.set(id, mat);

      // Decorative landmarks anchored at exact province centroid
      const [wx, wz] = mapToWorld(raw.pos[0], raw.pos[1]);
      const propY = baseDepth + 0.16;

      if (id === 'timurid') {
        // Samarkand turquoise-domed Gur-e-Amir / Registan silhouette
        const base = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.3, 2.8), stoneMat);
        base.position.set(wx, propY + 0.65, wz);
        base.castShadow = true;
        this.campaignGroup.add(base);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.68), domeMat);
        dome.position.set(wx, propY + 1.55, wz);
        this.campaignGroup.add(dome);
        for (const [mx, mz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) {
          const min = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 3.0, 6), stoneMat);
          min.position.set(wx + mx, propY + 1.5, wz + mz);
          this.campaignGroup.add(min);
        }
      } else if (id === 'tibet' || id === 'kashmir' || id === 'georgia' || id === 'chagatai') {
        // Mountain peaks with snow caps
        for (let i = 0; i < 3; i++) {
          const ox = (i - 1) * 1.9 + (i === 1 ? 0.3 : 0);
          const oz = (i === 1 ? -1.4 : 1.0);
          const h = 2.6 + (i === 1 ? 1.4 : 0);
          const cone = new THREE.Mesh(new THREE.ConeGeometry(1.4, h, 5), peakMat);
          cone.position.set(wx + ox, propY + h / 2, wz + oz);
          cone.castShadow = true;
          this.campaignGroup.add(cone);
          const cap = new THREE.Mesh(new THREE.ConeGeometry(0.58, h * 0.4, 5), snowMat);
          cap.position.set(wx + ox, propY + h * 0.82, wz + oz);
          this.campaignGroup.add(cap);
        }
      } else if (id === 'moscow' || id === 'poland' || id === 'hre' || id === 'novgorod' || id === 'kalmar') {
        // Pine clusters
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2;
          const ox = Math.cos(ang) * 1.65;
          const oz = Math.sin(ang) * 1.45;
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.6, 5), trunkMat);
          trunk.position.set(wx + ox, propY + 0.3, wz + oz);
          this.campaignGroup.add(trunk);
          const crown = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.5, 6), treeMat);
          crown.position.set(wx + ox, propY + 1.15, wz + oz);
          this.campaignGroup.add(crown);
        }
      } else if (raw.type !== 'neutral') {
        // Stone citadel keep for historical empires
        const keep = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.45, 1.5), stoneMat);
        keep.position.set(wx, propY + 0.72, wz);
        keep.castShadow = true;
        this.campaignGroup.add(keep);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.85, 4), new THREE.MeshStandardMaterial({ color: raw.color, roughness: 0.7 }));
        roof.position.set(wx, propY + 1.85, wz);
        roof.rotation.y = Math.PI / 4;
        this.campaignGroup.add(roof);
      }

      // Real 3D embedded flag banner on key capitals
      if (raw.flag && EMBEDDED_FLAGS[raw.flag]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.2, 5), new THREE.MeshStandardMaterial({ color: 0x5c4228 }));
        pole.position.set(wx + 2.4, propY + 2.6, wz - 0.8);
        this.capitalFlagsGroup.add(pole);
        const banner = new THREE.Mesh(
          new THREE.PlaneGeometry(3.2, 2.05),
          new THREE.MeshBasicMaterial({ map: createFlagTexture(raw.flag, raw.color), side: THREE.DoubleSide })
        );
        banner.position.set(wx + 4.0, propY + 4.15, wz - 0.8);
        banner.userData.baseY = banner.position.y;
        banner.userData.phase = Math.random() * Math.PI * 2;
        this.capitalFlagsGroup.add(banner);
      }
    }
  }

  public syncCampaign(state: CampaignState) {
    this.currentCampaign = state;

    // Recolor provinces based on current ownership
    for (const [id, prov] of Object.entries(state.provinces)) {
      const mat = this.provinceMaterials.get(id);
      if (!mat) continue;
      const ownerFac = state.factions[prov.owner];
      const baseColor = new THREE.Color(ownerFac?.color || prov.initialColor);
      if (id === state.selectedProvinceId) {
        baseColor.lerp(new THREE.Color(0xfff1c4), 0.25);
      } else if (id === this.hoveredProvince) {
        baseColor.lerp(new THREE.Color(0xffffff), 0.14);
      }
      mat.color.copy(baseColor);
    }

    // Selection halo
    if (state.selectedProvinceId && state.provinces[state.selectedProvinceId]) {
      const p = state.provinces[state.selectedProvinceId];
      const [wx, wz] = mapToWorld(p.pos[0], p.pos[1]);
      this.selectionHalo.position.set(wx, 2.75, wz);
      this.selectionHalo.visible = true;
    } else {
      this.selectionHalo.visible = false;
    }

    // Route-planning curved arrows
    this.clearGroup(this.routeLineGroup);
    if (state.selectedArmyId && state.plannedRoute.length > 0) {
      const army = state.armies[state.selectedArmyId];
      if (army && state.provinces[army.provinceId]) {
        const pts: THREE.Vector3[] = [];
        const startP = state.provinces[army.provinceId];
        const [sx, sz] = mapToWorld(startP.pos[0], startP.pos[1]);
        pts.push(new THREE.Vector3(sx, 3.2, sz));
        for (const nid of state.plannedRoute) {
          const np = state.provinces[nid];
          if (!np) continue;
          const [nx, nz] = mapToWorld(np.pos[0], np.pos[1]);
          pts.push(new THREE.Vector3(nx, 3.2, nz));
        }
        if (pts.length >= 2) {
          const curve = new THREE.CatmullRomCurve3(pts);
          const tube = new THREE.TubeGeometry(curve, pts.length * 10, 0.34, 6, false);
          const mesh = new THREE.Mesh(
            tube,
            new THREE.MeshBasicMaterial({ color: 0xf4c96b, transparent: true, opacity: 0.9 })
          );
          this.routeLineGroup.add(mesh);
        }
      }
    }

    // Rebuild army markers on campaign map
    this.clearGroup(this.armiesGroup);
    const armiesByProv = new Map<string, number>();
    for (const army of Object.values(state.armies)) {
      const prov = state.provinces[army.provinceId];
      if (!prov) continue;
      const offsetIdx = armiesByProv.get(prov.id) || 0;
      armiesByProv.set(prov.id, offsetIdx + 1);
      const [wx, wz] = mapToWorld(prov.pos[0], prov.pos[1]);
      const fac = state.factions[army.owner];
      const marker = new THREE.Group();
      marker.position.set(wx - 1.8 + offsetIdx * 1.9, 1.8, wz + 2.0);
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.15, 0.55, 8),
        new THREE.MeshStandardMaterial({ color: army.id === state.selectedArmyId ? 0xf4c96b : fac?.color || 0xc44b3d, roughness: 0.45, metalness: 0.3 })
      );
      base.castShadow = true;
      marker.add(base);
      const token = new THREE.Mesh(
        new THREE.ConeGeometry(0.62, 1.85, 6),
        new THREE.MeshStandardMaterial({ color: fac?.color || 0xc44b3d, roughness: 0.5 })
      );
      token.position.y = 1.15;
      token.castShadow = true;
      marker.add(token);
      const finial = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 6, 6),
        new THREE.MeshStandardMaterial({ color: 0xd4af5a, metalness: 0.72, roughness: 0.3 })
      );
      finial.position.y = 2.15;
      marker.add(finial);
      this.armiesGroup.add(marker);
    }

    // Rebuild naval fleet markers in exact SEA_ZONES coordinates
    this.clearGroup(this.fleetsGroup);
    for (const fl of Object.values(state.fleets)) {
      const sea = SEA_ZONES[fl.seaZoneId];
      if (!sea) continue;
      const [wx, wz] = mapToWorld(sea.center[0], sea.center[1]);
      const fac = state.factions[fl.owner];
      const ship = new THREE.Group();
      ship.position.set(wx + (fl.owner === 'timurid' ? -2 : 2), 0.15, wz);
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.42, 2.5),
        new THREE.MeshStandardMaterial({ color: 0x5d4026, roughness: 0.88 })
      );
      hull.castShadow = true;
      ship.add(hull);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.9, 5), new THREE.MeshStandardMaterial({ color: 0x4b331d }));
      mast.position.y = 1.0;
      ship.add(mast);
      const sail = new THREE.Mesh(
        new THREE.PlaneGeometry(1.45, 1.25),
        new THREE.MeshStandardMaterial({ color: 0xf4eee0, side: THREE.DoubleSide, roughness: 0.82 })
      );
      sail.position.set(0, 1.25, 0.12);
      ship.add(sail);
      const pennant = new THREE.Mesh(
        new THREE.PlaneGeometry(0.75, 0.36),
        new THREE.MeshBasicMaterial({ color: fac?.color || 0x1e8f9c, side: THREE.DoubleSide })
      );
      pennant.position.set(0.35, 2.0, 0);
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
    this.lodTransitionCooldownUntil = performance.now() + 700;
    if (level === 1) {
      this.desiredDist = 172;
      this.desiredTarget.set(0, 0, -2);
    } else if (level === 2) {
      this.desiredDist = 82;
    } else if (level === 3) {
      this.desiredDist = 38;
    } else if (level === 4) {
      this.desiredDist = 56;
    }
  }

  public setBattleMode(active: boolean, battle: BattleState | null) {
    this.activeBattleMode = active;
    this.currentBattle = battle;
    this.campaignGroup.visible = !active;
    this.battleGroup.visible = active;
    this.lodTransitionCooldownUntil = performance.now() + 800;

    if (active && battle) {
      this.scene.background = new THREE.Color(battle.biome === 'desert' ? 0xe0cda8 : battle.biome === 'mountain' ? 0xcad3d9 : 0xd5ccb8);
      (this.scene.fog as THREE.FogExp2).color.copy(this.scene.background as THREE.Color);
      (this.scene.fog as THREE.FogExp2).density = 0.0042;
      this.desiredTarget.set(0, 0, 2);
      this.camTarget.set(0, 0, 2);
      this.desiredDist = 60;
      this.camDist = 64;
      this.desiredYaw = 0;
      this.camYaw = 0;
      this.buildBattleArena(battle);
      this.syncBattle(battle);
      this.lastReportedLod = 4;
      this.callbacks.onZoomLevelChange(4);
    } else {
      this.scene.background = new THREE.Color(0xd9ceb8);
      (this.scene.fog as THREE.FogExp2).color.setHex(0xd9ceb8);
      (this.scene.fog as THREE.FogExp2).density = 0.0021;
      this.clearBattleMeshes();
      this.desiredDist = 48;
      if (this.currentCampaign?.selectedProvinceId) {
        this.focusProvince(this.currentCampaign.selectedProvinceId);
      }
      this.lastReportedLod = 3;
      this.callbacks.onZoomLevelChange(3);
    }
  }

  public pulseOrderMarker(x: number, z: number, hostile = false) {
    this.battleOrderMarker.position.set(x, 0.35, z);
    (this.battleOrderMarker.material as THREE.MeshBasicMaterial).color.setHex(hostile ? 0xe05846 : 0xf8d46c);
    this.battleOrderMarker.scale.setScalar(0.6);
    this.battleOrderMarker.visible = true;
    this.battleOrderMarkerTimer = 0.9;
  }

  private buildBattleArena(battle: BattleState) {
    if (this.activeBattleBiome === battle.biome && this.battleFloor && battle.isSiege === (this.battleWallsGroup.children.length > 0)) {
      return;
    }
    this.activeBattleBiome = battle.biome;
    if (this.battleFloor) {
      this.battleGroup.remove(this.battleFloor);
      this.battleFloor.geometry.dispose();
    }
    this.clearGroup(this.battleWallsGroup);
    this.battleGateMesh = null;

    const palette: Record<BiomeType, string> = {
      plains: '#8fa362',
      steppe: '#a89f68',
      highland: '#8d8c69',
      mountain: '#8a8275',
      forest: '#5c7c4a',
      desert: '#c9a972',
      river: '#7f9960',
      coastal: '#9ea879',
    };
    const floorTex = createProceduralNoiseTexture(palette[battle.biome] || '#9e976a', 0.14);
    floorTex.repeat.set(6, 4);

    const floorGeo = new THREE.PlaneGeometry(116, 86, 28, 22);
    floorGeo.rotateX(-Math.PI / 2);
    const pos = floorGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y =
        battle.biome === 'mountain' || battle.biome === 'highland'
          ? Math.sin(x * 0.08) * 1.4 + Math.cos(z * 0.09) * 1.1 + (z < -12 ? 1.8 : 0)
          : battle.biome === 'river'
            ? Math.abs(x) < 6 ? -0.45 : 0.4
            : Math.sin(x * 0.05) * 0.35 + Math.cos(z * 0.07) * 0.25;
      pos.setY(i, y);
    }
    floorGeo.computeVertexNormals();

    this.battleFloor = new THREE.Mesh(
      floorGeo,
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.92, metalness: 0.02 })
    );
    this.battleFloor.receiveShadow = true;
    this.battleFloor.name = 'battleFloor';
    this.battleGroup.add(this.battleFloor);

    // River ribbon + stone bridge crossing bottleneck for river biome
    if (battle.biome === 'river') {
      const river = new THREE.Mesh(
        new THREE.PlaneGeometry(10, 86),
        new THREE.MeshStandardMaterial({ color: 0x2f7ea6, roughness: 0.18, metalness: 0.1 })
      );
      river.rotation.x = -Math.PI / 2;
      river.position.y = -0.15;
      this.battleWallsGroup.add(river);

      const bridgeMat = new THREE.MeshStandardMaterial({ color: 0xb7a68a, roughness: 0.88 });
      const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.55, 7.2), bridgeMat);
      bridgeDeck.position.set(0, 0.35, 3);
      bridgeDeck.receiveShadow = true;
      bridgeDeck.castShadow = true;
      this.battleWallsGroup.add(bridgeDeck);
      for (const side of [-1, 1]) {
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.55, 0.45), bridgeMat);
        parapet.position.set(0, 0.78, 3 + side * 3.35);
        this.battleWallsGroup.add(parapet);
      }
    }

    // Fortress walls, towers & breakable gate for sieges
    this.battleRubbleGroup = null;
    if (battle.isSiege) {
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0xc8b596, roughness: 0.88 });
      const darkStone = new THREE.MeshStandardMaterial({ color: 0x8f806b, roughness: 0.92 });
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x5d3d22, roughness: 0.92 });

      for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(36, 4.4, 2.8), stoneMat);
        wall.position.set(side * 22.5, 2.2, -9.5);
        wall.castShadow = true;
        wall.receiveShadow = true;
        this.battleWallsGroup.add(wall);

        const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 6.2, 8), darkStone);
        tower.position.set(side * 7.5, 3.1, -9.5);
        tower.castShadow = true;
        this.battleWallsGroup.add(tower);

        const outerTower = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.2, 6.6, 8), darkStone);
        outerTower.position.set(side * 38, 3.3, -9.5);
        outerTower.castShadow = true;
        this.battleWallsGroup.add(outerTower);
      }

      // Breakable wooden castle gate
      this.battleGateMesh = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.8, 1.4), woodMat);
      this.battleGateMesh.position.set(0, 1.9, -9.5);
      this.battleGateMesh.castShadow = true;
      this.battleWallsGroup.add(this.battleGateMesh);

      // Breach rubble cluster (shown once gate or walls fall)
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
  }

  public syncBattle(battle: BattleState) {
    this.currentBattle = battle;
    if (!this.activeBattleMode) return;

    // Gate visibility/breach feedback + rubble
    const gateBreached = battle.gateHp <= 0 || battle.wallHp <= 0;
    if (this.battleGateMesh) {
      if (gateBreached) {
        this.battleGateMesh.scale.y = 0.12;
        this.battleGateMesh.position.y = 0.25;
        this.battleGateMesh.rotation.x = Math.PI * 0.48;
      } else {
        this.battleGateMesh.scale.y = 1;
        this.battleGateMesh.position.y = 1.9;
        this.battleGateMesh.rotation.x = 0;
      }
    }
    if (this.battleRubbleGroup) {
      this.battleRubbleGroup.visible = gateBreached;
    }

    const aliveIds = new Set<string>();
    const time = (performance.now() - this.startTs) * 0.001;

    // Rebuild lightweight order trajectory lines for selected player units
    this.clearGroup(this.battleOrderLinesGroup);
    for (const u of battle.units) {
      if (u.side === 'attacker' && u.selected && u.count > 0 && Math.hypot(u.targetX - u.x, u.targetZ - u.z) > 1.2) {
        const lineGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(u.x, u.elevation + 0.35, u.z),
          new THREE.Vector3(u.targetX, u.elevation + 0.35, u.targetZ),
        ]);
        const lineMat = new THREE.LineBasicMaterial({
          color: u.order === 'attack' || u.order === 'charge' || u.order === 'siege_gate' ? 0xe86b56 : 0xf8d46c,
          transparent: true,
          opacity: 0.72,
        });
        this.battleOrderLinesGroup.add(new THREE.Line(lineGeo, lineMat));
      }
    }

    for (const u of battle.units) {
      if (u.count <= 0) continue;
      aliveIds.add(u.id);

      let mesh = this.battleUnitMeshes.get(u.id);
      if (!mesh) {
        const facColor = this.currentCampaign?.factions[u.owner]?.color || (u.side === 'attacker' ? '#1e8f9c' : '#b24b3d');
        mesh = createCompositeUnitMesh(u.type, facColor);
        mesh.userData.battleUnitId = u.id;
        this.battleGroup.add(mesh);
        this.battleUnitMeshes.set(u.id, mesh);

        const ringGeo = new THREE.RingGeometry(2.3, 2.75, 24);
        ringGeo.rotateX(-Math.PI / 2);
        const ring = new THREE.Mesh(
          ringGeo,
          new THREE.MeshBasicMaterial({
            color: u.side === 'attacker' ? 0xf4c96b : 0xd95848,
            transparent: true,
            opacity: u.selected ? 0.95 : 0.28,
            side: THREE.DoubleSide,
          })
        );
        this.battleGroup.add(ring);
        this.battleUnitRings.set(u.id, ring);

        // Subtle floating HP & morale bar strip above regiment
        const barGroup = new THREE.Group();
        const bg = new THREE.Mesh(
          new THREE.PlaneGeometry(3.2, 0.56),
          new THREE.MeshBasicMaterial({ color: 0x120e0b, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
        );
        barGroup.add(bg);
        const hpFill = new THREE.Mesh(
          new THREE.PlaneGeometry(3.0, 0.2),
          new THREE.MeshBasicMaterial({ color: u.side === 'attacker' ? 0x5cc4d1 : 0xde6452, side: THREE.DoubleSide })
        );
        hpFill.position.set(0, 0.11, 0.02);
        barGroup.add(hpFill);
        const morFill = new THREE.Mesh(
          new THREE.PlaneGeometry(3.0, 0.16),
          new THREE.MeshBasicMaterial({ color: 0xe6be63, side: THREE.DoubleSide })
        );
        morFill.position.set(0, -0.12, 0.02);
        barGroup.add(morFill);
        this.battleGroup.add(barGroup);
        this.battleUnitBars.set(u.id, { group: barGroup, hpFill, morFill });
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
      // Distinct class silhouette motion: cavalry charge lean, elephant sway, infantry strike tilt, archer bow aim
      if (isCav && u.charging) {
        mesh.rotation.x = 0.16;
        mesh.rotation.z = moving ? Math.sin(time * 12 + u.z) * 0.05 : 0;
      } else if (u.type === 'war_elephant') {
        mesh.rotation.x = 0;
        mesh.rotation.z = moving ? Math.sin(time * 3.8 + u.x) * 0.07 : 0;
      } else if (isRanged && fighting) {
        mesh.rotation.x = -0.09;
        mesh.rotation.z = 0;
      } else if (fighting) {
        mesh.rotation.x = Math.sin(time * 14 + u.x) * 0.1;
        mesh.rotation.z = Math.cos(time * 11 + u.z) * 0.05;
      } else {
        mesh.rotation.x = 0;
        mesh.rotation.z = 0;
      }

      const scaleF = 0.65 + 0.45 * Math.max(0.25, u.count / u.maxCount);
      mesh.scale.setScalar(u.type === 'war_elephant' ? 1.05 : scaleF);

      const siegeArm = mesh.getObjectByName('siegeArm');
      if (siegeArm) {
        siegeArm.rotation.x = u.attackCooldown > 1.2 ? -0.95 : -0.25;
      }

      const ring = this.battleUnitRings.get(u.id);
      if (ring) {
        ring.position.set(u.x, u.elevation + 0.12, u.z);
        const mat = ring.material as THREE.MeshBasicMaterial;
        mat.opacity = u.selected ? 0.95 : u.routing ? 0.12 : 0.25;
        mat.color.setHex(u.selected ? 0xf8d46c : u.side === 'attacker' ? 0x3ea8b6 : 0xc94a38);
      }

      const bar = this.battleUnitBars.get(u.id);
      if (bar) {
        const barH = u.type === 'war_elephant' ? 4.3 : isCav ? 3.5 : 3.2;
        bar.group.position.set(u.x, u.elevation + barH, u.z);
        bar.group.rotation.y = this.camYaw;
        const hpRatio = Math.max(0.04, Math.min(1, u.count / Math.max(1, u.maxCount)));
        const morRatio = Math.max(0.04, Math.min(1, u.morale / 100));
        bar.hpFill.scale.x = hpRatio;
        bar.hpFill.position.x = -1.5 * (1 - hpRatio);
        bar.morFill.scale.x = morRatio;
        bar.morFill.position.x = -1.5 * (1 - morRatio);
        (bar.morFill.material as THREE.MeshBasicMaterial).color.setHex(
          u.routing ? 0xd9483b : u.morale < 45 ? 0xe68a39 : 0xe8c468
        );
      }
    }

    // Remove dead units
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
        new THREE.MeshBasicMaterial({ color: 0xf6e6b8 })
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
      m.scale.setScalar(p.kind === 'boulder' ? 2.4 : 0.9);
      (m.material as THREE.MeshBasicMaterial).color.setHex(p.kind === 'boulder' ? 0x5c5346 : 0xfff0c2);
    });

    // Particles sync
    while (this.battlePartMeshes.length < battle.particles.length) {
      const m = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.28, 0),
        new THREE.MeshBasicMaterial({ color: 0xd9c6a3, transparent: true, opacity: 0.7 })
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
      m.scale.setScalar(Math.max(0.2, 1.3 * (1 - t)));
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 0.8 * (1 - t));
      mat.color.setHex(pt.kind === 'spark' ? 0xffb347 : pt.kind === 'debris' ? 0x73634e : 0xdccbb0);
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
    const minD = this.activeBattleMode ? 18 : 20;
    const maxD = this.activeBattleMode ? 96 : 235;
    const prevDist = this.desiredDist;
    const zoomFactor = e.deltaY > 0 ? 1.13 : 0.885;
    const sensitivity = Math.max(0.5, Math.min(2, this.settings.cameraSensitivity));
    const adjustedFactor = 1 + (zoomFactor - 1) * sensitivity;
    const nextDist = Math.max(minD, Math.min(maxD, prevDist * adjustedFactor));

    // Cursor-anchored zoom: keep the terrain point under the cursor stationary while zooming!
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const cursorGround = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, cursorGround)) {
      const pull = e.deltaY < 0 ? 0.18 : -0.06;
      this.desiredTarget.lerp(cursorGround, Math.max(-0.08, Math.min(0.24, pull)));
      this.clampCameraTarget();
    }

    this.desiredDist = nextDist;

    // Seamless continuous zoom threshold into Level 4 Battlefield / back out to campaign map!
    const now = performance.now();
    if (now > this.lodTransitionCooldownUntil) {
      if (!this.activeBattleMode && e.deltaY < 0 && this.desiredDist <= 24.5) {
        const hoverOrSelected = this.pickProvince(e.clientX, e.clientY) || this.currentCampaign?.selectedProvinceId || 'timurid';
        this.lodTransitionCooldownUntil = now + 900;
        this.callbacks.onEnterBattlefieldFromZoom(hoverOrSelected);
      } else if (this.activeBattleMode && this.currentBattle?.isSkirmish && e.deltaY > 0 && this.desiredDist >= 92) {
        this.lodTransitionCooldownUntil = now + 900;
        this.callbacks.onExitBattlefieldFromZoom();
      }
    }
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
          const minD = this.activeBattleMode ? 18 : 24;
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

      // Check unit hit first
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
    const maxW = this.activeBattleMode ? 42 : HALF_MAP_W;
    const maxH = this.activeBattleMode ? 28 : HALF_MAP_H;
    this.desiredTarget.x = Math.max(-maxW, Math.min(maxW, this.desiredTarget.x));
    this.desiredTarget.z = Math.max(-maxH, Math.min(maxH, this.desiredTarget.z));
  }

  private animate = () => {
    if (this.destroyed) return;
    this.rafId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTs) * 0.001));
    this.lastFrameTs = now;
    const time = (now - this.startTs) * 0.001;

    // Keyboard WASD / arrow panning & Q/E rotation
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

    // Smooth camera interpolation (isometric tilt shifts cleanly from steep strategic ~56° down to ~35° tactical!)
    const damp = 1 - Math.exp(-9 * dt);
    this.camTarget.lerp(this.desiredTarget, damp);
    this.camDist += (this.desiredDist - this.camDist) * damp;
    this.camYaw += (this.desiredYaw - this.camYaw) * damp;

    const pitch = this.activeBattleMode
      ? THREE.MathUtils.degToRad(36)
      : THREE.MathUtils.degToRad(THREE.MathUtils.clamp(38 + (this.camDist - 35) * 0.14, 36, 56));

    const horiz = Math.cos(pitch) * this.camDist;
    this.tmpDir.set(Math.sin(this.camYaw) * horiz, Math.sin(pitch) * this.camDist, Math.cos(this.camYaw) * horiz);
    this.tmpVec.copy(this.camTarget).add(this.tmpDir);
    this.camera.position.copy(this.tmpVec);
    this.camera.lookAt(this.camTarget);

    // Report LOD framing level cleanly on campaign map
    if (!this.activeBattleMode) {
      const lod: ZoomLevel = this.camDist > 125 ? 1 : this.camDist > 58 ? 2 : 3;
      if (lod !== this.lastReportedLod) {
        this.lastReportedLod = lod;
        this.callbacks.onZoomLevelChange(lod);
      }
      // Subtle ocean shader animation, bobbing fleets & waving flags
      this.oceanMat.uniforms.uTime.value = time;
      for (const fl of this.fleetsGroup.children) {
        fl.position.y = 0.15 + Math.sin(time * 2.2 + (fl.userData.phase || 0)) * 0.08;
      }
      for (const ch of this.capitalFlagsGroup.children) {
        if (ch.userData.baseY !== undefined) {
          ch.position.y = ch.userData.baseY + Math.sin(time * 3 + ch.userData.phase) * 0.09;
        }
      }
      if (this.selectionHalo.visible) {
        this.selectionHalo.rotation.z = time * 0.4;
      }
    } else if (this.battleOrderMarkerTimer > 0) {
      this.battleOrderMarkerTimer = Math.max(0, this.battleOrderMarkerTimer - dt);
      const t = 1 - this.battleOrderMarkerTimer / 0.9;
      this.battleOrderMarker.scale.setScalar(0.6 + t * 1.4);
      (this.battleOrderMarker.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;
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
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}
