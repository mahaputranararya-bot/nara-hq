// The world map: WebGL drawing (PixiJS), camera (pan/zoom), hover/click picking and labels.
// It only READS game data; clicks are reported back through callbacks.

import {
  Application,
  BitmapFont,
  BitmapText,
  BufferImageSource,
  Container,
  Geometry,
  GlProgram,
  Graphics,
  Mesh,
  Shader,
  Sprite,
  type Texture,
} from 'pixi.js';
import type { WorldData } from '../data/world';
import {
  buildBorderLines,
  buildRegionLines,
  frontLineLines,
  regionOutlineLines,
  buildFillBuffers,
  buildGraticule,
  buildLineBuffers,
  type ProvinceShape,
} from './geometry';
import { ProvincePicker } from './picking';
import { project, unproject, WORLD_BOUNDS } from './projection';
import { FILL_FRAGMENT, FILL_VERTEX, LINE_FRAGMENT, LINE_VERTEX } from './shaders';
import { siteIconGraphics, siteRingGraphics } from './siteIcons';

const TEX_WIDTH = 256;
const OCEAN = 0x0c1a27;
const MAX_ZOOM_FACTOR = 40;

export interface MapCallbacks {
  /** Province under the pointer changed (-1 = sea). */
  onHover?(province: number, clientX: number, clientY: number): void;
  /** A province (or the sea, -1) was clicked without dragging; lon/lat of the click. */
  onClick?(province: number, lon: number, lat: number): void;
  /** Rework 7b: a strait icon (sea area index) was clicked. */
  onZoneClick?(zone: number): void;
  /** A unit chip was clicked (its province); `add` = Shift held (add to the selection). */
  onChipClick?(province: number, add: boolean): void;
  /** Right-click on a province (move order); lon/lat of the click (sea clicks give province −1). */
  onRightClick?(province: number, lon: number, lat: number): void;
  /** A fleet or air wing marker was clicked (its key); `add` = Shift held. */
  onNavalClick?(key: string, add: boolean): void;
  /** Shift + drag box: provinces whose chips are inside the box. */
  onBoxSelect?(provinces: number[], add: boolean): void;
  /** Rework 5c: pointer over a resource site icon (−1 = left it). */
  onSiteHover?(site: number, clientX: number, clientY: number): void;
  /** Rework 5c: a resource site icon was clicked. */
  onSiteClick?(site: number): void;
}

/** Rework 5c: one resource site icon (Resources map mode). x, y in map units. */
export interface SiteMarker {
  /** Site index (SITES order). */
  i: number;
  x: number;
  y: number;
  res: string;
  colour: number;
  /** Radius in screen pixels at the whole-world view (bigger = more output). */
  r: number;
  own: boolean;
  /** Running dry (below 20% of its start reserve): drawn faded. */
  dim: boolean;
  /** Found but not built yet (level 0): drawn faded and small. */
  idle: boolean;
}

/** Icon texture size in pixels (drawn once, scaled per marker). */
const SITE_TEX = 40;

/** One counter on the map: all divisions of one country in one province. */
/** Rework 8: an attack in progress drawn as an arrow from one province towards another, with a % label. */
export interface AttackArrowView {
  from: number;
  to: number;
  colour: number;
  /** 0–1. */
  progress: number;
  battle: boolean;
  /** The player's side attacks (gold outline). */
  ours: boolean;
}

export interface UnitChip {
  prov: number;
  colour: number;
  count: number;
  own: boolean;
  selected: boolean;
  /** Shown at every zoom (player's units, countries at war); others only when zoomed in. */
  always: boolean;
}

/** Stage 6: a fleet (at a sea zone's centre) or an air wing (at its base) on the map. x, y in map units. */
export interface NavalMarker {
  key: string;
  kind: 'fleet' | 'air';
  x: number;
  y: number;
  colour: number;
  count: number;
  own: boolean;
  selected: boolean;
  always: boolean;
  /** Fleets sailing / wings flying a mission away from home (drawn with a dashed edge). */
  active?: boolean;
}

/** Stage 6: a sea zone disc (naval map mode, or while a fleet is selected). */
export interface ZoneMarker {
  x: number;
  y: number;
  colour: number;
  name: string;
  /** Rework 7a: the real sea area's outer rings (map units); drawn as a filled shape instead of a disc. */
  poly?: [number, number][][];
  /** Strait or canal (drawn brighter), and closed to shipping. */
  strait?: boolean;
  shut?: boolean;
  km2?: number;
  /** Rework 7b: second label line (straits: who holds the coasts, or "Closed by X"). */
  sub?: string;
  /** Rework 7b: area index, and the area open in the sea panel (outlined). */
  i?: number;
  selected?: boolean;
  /** Rework 7b: a part of an ocean ("Indian (north 2)"): at world zoom only one label per ocean ("Indian"). */
  ocean?: boolean;
}

/** Rework 7c: air regions in the Sea & air mode: region of each province, labels, the region open in the panel. */
export interface AirRegionView {
  provRegion: number[];
  labels: { x: number; y: number; name: string; km2: number; colour: number; i: number; sub?: string }[];
  selected: number;
}

/** Rework 7b: a fleet route along the area graph (map units) with its arrival label. */
export interface FleetLine {
  pts: [number, number][];
  label: string;
  /** Ordered today, sails from tomorrow. */
  pending?: boolean;
}

/** Stage 6 step 3: a trade route (exporter -> buyer) in map units, coloured by resource. */
export interface TradeLine {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  colour: number;
  width: number;
  /** Rework 7b: the sea path (map units, from seller to buyer); drawn instead of the curve. */
  pts?: [number, number][];
  /** Rework 7b: the way it went before a strait closed (faint dashed red). */
  ghost?: boolean;
}

const CHIP_FONT = 'DaulatChip';
/** Unit chips of other countries show from this zoom (relative to the whole-world view). */
export const CHIP_ZOOM = 3;

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A set of thick lines drawn with a constant on-screen width. */
class LineLayer {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly uniforms: { uHalfWidth: number; uPixelSize: number; uLineColor: Float32Array };

  constructor(lines: number[][][], widthPx: number, colour: number, alpha: number) {
    const program = GlProgram.from({ vertex: LINE_VERTEX, fragment: LINE_FRAGMENT, name: 'map-line' });
    const c = [((colour >> 16) & 255) / 255, ((colour >> 8) & 255) / 255, (colour & 255) / 255, alpha];
    const shader = new Shader({
      glProgram: program,
      resources: {
        lineUniforms: {
          uHalfWidth: { value: widthPx / 2, type: 'f32' },
          uPixelSize: { value: 1, type: 'f32' },
          uLineColor: { value: new Float32Array(c), type: 'vec4<f32>' },
        },
      },
    });
    this.mesh = new Mesh({ geometry: LineLayer.geometry(lines), shader });
    this.mesh.visible = lines.length > 0;
    this.uniforms = (shader.resources.lineUniforms as any).uniforms;
  }

  static geometry(lines: number[][][]): Geometry {
    // Empty GPU buffers are not allowed, so an empty layer gets one invisible zero-length line.
    const b = buildLineBuffers(lines.length ? lines : [[[0, 0], [0, 1e-4]]]);
    return new Geometry({
      attributes: {
        aPosition: { buffer: b.positions, format: 'float32x2' },
        aNormal: { buffer: b.normals, format: 'float32x2' },
      },
      indexBuffer: b.indices,
    });
  }

  setLines(lines: number[][][]) {
    const old = this.mesh.geometry;
    this.mesh.geometry = LineLayer.geometry(lines);
    this.mesh.visible = lines.length > 0;
    old.destroy(true);
  }

  setZoom(pixelSize: number) {
    this.uniforms.uPixelSize = pixelSize;
  }

  setWidth(px: number) {
    this.uniforms.uHalfWidth = px / 2;
  }

  setAlpha(a: number) {
    this.uniforms.uLineColor[3] = a;
    this.mesh.visible = a > 0.01;
  }
}

interface Label {
  country: string;
  text: BitmapText;
  x: number;
  y: number;
  size: number;
  /** Territory labels (e.g. Greenland) are drawn dimmer. */
  minor: boolean;
}

const LABEL_FONT = 'DaulatLabel';
const LABEL_FONT_SIZE = 32;
const PROVINCE_FONT = 'DaulatProvince';
const PROVINCE_FONT_SIZE = 22;

interface ProvinceLabel {
  id: number;
  x: number;
  y: number;
  /** Font size in map units (screen size = this * zoom scale). */
  size: number;
  text: BitmapText | null; // created the first time it is needed
}

export class MapView {
  readonly app: Application;
  private readonly world = new Container();
  private readonly overlay = new Container();
  private readonly labelLayer = new Container();
  private readonly capitalLayer = new Container();
  private capitals: { sprite: Sprite; x: number; y: number }[] = [];
  private readonly shapes: ProvinceShape[];
  private readonly picker: ProvincePicker;
  private readonly data: WorldData;
  private callbacks: MapCallbacks = {};

  private ownerTex!: BufferImageSource;
  private ctrlTex!: BufferImageSource;
  private stateTex!: BufferImageSource;
  private fillUniforms!: { uDimOthers: number; uPixelRatio: number };
  private provinceBorders!: LineLayer;
  private countryBorders!: LineLayer;
  private coastLines!: LineLayer;
  private graticule!: LineLayer;
  private hoverOutline!: LineLayer;
  private selectOutline!: LineLayer;
  private labels: Label[] = [];
  private provinceLabels: ProvinceLabel[] = [];
  private readonly provinceLabelLayer = new Container();

  /** Camera: pixels per map unit, and the screen position of map point (0, 0). */
  private scale = 1;
  private minScale = 1;
  private camX = 0;
  private camY = 0;
  private dirty = true;
  private anim: { from: [number, number, number]; to: [number, number, number]; t0: number; ms: number } | null = null;
  private hovered = -1;
  private selectedProvince = -1;
  private selectedCountry: string | null = null;
  private interactive = true;
  private rafId = 0;
  private provinceOwner: string[];
  private provinceController: string[];
  /** A map mode is showing (custom colours): ownership changes do not repaint the fill. */
  private customColours = false;
  private readonly unitLayer = new Container();
  private readonly pathLayer = new Graphics();
  private readonly boxLayer = new Graphics();
  private chips: UnitChip[] = [];
  private chipPool: { c: Container; bg: Graphics; txt: BitmapText; key: string }[] = [];
  private chipRects: { prov: number; x0: number; y0: number; x1: number; y1: number }[] = [];
  private battles: number[] = [];
  /** Rework 9: recent strikes and the chosen strike target. */
  private strikes: { prov: number; ours: boolean }[] = [];
  private strikeTarget = -1;
  private paths: number[][] = [];
  /** Rework 8: front line (two layers: dark edge + bright core) and attack arrows. */
  private frontEdge: LineLayer | null = null;
  private frontCore: LineLayer | null = null;
  private frontKey = '';
  private arrows: AttackArrowView[] = [];
  private arrowText: BitmapText[] = [];
  private readonly arrowLayer = new Container();
  private readonly navalLayer = new Container();
  private readonly zoneLayer = new Graphics();
  /** Rework 7a/7b: real sea areas, filled in map units under the land: one shape per area, built once, tinted by status. */
  private readonly seaFill = new Container();
  private seaShapes: Graphics[] = [];
  /** Rework 7c: air regions (Sea & air mode). */
  private air: AirRegionView | null = null;
  private airBorders: LineLayer | null = null;
  private airSelect: LineLayer | null = null;
  private airSelected = -1;
  private seaPolys: unknown = null;
  private straitHits: { i: number; x: number; y: number }[] = [];
  private seaMode = false;
  private readonly zoneLabelLayer = new Container();
  private naval: NavalMarker[] = [];
  private zones: ZoneMarker[] = [];
  private navLines: FleetLine[] = [];
  private etaLabels: BitmapText[] = [];
  private tradeLines: TradeLine[] = [];
  private navPool: { c: Container; bg: Graphics; txt: BitmapText; key: string }[] = [];
  private zoneLabels: BitmapText[] = [];
  private navRects: { key: string; x0: number; y0: number; x1: number; y1: number }[] = [];
  private readonly siteLayer = new Container();
  private sites: SiteMarker[] = [];
  private sitePool: Sprite[] = [];
  private siteTex = new Map<string, Texture>();
  private siteRing: Sprite | null = null;
  private siteHits: { i: number; x: number; y: number; r: number }[] = [];
  private selectedSite = -1;
  private hoverSite = -1;

  private constructor(app: Application, data: WorldData, shapes: ProvinceShape[]) {
    this.app = app;
    this.data = data;
    this.shapes = shapes;
    this.picker = new ProvincePicker(shapes);
    this.provinceOwner = data.provinces.map((p) => p.owner);
    this.provinceController = data.provinces.map((p) => p.controller ?? p.owner);
  }

  static async create(parent: HTMLElement, data: WorldData, shapes: ProvinceShape[]): Promise<MapView> {
    const app = new Application();
    await app.init({
      resizeTo: parent,
      antialias: true,
      background: OCEAN,
      preference: 'webgl',
      autoStart: false,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    parent.appendChild(app.canvas);
    app.canvas.classList.add('map-canvas');
    const view = new MapView(app, data, shapes);
    view.build();
    view.attachInput();
    view.fitWorld();
    view.loop();
    return view;
  }

  setCallbacks(cb: MapCallbacks) {
    this.callbacks = cb;
  }

  /** Turns pointer input on/off (e.g. off behind the main menu). */
  setInteractive(on: boolean) {
    this.interactive = on;
    if (!on) this.setHover(-1);
  }

  // ------------------------------------------------------------------ building

  private build() {
    const n = this.shapes.length;
    const texH = Math.ceil(n / TEX_WIDTH);
    const mk = () =>
      new BufferImageSource({
        resource: new Uint8Array(TEX_WIDTH * texH * 4),
        width: TEX_WIDTH,
        height: texH,
        format: 'rgba8unorm',
        scaleMode: 'nearest',
        autoGenerateMipmaps: false,
      });
    this.ownerTex = mk();
    this.ctrlTex = mk();
    this.stateTex = mk();
    this.writeOwnerColours();

    const fill = buildFillBuffers(this.shapes);
    const fillGeometry = new Geometry({
      attributes: {
        aPosition: { buffer: fill.positions, format: 'float32x2' },
        aProvince: { buffer: fill.provinceIds, format: 'float32' },
      },
      indexBuffer: fill.indices,
    });
    const fillShader = new Shader({
      glProgram: GlProgram.from({ vertex: FILL_VERTEX, fragment: FILL_FRAGMENT, name: 'map-fill' }),
      resources: {
        uOwnerTex: this.ownerTex,
        uCtrlTex: this.ctrlTex,
        uStateTex: this.stateTex,
        fillUniforms: {
          uTexWidth: { value: TEX_WIDTH, type: 'f32' },
          uDimOthers: { value: 0, type: 'f32' },
          uPixelRatio: { value: this.app.renderer.resolution, type: 'f32' },
        },
      },
    });
    this.fillUniforms = (fillShader.resources.fillUniforms as any).uniforms;
    const fillMesh = new Mesh({ geometry: fillGeometry, shader: fillShader });

    const borders = buildBorderLines(this.data.topology, (id) => this.provinceOwner[id]);
    this.graticule = new LineLayer(buildGraticule(), 1, 0x2a4256, 0.55);
    this.coastLines = new LineLayer(borders.coast, 1.3, 0x06101a, 0.9);
    this.provinceBorders = new LineLayer(borders.province, 0.8, 0x0a121a, 0.32);
    this.countryBorders = new LineLayer(borders.country, 2.2, 0x0a1118, 0.92);
    this.hoverOutline = new LineLayer([], 1.6, 0xffffff, 0.75);
    this.selectOutline = new LineLayer([], 2.6, 0xffe08a, 1);

    this.world.addChild(
      this.graticule.mesh,
      this.seaFill,
      fillMesh,
      this.provinceBorders.mesh,
      this.coastLines.mesh,
      this.countryBorders.mesh,
      this.hoverOutline.mesh,
      this.selectOutline.mesh,
    );
    this.overlay.addChild(this.provinceLabelLayer, this.capitalLayer, this.labelLayer, this.zoneLayer, this.zoneLabelLayer, this.pathLayer, this.arrowLayer, this.siteLayer, this.unitLayer, this.navalLayer, this.boxLayer);
    BitmapFont.install({
      name: CHIP_FONT,
      style: { fontFamily: 'Segoe UI, Helvetica Neue, Arial, sans-serif', fontSize: 24, fontWeight: '700', fill: 0xffffff, stroke: { color: 0x0b1622, width: 4, join: 'round' } },
      chars: ['0123456789+%'],
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    });
    this.app.stage.addChild(this.world, this.overlay);

    // One shared bitmap font for all map labels (fast to scale, no per-label textures).
    const allText = this.data.countries
      .flatMap((c) => [c.shortName, ...c.extraLabels.map((e) => e.text)])
      .join('')
      .toUpperCase();
    BitmapFont.install({
      name: LABEL_FONT,
      style: {
        fontFamily: 'Segoe UI, Helvetica Neue, Arial, sans-serif',
        fontSize: LABEL_FONT_SIZE,
        fontWeight: '700',
        fill: 0xf4f1e8,
        stroke: { color: 0x0b1622, width: 5, join: 'round' },
      },
      chars: [[...new Set(allText + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ .-\'')].join('')],
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    });
    const addLabel = (country: string, text: string, x: number, y: number, size: number, minor: boolean) => {
      const t = new BitmapText({
        text: text.toUpperCase(),
        style: { fontFamily: LABEL_FONT, fontSize: LABEL_FONT_SIZE, letterSpacing: 3 },
      });
      t.anchor.set(0.5);
      this.labels.push({ country, text: t, x, y, size, minor });
      this.labelLayer.addChild(t);
    };
    for (const c of this.data.countries) {
      addLabel(c.id, c.shortName, c.label.x, c.label.y, c.label.size, false);
      for (const e of c.extraLabels ?? []) addLabel(c.id, e.text, e.x, e.y, e.size, true);
    }

    // Province names (shown when zoomed in). Text objects are created lazily.
    BitmapFont.install({
      name: PROVINCE_FONT,
      style: {
        fontFamily: 'Segoe UI, Helvetica Neue, Arial, sans-serif',
        fontSize: PROVINCE_FONT_SIZE,
        fontWeight: '600',
        fill: 0xf2eee4,
        stroke: { color: 0x0b1622, width: 4, join: 'round' },
      },
      chars: [[...new Set(this.data.provinces.map((p) => p.name).join('') + 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz ()-.')].join('')],
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    });
    this.provinceLabels = this.data.provinces.map((p) => {
      const [, lat] = unproject(p.lx, p.ly);
      // Rough width of the province in map units (degrees of longitude), then fit the name in it.
      const width = Math.sqrt(p.area) / (111 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
      const size = (width * 0.8) / Math.max(4, p.name.length * 0.56);
      return { id: p.id, x: p.lx, y: p.ly, size, text: null };
    });
    this.provinceLabels.sort((a, b) => b.size - a.size);

    // Capital city markers: one small texture shared by all sprites.
    const dot = new Graphics().circle(5, 5, 4.2).fill({ color: 0x0b1622, alpha: 0.9 }).circle(5, 5, 2.4).fill({ color: 0xffe9b0 });
    const dotTex: Texture = this.app.renderer.generateTexture({ target: dot, resolution: 2 });
    for (const c of this.data.countries) {
      if (!c.capital) continue;
      const sprite = new Sprite(dotTex);
      sprite.anchor.set(0.5);
      const [x, y] = project(c.capital.lon, c.capital.lat);
      this.capitals.push({ sprite, x, y });
      this.capitalLayer.addChild(sprite);
    }
    // Biggest labels first, so they win when labels overlap.
    this.labels.sort((a, b) => b.size - a.size);
  }

  private writeOwnerColours() {
    const owner = this.ownerTex.resource as Uint8Array;
    const ctrl = this.ctrlTex.resource as Uint8Array;
    const state = this.stateTex.resource as Uint8Array;
    for (let i = 0; i < this.shapes.length; i++) {
      const o = this.data.countryById.get(this.provinceOwner[i]);
      const c = this.data.countryById.get(this.provinceController[i]);
      const [r, g, b] = hexToRgb(o?.colour ?? '#777777');
      owner.set([r, g, b, 255], i * 4);
      const [r2, g2, b2] = hexToRgb(c?.colour ?? '#777777');
      ctrl.set([r2, g2, b2, 255], i * 4);
      state[i * 4 + 2] = this.provinceOwner[i] !== this.provinceController[i] ? 255 : 0;
      state[i * 4 + 3] = 255;
    }
    this.ownerTex.update();
    this.ctrlTex.update();
    this.stateTex.update();
    this.dirty = true;
  }

  /**
   * Map modes: paints every province with its own colour (0xRRGGBB, null = neutral grey) instead of
   * the owner's colour, and hides the occupation stripes. Pass null to go back to the political map.
   */
  setProvinceColours(colours: (number | null)[] | null, stripes?: (number | null)[]) {
    this.customColours = !!colours;
    if (!colours) {
      this.writeOwnerColours();
      return;
    }
    const owner = this.ownerTex.resource as Uint8Array;
    const ctrl = this.ctrlTex.resource as Uint8Array;
    const state = this.stateTex.resource as Uint8Array;
    for (let i = 0; i < this.shapes.length; i++) {
      const c = colours[i] ?? 0x39424d;
      const rgb = [(c >> 16) & 255, (c >> 8) & 255, c & 255, 255];
      owner.set(rgb, i * 4);
      const st = stripes?.[i];
      if (st !== undefined && st !== null) {
        ctrl.set([(st >> 16) & 255, (st >> 8) & 255, st & 255, 255], i * 4);
        state[i * 4 + 2] = 255;
      } else {
        ctrl.set(rgb, i * 4);
        state[i * 4 + 2] = 0;
      }
    }
    this.ownerTex.update();
    this.ctrlTex.update();
    this.stateTex.update();
    this.dirty = true;
  }

  /** Live owners and controllers from the game (occupation stripes on the political map). */
  setOwnership(owner: string[], controller: string[]) {
    let changed = false;
    for (let i = 0; i < this.provinceOwner.length; i++) {
      if (owner[i] !== undefined && owner[i] !== this.provinceOwner[i]) ((this.provinceOwner[i] = owner[i]), (changed = true));
      if (controller[i] !== undefined && controller[i] !== this.provinceController[i]) ((this.provinceController[i] = controller[i]), (changed = true));
    }
    if (changed && !this.customColours) this.writeOwnerColours();
    return changed;
  }

  // ------------------------------------------------------------------ units

  /** Unit counters, battle markers (provinces) and planned paths (lists of provinces). */
  setUnits(chips: UnitChip[], battles: number[], paths: number[][]) {
    this.chips = chips;
    this.battles = battles;
    this.paths = paths;
    this.updateUnits();
    this.dirty = true;
  }

  /** Rework 9: strike markers (bursts: gold = yours, red = against your side) and the chosen target (ring). */
  setStrikes(marks: { prov: number; ours: boolean }[], target: number) {
    const same = target === this.strikeTarget && marks.length === this.strikes.length && marks.every((m, i) => m.prov === this.strikes[i].prov && m.ours === this.strikes[i].ours);
    if (same) return;
    this.strikes = marks;
    this.strikeTarget = target;
    this.updateUnits();
    this.dirty = true;
  }

  /** Rework 8: the front line (pairs of land neighbours held by enemies). Rebuilt only when the pairs change. */
  setFront(pairs: [number, number][]) {
    const keys = pairs.map(([a, b]) => `${a}|${b}`);
    const key = keys.join(',');
    if (key === this.frontKey) return;
    this.frontKey = key;
    const lines = pairs.length ? frontLineLines(this.data.topology, new Set(keys)) : [];
    if (!this.frontEdge) {
      this.frontEdge = new LineLayer(lines, 6, 0x1a0b08, 0.85);
      this.frontCore = new LineLayer(lines, 2.6, 0xff5a3c, 1);
      this.world.addChild(this.frontEdge.mesh, this.frontCore!.mesh);
      this.applyCamera();
    } else {
      this.frontEdge.setLines(lines);
      this.frontCore!.setLines(lines);
    }
    this.dirty = true;
  }

  /** Rework 8: attack arrows with progress. */
  setArrows(arrows: AttackArrowView[]) {
    this.arrows = arrows;
    this.updateUnits();
    this.dirty = true;
  }

  /** Stage 6: fleet and air wing markers, sea zone discs and fleet routes (map units). */
  setNaval(markers: NavalMarker[], zones: ZoneMarker[], lines: FleetLine[]) {
    this.naval = markers;
    this.zones = zones;
    this.navLines = lines;
    this.seaMode = zones.some((z) => z.poly);
    this.drawSeaFill();
    this.updateUnits();
    this.dirty = true;
  }

  /** Rework 7c: air regions drawn as outlined groups (borders built once), labels at closer zoom, the open region outlined. */
  setAirRegions(view: AirRegionView | null) {
    this.air = view;
    if (view && !this.airBorders) {
      const pr = view.provRegion;
      this.airBorders = new LineLayer(buildRegionLines(this.data.topology, (id) => pr[id] ?? -1, (id) => this.provinceOwner[id]), 1.3, 0xdfe8f0, 0.55);
      this.airSelect = new LineLayer([], 2.6, 0xffe08a, 1);
      const at = this.world.getChildIndex(this.countryBorders.mesh);
      this.world.addChildAt(this.airBorders.mesh, at);
      this.world.addChild(this.airSelect.mesh);
      this.applyCamera();
    }
    if (this.airBorders) this.airBorders.mesh.visible = !!view;
    const sel = view ? view.selected : -1;
    if (this.airSelect && sel !== this.airSelected) {
      this.airSelected = sel;
      const pr = view?.provRegion;
      this.airSelect.setLines(sel >= 0 && pr ? regionOutlineLines(this.data.topology, (id) => pr[id] === sel) : []);
    }
    if (this.airSelect) this.airSelect.mesh.visible = !!view && sel >= 0;
    this.dirty = true;
  }

  /**
   * Rework 7a/7b: fills the real sea areas. The shapes are built once (one Graphics per area, white) and only
   * their tint changes with the naval situation, so a new day costs nothing on the map (7a rebuilt every polygon).
   */
  private drawSeaFill() {
    const polys = this.zones.filter((z) => z.poly);
    if (!polys.length) {
      this.seaFill.visible = false;
      return;
    }
    const first = polys[0].poly;
    if (this.seaPolys !== first || this.seaShapes.length !== polys.length) {
      this.seaPolys = first;
      for (const g of this.seaShapes) g.destroy();
      this.seaFill.removeChildren();
      this.seaShapes = [];
      const border = new Graphics();
      // Big areas first, straits last (on top).
      const order = polys.map((z, k) => ({ z, k })).sort((a, b) => Number(!!a.z.strait) - Number(!!b.z.strait) || (b.z.km2 ?? 0) - (a.z.km2 ?? 0) || a.k - b.k);
      const shapes: Graphics[] = new Array(polys.length);
      for (const { z, k } of order) {
        const g = new Graphics();
        for (const ring of z.poly!) if (ring.length >= 3) g.poly(ring.flat()).fill({ color: 0xffffff });
        shapes[k] = g;
        this.seaFill.addChild(g);
        if (!z.strait) for (const ring of z.poly!) if (ring.length >= 3) border.poly(ring.flat()).stroke({ width: 0.06, color: 0xa9cde4, alpha: 0.3 });
      }
      this.seaShapes = shapes;
      this.seaFill.addChild(border);
    }
    polys.forEach((z, k) => {
      const g = this.seaShapes[k];
      const none = z.colour === 0x6b7886;
      // Plain areas get slightly different shades so their real shapes show; straits are bright, closed ones red.
      const shade = [0x1d3a52, 0x23445e, 0x1a3349, 0x274a63][(z.i ?? k) % 4];
      g.tint = z.shut ? 0xff5a4a : z.strait ? 0x9fe0f2 : none ? shade : z.colour;
      g.alpha = z.shut ? 0.8 : z.strait ? 0.75 : none ? 1 : 0.4;
    });
    this.seaFill.visible = true;
  }

  /** Stage 6 step 3: trade routes (Resources map mode). */
  setTradeLines(lines: TradeLine[]) {
    this.tradeLines = lines;
    this.updateUnits();
    this.dirty = true;
  }

  // ------------------------------------------------------------------ resource sites (rework 5c)

  /** Resource site icons (Resources map mode); an empty list hides them. Sorted by priority (first wins a spot). */
  setSites(markers: SiteMarker[], selected = this.selectedSite) {
    this.sites = markers;
    this.selectedSite = selected;
    this.updateSites();
    this.dirty = true;
  }

  setSelectedSite(i: number) {
    this.selectedSite = i;
    this.updateSites();
    this.dirty = true;
  }

  private siteTexture(res: string, colour: number, own: boolean): Texture {
    const key = `${res}|${colour}|${own}`;
    let t = this.siteTex.get(key);
    if (!t) {
      t = this.app.renderer.generateTexture({ target: siteIconGraphics(res, colour, own, SITE_TEX), resolution: 2 });
      this.siteTex.set(key, t);
    }
    return t;
  }

  /**
   * Places the icons: bigger output first, the player's own sites before others; an icon that would overlap
   * one already placed is left out (it shows when you zoom in). Small sites wait for a closer zoom.
   */
  private updateSites() {
    const [w, h] = this.viewSize();
    const zoom = this.scale / this.minScale;
    const grow = Math.min(2.1, 0.85 + 0.17 * zoom);
    const minR = zoom < 1.6 ? 5.6 : zoom < 2.6 ? 4.4 : zoom < 4 ? 3.5 : 0;
    // Extra room between icons on the wide views, so the world map stays calm.
    const gap = zoom < 1.6 ? 1.15 : zoom < 3 ? 0.95 : 0.82;
    const cell = 24;
    const grid = new Map<number, { x: number; y: number; r: number }[]>();
    const hits: typeof this.siteHits = [];
    let used = 0;
    for (const m of this.sites) {
      if (m.r < minR && !m.own && m.i !== this.selectedSite) continue;
      const r = m.r * grow;
      const [sx, sy] = this.toScreen(m.x, m.y);
      if (sx < -r || sy < -r || sx > w + r || sy > h + r) continue;
      const gx = Math.floor(sx / cell);
      const gy = Math.floor(sy / cell);
      let clash = false;
      for (let dx = -1; dx <= 1 && !clash; dx++)
        for (let dy = -1; dy <= 1 && !clash; dy++)
          for (const o of grid.get((gx + dx) * 4096 + gy + dy) ?? [])
            if (Math.hypot(o.x - sx, o.y - sy) < (o.r + r) * gap) {
              clash = true;
              break;
            }
      if (clash && m.i !== this.selectedSite) continue;
      const k = gx * 4096 + gy;
      (grid.get(k) ?? grid.set(k, []).get(k)!).push({ x: sx, y: sy, r });
      let sp = this.sitePool[used];
      if (!sp) {
        sp = this.sitePool[used] = new Sprite();
        sp.anchor.set(0.5);
        this.siteLayer.sortableChildren = true;
        this.siteLayer.addChild(sp);
      }
      used++;
      sp.texture = this.siteTexture(m.res, m.colour, m.own);
      sp.scale.set((2 * r) / SITE_TEX);
      sp.position.set(sx, sy);
      sp.alpha = m.dim ? 0.45 : m.idle ? 0.6 : 1;
      sp.visible = true;
      // Placed first = most important: drawn on top.
      sp.zIndex = -used;
      hits.push({ i: m.i, x: sx, y: sy, r });
    }
    for (let k = used; k < this.sitePool.length; k++) this.sitePool[k].visible = false;
    const sel = hits.find((x) => x.i === this.selectedSite);
    if (sel) {
      if (!this.siteRing) {
        this.siteRing = new Sprite(this.app.renderer.generateTexture({ target: siteRingGraphics(SITE_TEX), resolution: 2 }));
        this.siteRing.anchor.set(0.5);
        this.siteRing.zIndex = 1;
        this.siteLayer.sortableChildren = true;
        this.siteLayer.addChild(this.siteRing);
      }
      this.siteRing.visible = true;
      this.siteRing.scale.set((2 * sel.r + 8) / SITE_TEX);
      this.siteRing.position.set(sel.x, sel.y);
    } else if (this.siteRing) this.siteRing.visible = false;
    this.siteHits = hits;
  }

  /** Site icon under a screen point (the smallest one on top wins), or −1. */
  private siteAt(sx: number, sy: number): number {
    let best = -1;
    let br = Infinity;
    for (const s of this.siteHits) {
      const d = Math.hypot(s.x - sx, s.y - sy);
      if (d <= Math.max(6, s.r + 1.5) && s.r < br) ((best = s.i), (br = s.r));
    }
    return best;
  }

  private drawNaval(w: number, h: number, zoom: number, g: Graphics) {
    // Trade routes: along their sea path (rework 7b) or gently curved lines; a dot at the buyer.
    for (const t of this.tradeLines) {
      if (t.pts && t.pts.length >= 2) {
        const sp = t.pts.map(([x, y]) => this.toScreen(x, y));
        this.smoothLine(g, sp, t.ghost ? 7 : 0);
        g.stroke({ width: t.ghost ? 2.2 : t.width, color: t.ghost ? 0xff6a5a : t.colour, alpha: t.ghost ? 0.9 : 0.85, cap: 'round', join: 'round' });
        if (!t.ghost) {
          const [bx, by] = sp[sp.length - 1];
          g.circle(bx, by, 2 + t.width * 0.6).fill({ color: t.colour }).stroke({ width: 1, color: 0x0b1622 });
        }
        continue;
      }
      const [ax, ay] = this.toScreen(t.x0, t.y0);
      const [bx, by] = this.toScreen(t.x1, t.y1);
      const mx = (ax + bx) / 2 - (by - ay) * 0.15;
      const my = (ay + by) / 2 + (bx - ax) * 0.15;
      g.moveTo(ax, ay).quadraticCurveTo(mx, my, bx, by).stroke({ width: t.width, color: t.colour, alpha: 0.8 });
      g.circle(bx, by, 2 + t.width * 0.6).fill({ color: t.colour }).stroke({ width: 1, color: 0x0b1622 });
    }
    // Sea areas: names placed big seas first, smaller ones as you zoom in, never on top of each other (rework 7b).
    const zg = this.zoneLayer.clear();
    let li = 0;
    const placed: [number, number, number, number][] = [];
    const free = (x0: number, y0: number, x1: number, y1: number) => !placed.some((r) => x0 < r[2] && x1 > r[0] && y0 < r[3] && y1 > r[1]);
    const minKm2 = zoom < 1.6 ? 1_000_000 : zoom < 2.5 ? 500_000 : zoom < 4 ? 200_000 : zoom < 7 ? 40_000 : 0;
    const label = (text: string, x: number, y: number, size: number, tint: number, alpha: number, force = false): boolean => {
      const wpx = text.length * size * 0.52;
      const x0 = x - wpx / 2 - 2;
      const x1 = x + wpx / 2 + 2;
      if (!force && !free(x0, y, x1, y + size + 2)) return false;
      placed.push([x0, y, x1, y + size + 2]);
      let t = this.zoneLabels[li];
      if (!t) {
        t = this.zoneLabels[li] = new BitmapText({ text: '', style: { fontFamily: PROVINCE_FONT, fontSize: PROVINCE_FONT_SIZE } });
        t.anchor.set(0.5, 0);
        this.zoneLabelLayer.addChild(t);
      }
      li++;
      if (t.text !== text) t.text = text;
      t.scale.set(size / PROVINCE_FONT_SIZE);
      t.tint = tint;
      t.alpha = alpha;
      t.position.set(x, y);
      t.visible = true;
      return true;
    };
    const hits: typeof this.straitHits = [];
    const vis = this.zones.filter((z) => {
      const [sx, sy] = this.toScreen(z.x, z.y);
      return sx > -80 && sy > -40 && sx < w + 80 && sy < h + 40;
    });
    // Straits first: their icon always, the name from zoom 2.2 (closed ones always, in red).
    for (const z of vis) {
      if (!z.poly || !z.strait) continue;
      const [sx, sy] = this.toScreen(z.x, z.y);
      const r = zoom < 2 ? 4 : 5.5;
      if (z.shut) {
        zg.circle(sx, sy, r + 1.5).fill({ color: 0xd2453a }).stroke({ width: 1.5, color: 0xffffff });
        zg.moveTo(sx - r * 0.55, sy - r * 0.55).lineTo(sx + r * 0.55, sy + r * 0.55).moveTo(sx + r * 0.55, sy - r * 0.55).lineTo(sx - r * 0.55, sy + r * 0.55).stroke({ width: 1.8, color: 0xffffff });
      } else {
        zg.poly([sx, sy - r - 1, sx + r + 1, sy, sx, sy + r + 1, sx - r - 1, sy]).fill({ color: 0x9fe0f2 }).stroke({ width: 1.5, color: 0x0b1622 });
        zg.rect(sx - 0.9, sy - r * 0.55, 1.8, r * 1.1).fill({ color: 0x0b1622 });
      }
      if (z.selected) zg.circle(sx, sy, r + 5).stroke({ width: 2, color: 0xffe08a });
      hits.push({ i: z.i ?? -1, x: sx, y: sy });
      placed.push([sx - r - 2, sy - r - 2, sx + r + 2, sy + r + 2]);
    }
    for (const z of vis) {
      if (!z.poly || !z.strait) continue;
      if (!z.shut && zoom < 2.2 && !z.selected) continue;
      const [sx, sy] = this.toScreen(z.x, z.y);
      const ok = label(z.name, sx, sy + 8, 11, z.shut ? 0xff8a7a : 0xcdeefa, 0.95, z.shut || z.selected);
      if (ok && z.sub && (zoom >= 3 || z.shut || z.selected)) label(z.sub, sx, sy + 21, 9.5, z.shut ? 0xff8a7a : 0x9fb6c8, 0.9, z.shut || z.selected);
    }
    // Then seas by size.
    const seas = vis.filter((z) => !z.strait).sort((a, b) => Number(!!a.ocean) - Number(!!b.ocean) || (b.km2 ?? 0) - (a.km2 ?? 0));
    const oceanDone = new Set<string>();
    for (const z of seas) {
      const [sx, sy] = this.toScreen(z.x, z.y);
      if (!z.poly) {
        const r = Math.max(10, Math.min(26, 7 * Math.sqrt(zoom)));
        zg.circle(sx, sy, r).fill({ color: z.colour, alpha: 0.28 }).stroke({ width: 1.5, color: z.colour, alpha: 0.9 });
        if (zoom >= 1.6) label(z.name, sx, sy + r + 2, 11, 0xffffff, 0.9);
        continue;
      }
      // Ocean parts: one plain label per ocean on the wide views ("Indian"), their own names from zoom 4.
      if (z.ocean && !z.selected) {
        if (zoom < 4) {
          const base = z.name.replace(/\s*\(.*$/, '');
          if (oceanDone.has(base)) continue;
          if (label(base, sx, sy - 7, 13, 0x8fb0c8, 0.7)) oceanDone.add(base);
          continue;
        }
        if ((z.km2 ?? 0) < minKm2) continue;
        label(z.name, sx, sy - 6, 10.5, 0x8fb0c8, 0.6);
        continue;
      }
      if ((z.km2 ?? 0) < minKm2 && !z.selected) continue;
      // Above the centre, where fleet markers sit.
      const size = (z.km2 ?? 0) >= 1_500_000 ? 12 : 11;
      label(z.name, sx, sy - size - 12, size, 0xd8ecf8, 0.85, z.selected);
    }
    // Rework 7c: air region names at closer zoom (bigger regions first; the open one always), with the share below.
    if (this.air) {
      const minAir = zoom < 2.5 ? Infinity : zoom < 4 ? 400_000 : zoom < 6 ? 120_000 : 0;
      const ls = this.air.labels
        .filter((l) => l.i === this.air!.selected || l.km2 >= minAir)
        .sort((a, b) => Number(b.i === this.air!.selected) - Number(a.i === this.air!.selected) || b.km2 - a.km2);
      for (const l of ls) {
        const [sx, sy] = this.toScreen(l.x, l.y);
        if (sx < -60 || sy < -30 || sx > w + 60 || sy > h + 30) continue;
        const force = l.i === this.air.selected;
        if (label(l.name, sx, sy - 7, 11, force ? 0xffe08a : 0xf2f6fa, 0.95, force) && l.sub) label(l.sub, sx, sy + 6, 9.5, l.colour, 1, force);
      }
    }
    // The area open in the sea panel: outlined.
    const sel = this.zones.find((z) => z.selected && z.poly && !z.strait);
    if (sel) {
      for (const ring of sel.poly!) {
        if (ring.length < 3) continue;
        const pts: number[] = [];
        for (const [x, y] of ring) {
          const [sx, sy] = this.toScreen(x, y);
          pts.push(sx, sy);
        }
        zg.poly(pts).stroke({ width: 2, color: 0xffe08a, alpha: 0.9 });
      }
    }
    for (let k = li; k < this.zoneLabels.length; k++) this.zoneLabels[k].visible = false;
    this.straitHits = hits;
    // Fleet routes: dashed lines along the sea areas, with the arrival time at the end (rework 7b).
    let ei = 0;
    for (const line of this.navLines) {
      const sp = line.pts.map(([x, y]) => this.toScreen(x, y));
      if (sp.length < 2) continue;
      this.smoothLine(g, sp, 8);
      g.stroke({ width: 2.2, color: line.pending ? 0xffe08a : 0x7fd3e8, alpha: 0.95 });
      const [bx, by] = sp[sp.length - 1];
      g.circle(bx, by, 4.5).fill({ color: line.pending ? 0xffe08a : 0x7fd3e8 }).stroke({ width: 1.5, color: 0x0b1622 });
      let t = this.etaLabels[ei];
      if (!t) {
        t = this.etaLabels[ei] = new BitmapText({ text: '', style: { fontFamily: PROVINCE_FONT, fontSize: PROVINCE_FONT_SIZE } });
        t.anchor.set(0, 0.5);
        this.zoneLabelLayer.addChild(t);
      }
      ei++;
      if (t.text !== line.label) t.text = line.label;
      t.scale.set(11.5 / PROVINCE_FONT_SIZE);
      t.tint = line.pending ? 0xffe08a : 0xbdeefa;
      t.position.set(bx + 8, by);
      t.visible = true;
    }
    for (let k = ei; k < this.etaLabels.length; k++) this.etaLabels[k].visible = false;
    // Markers: several countries in one place sit side by side.
    const small = zoom < 2;
    const cw = small ? 30 : 36;
    const ch = small ? 14 : 17;
    // Other countries' fleets and wings from a closer zoom than land units (many small navies).
    // Stage 6 step 6 (B7): one zoom step later than before, so country-level views are not cluttered.
    // Rework 5c: while resource sites show, other countries' fleets and wings stay hidden (they cover the icons).
    const showAll = zoom >= CHIP_ZOOM + 2 && !this.sites.length;
    const nAt = new Map<string, number>();
    const at = (m: NavalMarker) => `${m.kind}|${Math.round(m.x * 100)}|${Math.round(m.y * 100)}`;
    for (const m of this.naval) if (m.always || showAll) nAt.set(at(m), (nAt.get(at(m)) ?? 0) + 1);
    const kAt = new Map<string, number>();
    const rects: typeof this.navRects = [];
    let used = 0;
    for (const m of this.naval) {
      if (!m.always && !showAll) continue;
      const pos = at(m);
      const k = kAt.get(pos) ?? 0;
      kAt.set(pos, k + 1);
      const [px, py] = this.toScreen(m.x, m.y);
      const sx = px + (k - ((nAt.get(pos) ?? 1) - 1) / 2) * (cw + 2);
      // Air wings sit above the province name; fleets on the zone centre.
      const sy = m.kind === 'air' ? py - ch - (zoom >= 3 ? 6 : 2) : py;
      if (sx < -40 || sy < -20 || sx > w + 40 || sy > h + 20) continue;
      let o = this.navPool[used];
      if (!o) {
        const c = new Container();
        const bg = new Graphics();
        const txt = new BitmapText({ text: '', style: { fontFamily: CHIP_FONT, fontSize: 24 } });
        txt.anchor.set(0.5);
        c.addChild(bg, txt);
        this.navalLayer.addChild(c);
        o = this.navPool[used] = { c, bg, txt, key: '' };
      }
      used++;
      const key = `${m.kind}|${m.colour}|${m.own}|${m.selected}|${m.active}|${cw}`;
      if (o.key !== key) {
        o.key = key;
        const bg = o.bg.clear();
        if (m.kind === 'fleet') bg.roundRect(-cw / 2, -ch / 2, cw, ch, ch / 2);
        else bg.roundRect(-cw / 2, -ch / 2, cw, ch, 3);
        bg.fill({ color: m.colour }).stroke({ width: m.selected ? 2.5 : 1.5, color: m.selected ? 0xffffff : m.own ? 0xffe08a : 0x0b1622 });
        // Glyph on the left: a ship hull with a mast, or a plane (swept wings).
        const gx = -cw / 2 + 9;
        const s = ch / 16;
        if (m.kind === 'fleet') {
          bg.poly([gx - 6 * s, -0.5 * s, gx + 6 * s, -0.5 * s, gx + 4 * s, 4 * s, gx - 4 * s, 4 * s]).fill({ color: 0xffffff });
          bg.rect(gx - 0.8 * s, -5.5 * s, 1.6 * s, 5 * s).fill({ color: 0xffffff });
          bg.poly([gx + 0.8 * s, -5.5 * s, gx + 4 * s, -2 * s, gx + 0.8 * s, -2 * s]).fill({ color: 0xffffff });
        } else {
          bg.poly([gx, -6 * s, gx + 1.4 * s, -1 * s, gx + 6 * s, 2 * s, gx + 1.4 * s, 1.5 * s, gx + 1 * s, 5 * s, gx + 2.6 * s, 6 * s, gx - 2.6 * s, 6 * s, gx - 1 * s, 5 * s, gx - 1.4 * s, 1.5 * s, gx - 6 * s, 2 * s, gx - 1.4 * s, -1 * s]).fill({
            color: 0xffffff,
          });
        }
        if (m.active) bg.rect(-cw / 2 + 2, ch / 2 - 3, cw - 4, 1.5).fill({ color: 0x7fd3e8 });
      }
      const t = String(m.count);
      if (o.txt.text !== t) o.txt.text = t;
      o.txt.scale.set((ch - 2) / 24);
      o.txt.position.set(6, 0);
      o.c.position.set(sx, sy);
      o.c.visible = true;
      rects.push({ key: m.key, x0: sx - cw / 2, y0: sy - ch / 2, x1: sx + cw / 2, y1: sy + ch / 2 });
    }
    for (let k = used; k < this.navPool.length; k++) this.navPool[k].c.visible = false;
    this.navRects = rects;
  }

  /**
   * Rework 7b: a line through screen points, rounded at the corners (quadratic curves through the midpoints);
   * dash > 0 draws it dashed. Legs that jump across the date line are skipped.
   */
  private smoothLine(g: Graphics, sp: [number, number][], dash: number) {
    const [w] = this.viewSize();
    const segs: [number, number][][] = [[sp[0]]];
    for (let k = 1; k < sp.length; k++) {
      if (Math.abs(sp[k][0] - sp[k - 1][0]) > w * 0.6 && Math.abs(sp[k][0] - sp[k - 1][0]) > 400) segs.push([sp[k]]);
      else segs[segs.length - 1].push(sp[k]);
    }
    for (const pts of segs) {
      if (pts.length < 2) continue;
      // Sample the rounded path into short pieces (for dashes and simple strokes alike).
      const out: [number, number][] = [pts[0]];
      for (let k = 1; k < pts.length; k++) {
        const [px, py] = pts[k - 1];
        const [cx, cy] = pts[k];
        const end: [number, number] = k === pts.length - 1 ? [cx, cy] : [(cx + pts[k + 1][0]) / 2, (cy + pts[k + 1][1]) / 2];
        const start: [number, number] = k === 1 ? [px, py] : [(px + cx) / 2, (py + cy) / 2];
        const n = Math.max(2, Math.min(24, Math.ceil(Math.hypot(end[0] - start[0], end[1] - start[1]) / 8)));
        for (let j = 1; j <= n; j++) {
          const t = j / n;
          const a = (1 - t) * (1 - t);
          const b = 2 * (1 - t) * t;
          const c = t * t;
          out.push([a * start[0] + b * cx + c * end[0], a * start[1] + b * cy + c * end[1]]);
        }
      }
      if (dash <= 0) {
        g.moveTo(out[0][0], out[0][1]);
        for (let k = 1; k < out.length; k++) g.lineTo(out[k][0], out[k][1]);
        continue;
      }
      let acc = 0;
      let on = true;
      g.moveTo(out[0][0], out[0][1]);
      for (let k = 1; k < out.length; k++) {
        const [x0, y0] = out[k - 1];
        const [x1, y1] = out[k];
        let d = Math.hypot(x1 - x0, y1 - y0);
        let sx = x0;
        let sy = y0;
        while (d > 0) {
          const step = Math.min(d, dash - acc);
          const f = step / Math.hypot(x1 - x0, y1 - y0 || 1e-9);
          const nx = sx + (x1 - x0) * f;
          const ny = sy + (y1 - y0) * f;
          if (on) g.lineTo(nx, ny);
          else g.moveTo(nx, ny);
          sx = nx;
          sy = ny;
          d -= step;
          acc += step;
          if (acc >= dash - 1e-6) ((acc = 0), (on = !on));
        }
      }
    }
  }

  /** Rework 7b: strait icon under a screen point, or −1. */
  private straitAt(sx: number, sy: number, within = 11): number {
    let best = -1;
    let bd = within;
    for (const s of this.straitHits) {
      const d = Math.hypot(s.x - sx, s.y - sy);
      if (d < bd) ((bd = d), (best = s.i));
    }
    return best;
  }

  private navalAt(sx: number, sy: number): string | null {
    for (let k = this.navRects.length - 1; k >= 0; k--) {
      const r = this.navRects[k];
      if (sx >= r.x0 && sx <= r.x1 && sy >= r.y0 && sy <= r.y1) return r.key;
    }
    return null;
  }

  private provPoint(p: number): [number, number] {
    const d = this.data.provinces[p];
    return this.toScreen(d.lx, d.ly);
  }

  private updateUnits() {
    const [w, h] = this.viewSize();
    const zoom = this.scale / this.minScale;
    // B7: other countries' land units from one zoom step closer; rework 5c: hidden while resource sites show.
    // Rework 7b: in the Sea & air mode other countries' land units stay hidden too (they cover the straits).
    const showAll = zoom >= CHIP_ZOOM + 1 && !this.sites.length && !this.seaMode;
    // Paths.
    const g = this.pathLayer.clear();
    for (const path of this.paths) {
      if (path.length < 2) continue;
      const pts = path.map((p) => this.provPoint(p));
      g.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]);
      g.stroke({ width: 4, color: 0x0b1622, alpha: 0.7 });
      g.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]);
      g.stroke({ width: 2, color: 0xffe08a, alpha: 0.95 });
      const [ex, ey] = pts[pts.length - 1];
      g.circle(ex, ey, 4.5).fill({ color: 0xffe08a }).stroke({ width: 1.5, color: 0x0b1622 });
    }
    this.drawArrows(g, w, h, zoom);
    // Chips: several countries in one province sit side by side.
    const perProv = new Map<number, number>();
    const rects: typeof this.chipRects = [];
    let used = 0;
    const small = zoom < 2;
    const cw = small ? 22 : 28;
    const ch = small ? 13 : 16;
    const nPer = new Map<number, number>();
    for (const chip of this.chips) if (chip.always || showAll) nPer.set(chip.prov, (nPer.get(chip.prov) ?? 0) + 1);
    // Province names (from zoom 3) sit on the label point: chips go just below them, centred.
    const dy = zoom >= 3 ? ch / 2 + 9 : 0;
    for (const chip of this.chips) {
      if (!chip.always && !showAll) continue;
      const k = perProv.get(chip.prov) ?? 0;
      perProv.set(chip.prov, k + 1);
      const [px, py] = this.provPoint(chip.prov);
      const sx = px + (k - ((nPer.get(chip.prov) ?? 1) - 1) / 2) * (cw + 2);
      const sy = py + dy;
      if (sx < -30 || sy < -20 || sx > w + 30 || sy > h + 20) continue;
      let o = this.chipPool[used];
      if (!o) {
        const c = new Container();
        const bg = new Graphics();
        const txt = new BitmapText({ text: '', style: { fontFamily: CHIP_FONT, fontSize: 24 } });
        txt.anchor.set(0.5);
        c.addChild(bg, txt);
        this.unitLayer.addChild(c);
        o = this.chipPool[used] = { c, bg, txt, key: '' };
      }
      used++;
      const key = `${chip.colour}|${chip.own}|${chip.selected}|${cw}`;
      if (o.key !== key) {
        o.key = key;
        o.bg
          .clear()
          .roundRect(-cw / 2, -ch / 2, cw, ch, 4)
          .fill({ color: chip.colour })
          .stroke({ width: chip.selected ? 2.5 : 1.5, color: chip.selected ? 0xffffff : chip.own ? 0xffe08a : 0x0b1622 });
        o.bg.rect(-cw / 2 + 3, -ch / 2 + 3, 3, ch - 6).fill({ color: 0x0b1622, alpha: 0.55 });
      }
      const t = String(chip.count);
      if (o.txt.text !== t) o.txt.text = t;
      o.txt.scale.set((ch - 2) / 24);
      o.txt.position.set(2, 0);
      o.c.position.set(sx, sy);
      o.c.visible = true;
      rects.push({ prov: chip.prov, x0: sx - cw / 2, y0: sy - ch / 2, x1: sx + cw / 2, y1: sy + ch / 2 });
    }
    for (let k = used; k < this.chipPool.length; k++) this.chipPool[k].c.visible = false;
    this.chipRects = rects;
    this.drawNaval(w, h, zoom, g);
    // Rework 9: strike bursts (8-point star) right of the province point; the chosen target gets a gold ring.
    for (const m of this.strikes) {
      const [px, py] = this.provPoint(m.prov);
      if (px < -20 || py < -20 || px > w + 20 || py > h + 20) continue;
      const bx = px + (small ? 12 : 16);
      const by = py - (small ? 8 : 10);
      const pts: number[] = [];
      for (let k = 0; k < 16; k++) {
        const r = k % 2 === 0 ? 9 : 4;
        const a = (k * Math.PI) / 8;
        pts.push(bx + Math.cos(a) * r, by + Math.sin(a) * r);
      }
      g.poly(pts).fill({ color: m.ours ? 0xffc04a : 0xff4a3a }).stroke({ width: 1.2, color: 0x0b1622 });
      g.circle(bx, by, 2.5).fill({ color: 0xffffff });
    }
    if (this.strikeTarget >= 0) {
      const [px, py] = this.provPoint(this.strikeTarget);
      if (px > -40 && py > -40 && px < w + 40 && py < h + 40) {
        g.circle(px, py, 14).stroke({ width: 2.5, color: 0xffd060 });
        g.moveTo(px - 20, py).lineTo(px - 9, py).moveTo(px + 9, py).lineTo(px + 20, py).moveTo(px, py - 20).lineTo(px, py - 9).moveTo(px, py + 9).lineTo(px, py + 20).stroke({ width: 2, color: 0xffd060 });
      }
    }
    // Battle markers: crossed swords in a red disc, above the first chip.
    for (const p of this.battles) {
      const [px, py] = this.provPoint(p);
      if (px < -20 || py < -20 || px > w + 20 || py > h + 20) continue;
      const bx = px;
      const by = py - (small ? 16 : 20);
      g.circle(bx, by, 8).fill({ color: 0xb8322a }).stroke({ width: 1.5, color: 0x0b1622 });
      g.moveTo(bx - 4, by - 4).lineTo(bx + 4, by + 4).moveTo(bx + 4, by - 4).lineTo(bx - 4, by + 4).stroke({ width: 2, color: 0xffffff });
    }
  }

  /** Rework 8: attack arrows (shaft from the attacker's province towards the target, head at 70%) and a % label. */
  private drawArrows(g: Graphics, w: number, h: number, zoom: number) {
    let used = 0;
    const big = zoom >= 2;
    for (const a of this.arrows) {
      const [x0, y0] = this.provPoint(a.from);
      const [x1, y1] = this.provPoint(a.to);
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy);
      if (len < 6) continue;
      if (Math.max(x0, x1) < -40 || Math.min(x0, x1) > w + 40 || Math.max(y0, y1) < -40 || Math.min(y0, y1) > h + 40) continue;
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      const sx = x0 + ux * len * 0.12;
      const sy = y0 + uy * len * 0.12;
      const ex = x0 + ux * len * 0.88;
      const ey = y0 + uy * len * 0.88;
      const hw = big ? 11 : 8;
      const hl = big ? 15 : 11;
      const bx = ex - ux * hl;
      const by = ey - uy * hl;
      const sw = big ? 7 : 5;
      // Ours gold, theirs red (country colours vanish on their own land); a dark edge keeps them readable.
      const fill = a.ours ? 0xffd25a : 0xff4a36;
      const edge = 0x120a06;
      g.moveTo(sx, sy).lineTo(bx, by).stroke({ width: sw + 3.5, color: edge, alpha: 0.9 });
      g.moveTo(sx, sy).lineTo(bx, by).stroke({ width: sw, color: fill, alpha: 1 });
      g.poly([ex, ey, bx + nx * hw, by + ny * hw, bx - nx * hw, by - ny * hw]).fill({ color: fill }).stroke({ width: 2, color: edge });
      // Progress: a small dark pill with the % and a bar, beside the shaft's middle.
      const mx = x0 + ux * len * 0.5 + nx * 14;
      const my = y0 + uy * len * 0.5 + ny * 14;
      const bw = big ? 34 : 28;
      const bh = big ? 22 : 19;
      g.roundRect(mx - bw / 2, my - bh / 2, bw, bh, 4).fill({ color: 0x0b1622, alpha: 0.9 }).stroke({ width: 1.2, color: fill });
      g.rect(mx - bw / 2 + 3, my + bh / 2 - 6, (bw - 6) * a.progress, 3).fill({ color: a.battle ? 0xff7a50 : 0xffe08a });
      let t = this.arrowText[used];
      if (!t) {
        t = new BitmapText({ text: '', style: { fontFamily: CHIP_FONT, fontSize: 24 } });
        t.anchor.set(0.5);
        this.arrowLayer.addChild(t);
        this.arrowText[used] = t;
      }
      used++;
      const txt = `${Math.round(a.progress * 100)}%`;
      if (t.text !== txt) t.text = txt;
      t.scale.set((big ? 12 : 10.5) / 24);
      t.position.set(mx, my - 3);
      t.visible = true;
    }
    for (let k = used; k < this.arrowText.length; k++) this.arrowText[k].visible = false;
  }

  private chipAt(sx: number, sy: number): number {
    for (let k = this.chipRects.length - 1; k >= 0; k--) {
      const r = this.chipRects[k];
      if (sx >= r.x0 && sx <= r.x1 && sy >= r.y0 && sy <= r.y1) return r.prov;
    }
    return -1;
  }

  // ------------------------------------------------------------------ highlight

  private provinceOutline(id: number): number[][][] {
    if (id < 0) return [];
    const lines: number[][][] = [];
    for (const rings of this.shapes[id].polygons)
      for (const ring of rings) {
        const pts: number[][] = [];
        for (let k = 0; k < ring.length; k += 2) pts.push([ring[k], ring[k + 1]]);
        lines.push(pts);
      }
    return lines;
  }

  setHover(id: number) {
    if (id === this.hovered) return;
    const state = this.stateTex.resource as Uint8Array;
    if (this.hovered >= 0) state[this.hovered * 4] = 0;
    this.hovered = id;
    if (id >= 0) state[id * 4] = 255;
    this.stateTex.update();
    this.hoverOutline.setLines(this.provinceOutline(id));
    this.dirty = true;
  }

  /** Highlights a whole country; `dimOthers` darkens everything else (used by the country picker). */
  setSelectedCountry(id: string | null, dimOthers = false) {
    this.selectedCountry = id;
    const state = this.stateTex.resource as Uint8Array;
    for (let i = 0; i < this.shapes.length; i++) state[i * 4 + 1] = id && this.provinceOwner[i] === id ? 255 : 0;
    this.stateTex.update();
    this.fillUniforms.uDimOthers = id && dimOthers ? 1 : 0;
    this.dirty = true;
  }

  setSelectedProvince(id: number) {
    this.selectedProvince = id;
    this.selectOutline.setLines(this.provinceOutline(id));
    this.dirty = true;
  }

  // ------------------------------------------------------------------ camera

  private viewSize(): [number, number] {
    return [this.app.screen.width, this.app.screen.height];
  }

  private computeMinScale() {
    const [w, h] = this.viewSize();
    const ww = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX;
    const wh = WORLD_BOUNDS.maxY - WORLD_BOUNDS.minY;
    this.minScale = Math.min(w / ww, h / wh);
  }

  fitWorld() {
    this.computeMinScale();
    const [w, h] = this.viewSize();
    this.scale = this.minScale;
    this.camX = w / 2 - ((WORLD_BOUNDS.minX + WORLD_BOUNDS.maxX) / 2) * this.scale;
    this.camY = h / 2 - ((WORLD_BOUNDS.minY + WORLD_BOUNDS.maxY) / 2) * this.scale;
    this.applyCamera();
  }

  private clampCamera() {
    const [w, h] = this.viewSize();
    this.scale = Math.max(this.minScale, Math.min(this.minScale * MAX_ZOOM_FACTOR, this.scale));
    const x0 = WORLD_BOUNDS.minX * this.scale;
    const x1 = WORLD_BOUNDS.maxX * this.scale;
    const y0 = WORLD_BOUNDS.minY * this.scale;
    const y1 = WORLD_BOUNDS.maxY * this.scale;
    const clampAxis = (cam: number, a: number, b: number, size: number) => {
      const span = b - a;
      if (span <= size) return size / 2 - (a + b) / 2;
      return Math.min(-a, Math.max(size - b, cam));
    };
    this.camX = clampAxis(this.camX, x0, x1, w);
    this.camY = clampAxis(this.camY, y0, y1, h);
  }

  private applyCamera() {
    this.clampCamera();
    this.world.scale.set(this.scale);
    this.world.position.set(this.camX, this.camY);
    const pixelSize = 1 / this.scale;
    for (const l of [this.graticule, this.coastLines, this.provinceBorders, this.countryBorders, this.hoverOutline, this.selectOutline])
      l.setZoom(pixelSize);
    this.airBorders?.setZoom(pixelSize);
    this.airSelect?.setZoom(pixelSize);
    this.frontEdge?.setZoom(pixelSize);
    this.frontCore?.setZoom(pixelSize);
    // Province borders fade in as you zoom in; they are clutter on the whole-world view.
    const zoom = this.scale / this.minScale;
    this.provinceBorders.setAlpha(Math.min(0.38, Math.max(0, (zoom - 1.2) * 0.25)));
    this.countryBorders.setWidth(zoom < 1.6 ? 1.4 : zoom < 4 ? 1.9 : 2.4);
    this.updateOverlay();
    this.updateUnits();
    if (this.sites.length || this.sitePool.length) this.updateSites();
    this.dirty = true;
  }

  /** Map units -> screen pixels. */
  toScreen(x: number, y: number): [number, number] {
    return [x * this.scale + this.camX, y * this.scale + this.camY];
  }

  /** Screen pixels -> map units. */
  toMap(sx: number, sy: number): [number, number] {
    return [(sx - this.camX) / this.scale, (sy - this.camY) / this.scale];
  }

  /** Map units -> longitude/latitude. */
  toLonLatOfMap(x: number, y: number): [number, number] {
    return unproject(x, y);
  }

  /** Screen pixels -> longitude/latitude (for debugging and tests). */
  toLonLat(sx: number, sy: number): [number, number] {
    const [x, y] = this.toMap(sx, sy);
    return unproject(x, y);
  }

  zoomAt(factor: number, sx: number, sy: number) {
    this.anim = null;
    const [mx, my] = this.toMap(sx, sy);
    this.scale *= factor;
    this.clampScaleOnly();
    this.camX = sx - mx * this.scale;
    this.camY = sy - my * this.scale;
    this.applyCamera();
  }

  private clampScaleOnly() {
    this.scale = Math.max(this.minScale, Math.min(this.minScale * MAX_ZOOM_FACTOR, this.scale));
  }

  zoomBy(factor: number) {
    const [w, h] = this.viewSize();
    this.zoomAt(factor, w / 2, h / 2);
  }

  panBy(dx: number, dy: number) {
    this.anim = null;
    this.camX += dx;
    this.camY += dy;
    this.applyCamera();
  }

  /** Smoothly moves the camera to show a map-space box, leaving room for UI panels. */
  flyToBox(x0: number, y0: number, x1: number, y1: number, opts: { padLeft?: number; padRight?: number; padTop?: number; ms?: number; maxZoom?: number } = {}) {
    const [w, h] = this.viewSize();
    const padL = opts.padLeft ?? 40;
    const padR = opts.padRight ?? 40;
    const padT = opts.padTop ?? 60;
    const availW = Math.max(100, w - padL - padR);
    const availH = Math.max(100, h - padT - 40);
    let s = Math.min(availW / Math.max(1e-3, x1 - x0), availH / Math.max(1e-3, y1 - y0)) * 0.85;
    s = Math.max(this.minScale, Math.min(this.minScale * (opts.maxZoom ?? 24), s));
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const toX = padL + availW / 2 - cx * s;
    const toY = padT + availH / 2 - cy * s;
    this.anim = { from: [this.camX, this.camY, this.scale], to: [toX, toY, s], t0: performance.now(), ms: opts.ms ?? 650 };
    this.dirty = true;
  }

  /** Box around a country's main landmass (ignores far-away islands and territories). */
  countryBox(id: string): [number, number, number, number] | null {
    const c = this.data.countryById.get(id);
    if (!c) return null;
    // Use provinces within a reasonable distance of the label point (skips overseas territories).
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; // prettier-ignore
    const maxDist = 40 + Math.sqrt(c.areaKm2) / 30;
    for (const pid of c.provinces) {
      const b = this.shapes[pid].bbox;
      const cx = (b[0] + b[2]) / 2;
      const cy = (b[1] + b[3]) / 2;
      if (Math.hypot(cx - c.label.x, cy - c.label.y) > maxDist) continue;
      x0 = Math.min(x0, b[0]);
      y0 = Math.min(y0, b[1]);
      x1 = Math.max(x1, b[2]);
      y1 = Math.max(y1, b[3]);
    }
    if (!isFinite(x0)) return null;
    return [x0, y0, x1, y1];
  }

  flyToCountry(id: string, opts: { padLeft?: number; padRight?: number; padTop?: number; ms?: number; maxZoom?: number } = {}) {
    const box = this.countryBox(id);
    if (box) this.flyToBox(box[0], box[1], box[2], box[3], opts);
  }

  /** Jumps (no animation) to a lon/lat at a zoom factor relative to the whole-world view. */
  lookAt(lon: number, lat: number, zoomFactor: number) {
    this.anim = null;
    const [w, h] = this.viewSize();
    const [x, y] = project(lon, lat);
    this.scale = this.minScale * zoomFactor;
    this.camX = w / 2 - x * this.scale;
    this.camY = h / 2 - y * this.scale;
    this.applyCamera();
  }

  getZoomFactor(): number {
    return this.scale / this.minScale;
  }

  // ------------------------------------------------------------------ labels & capitals

  private updateOverlay() {
    const [w, h] = this.viewSize();
    const zoom = this.scale / this.minScale;
    const placed: [number, number, number, number][] = [];
    for (const l of this.labels) {
      const px = l.size * this.scale * 0.9;
      const [sx, sy] = this.toScreen(l.x, l.y);
      let show = px >= 8.5 && sx > -200 && sx < w + 200 && sy > -50 && sy < h + 50;
      if (show) {
        const size = Math.min(px, l.minor ? 20 : 28);
        l.text.scale.set(size / LABEL_FONT_SIZE);
        l.text.position.set(sx, sy);
        const hw = l.text.width / 2 + 2;
        const hh = l.text.height / 2;
        const rect: [number, number, number, number] = [sx - hw, sy - hh, sx + hw, sy + hh];
        for (const r of placed) {
          if (rect[0] < r[2] && rect[2] > r[0] && rect[1] < r[3] && rect[3] > r[1]) {
            show = false;
            break;
          }
        }
        if (show) placed.push(rect);
        // Fade labels when very zoomed in, so provinces stay readable; territories are dimmer.
        l.text.alpha = (zoom > 10 ? 0.6 : 0.9) * (l.minor ? 0.7 : 1);
      }
      l.text.visible = show;
    }

    // Province names: only when zoomed in, never on top of a country name or each other.
    const showProvinces = zoom >= 3;
    this.provinceLabelLayer.visible = showProvinces;
    if (showProvinces) {
      for (const pl of this.provinceLabels) {
        const px = Math.min(15, pl.size * this.scale);
        const [sx, sy] = this.toScreen(pl.x, pl.y);
        let show = px >= 9.5 && sx > -100 && sx < w + 100 && sy > -20 && sy < h + 20;
        if (show) {
          if (!pl.text) {
            pl.text = new BitmapText({
              text: this.data.provinces[pl.id].name,
              style: { fontFamily: PROVINCE_FONT, fontSize: PROVINCE_FONT_SIZE },
            });
            pl.text.anchor.set(0.5);
            pl.text.alpha = 0.82;
            this.provinceLabelLayer.addChild(pl.text);
          }
          pl.text.scale.set(px / PROVINCE_FONT_SIZE);
          pl.text.position.set(sx, sy);
          const hw = pl.text.width / 2 + 3;
          const hh = pl.text.height / 2 + 1;
          const rect: [number, number, number, number] = [sx - hw, sy - hh, sx + hw, sy + hh];
          for (const r of placed) {
            if (rect[0] < r[2] && rect[2] > r[0] && rect[1] < r[3] && rect[3] > r[1]) {
              show = false;
              break;
            }
          }
          if (show) placed.push(rect);
        }
        if (pl.text) pl.text.visible = show;
      }
    }

    const showCapitals = zoom >= 2.2;
    this.capitalLayer.visible = showCapitals;
    if (showCapitals) {
      for (const c of this.capitals) {
        const [sx, sy] = this.toScreen(c.x, c.y);
        const on = sx > -10 && sy > -10 && sx < w + 10 && sy < h + 10;
        c.sprite.visible = on;
        if (on) c.sprite.position.set(sx, sy);
      }
    }
  }

  // ------------------------------------------------------------------ input

  private attachInput() {
    const canvas = this.app.canvas;
    let down: { x: number; y: number; camX: number; camY: number; moved: boolean; id: number; box: boolean } | null = null;
    const rel = (e: PointerEvent | WheelEvent): [number, number] => {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };

    canvas.addEventListener('pointerdown', (e) => {
      if (!this.interactive || e.button !== 0) return;
      const [x, y] = rel(e);
      down = { x, y, camX: this.camX, camY: this.camY, moved: false, id: e.pointerId, box: e.shiftKey && !!this.callbacks.onBoxSelect };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.interactive) return;
      const [x, y] = rel(e);
      if (down) {
        const dx = x - down.x;
        const dy = y - down.y;
        if (!down.moved && Math.hypot(dx, dy) > 4) {
          down.moved = true;
          canvas.classList.add('dragging');
        }
        if (down.moved && down.box) {
          this.boxLayer.clear().rect(Math.min(x, down.x), Math.min(y, down.y), Math.abs(dx), Math.abs(dy)).fill({ color: 0xffe08a, alpha: 0.12 }).stroke({ width: 1.5, color: 0xffe08a });
          this.dirty = true;
          return;
        }
        if (down.moved) {
          this.anim = null;
          this.camX = down.camX + dx;
          this.camY = down.camY + dy;
          this.applyCamera();
          return;
        }
      }
      const si = this.siteAt(x, y);
      if (si !== this.hoverSite) {
        this.hoverSite = si;
        canvas.style.cursor = si >= 0 ? 'pointer' : '';
        if (si < 0) this.callbacks.onSiteHover?.(-1, e.clientX, e.clientY);
      }
      const [mx, my] = this.toMap(x, y);
      const id = this.picker.pick(mx, my);
      this.setHover(id);
      if (si >= 0 && this.callbacks.onSiteHover) this.callbacks.onSiteHover(si, e.clientX, e.clientY);
      else this.callbacks.onHover?.(id, e.clientX, e.clientY);
    });
    const end = (e: PointerEvent) => {
      if (!down) return;
      const wasClick = !down.moved;
      canvas.classList.remove('dragging');
      if (canvas.hasPointerCapture(down.id)) canvas.releasePointerCapture(down.id);
      const box = down.box && down.moved ? down : null;
      down = null;
      if (box) {
        this.boxLayer.clear();
        this.dirty = true;
        const [x, y] = rel(e);
        const [x0, x1] = [Math.min(x, box.x), Math.max(x, box.x)];
        const [y0, y1] = [Math.min(y, box.y), Math.max(y, box.y)];
        const provs = this.chipRects.filter((r) => (r.x0 + r.x1) / 2 >= x0 && (r.x0 + r.x1) / 2 <= x1 && (r.y0 + r.y1) / 2 >= y0 && (r.y0 + r.y1) / 2 <= y1).map((r) => r.prov);
        this.callbacks.onBoxSelect?.(provs, false);
        return;
      }
      if (wasClick && e.type === 'pointerup' && this.interactive) {
        const [x, y] = rel(e);
        const site = this.siteAt(x, y);
        if (site >= 0 && this.callbacks.onSiteClick) {
          this.callbacks.onSiteClick(site);
          return;
        }
        // Rework 7b: a strait icon right under the pointer wins over fleet markers next to it.
        const st0 = this.straitAt(x, y, 7);
        if (st0 >= 0 && this.callbacks.onZoneClick) {
          this.callbacks.onZoneClick(st0);
          return;
        }
        const nk = this.navalAt(x, y);
        if (nk && this.callbacks.onNavalClick) {
          this.callbacks.onNavalClick(nk, e.shiftKey);
          return;
        }
        const chip = this.chipAt(x, y);
        if (chip >= 0 && this.callbacks.onChipClick) {
          this.callbacks.onChipClick(chip, e.shiftKey);
          return;
        }
        const st = this.straitAt(x, y);
        if (st >= 0 && this.callbacks.onZoneClick) {
          this.callbacks.onZoneClick(st);
          return;
        }
        const [mx, my] = this.toMap(x, y);
        const [lon, lat] = unproject(mx, my);
        this.callbacks.onClick?.(this.picker.pick(mx, my), lon, lat);
      }
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (!this.interactive || !this.callbacks.onRightClick) return;
      const [x, y] = rel(e);
      const [mx, my] = this.toMap(x, y);
      const [lon, lat] = unproject(mx, my);
      this.callbacks.onRightClick(this.picker.pick(mx, my), lon, lat);
    });
    canvas.addEventListener('pointerleave', () => {
      if (!down) {
        this.setHover(-1);
        this.callbacks.onHover?.(-1, 0, 0);
      }
    });
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.interactive) return;
        e.preventDefault();
        const [x, y] = rel(e);
        // deltaMode 1 = lines (some mice); normalise to pixels.
        const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        this.zoomAt(Math.exp(-delta * 0.003), x, y);
      },
      { passive: false },
    );
    window.addEventListener('resize', () => {
      const oldMin = this.minScale;
      requestAnimationFrame(() => {
        this.computeMinScale();
        this.scale *= this.minScale / oldMin;
        this.applyCamera();
      });
    });
  }

  // ------------------------------------------------------------------ render loop

  private loop() {
    const frame = (now: number) => {
      if (this.anim) {
        const t = Math.min(1, (now - this.anim.t0) / this.anim.ms);
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; // ease in-out
        // Interpolate zoom in log space so it feels even.
        const s = Math.exp(Math.log(this.anim.from[2]) + (Math.log(this.anim.to[2]) - Math.log(this.anim.from[2])) * e);
        this.camX = this.anim.from[0] + (this.anim.to[0] - this.anim.from[0]) * e;
        this.camY = this.anim.from[1] + (this.anim.to[1] - this.anim.from[1]) * e;
        this.scale = s;
        if (t >= 1) this.anim = null;
        this.applyCamera();
      }
      if (this.dirty) {
        this.dirty = false;
        this.app.render();
      }
      this.rafId = requestAnimationFrame(frame);
    };
    this.rafId = requestAnimationFrame(frame);
  }

  /** True while the camera is animating (used by tests/screenshots). */
  isAnimating(): boolean {
    return this.anim !== null;
  }

  requestRender() {
    this.dirty = true;
  }

  destroy() {
    cancelAnimationFrame(this.rafId);
    this.app.destroy(true);
  }

  getSelectedCountry() {
    return this.selectedCountry;
  }
  getSelectedProvince() {
    return this.selectedProvince;
  }
}
