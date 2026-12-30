import { useLayoutEffect, useMemo } from "react";
import { useTexture } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

function detectLowPower() {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/Mobi|iPhone|iPod|Android|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua)) return true;
  const coarse = window.matchMedia?.("(pointer: coarse)")?.matches ?? false;
  const shortSide = Math.min(window.screen.width, window.screen.height, window.innerWidth, window.innerHeight);
  return coarse && shortSide <= 1280;
}

export const lowPowerDevice = detectLowPower();
const LOW_POWER = lowPowerDevice;

const MAP_W = LOW_POWER ? 512 : 1024;
const MAP_H = LOW_POWER ? 256 : 512;

const ASSET_ROOT = "/__cursor/assets";

export function textureUrl(path: string) {
  return LOW_POWER ? `${ASSET_ROOT}/m${path}?v=m2` : `${ASSET_ROOT}${path}?v=fit`;
}

export const SKY_URL = LOW_POWER ? `${ASSET_ROOT}/m/sky/milkyway.jpg?v=m2` : `${ASSET_ROOT}/sky/milkyway-8k.png?v=tight`;

const URLS = {
  sun: textureUrl("/planets/sun.jpg"),
  mercury: textureUrl("/planets/mercury.jpg"),
  venus: textureUrl("/planets/venus.jpg"),
  earth: textureUrl("/planets/earth.jpg"),
  earthNight: textureUrl("/planets/earth-night.jpg"),
  clouds: textureUrl("/planets/earth-clouds.jpg"),
  moon: textureUrl("/planets/moon.jpg"),
  mars: textureUrl("/planets/mars.jpg"),
  ceres: textureUrl("/planets/ceres.jpg"),
  vesta: textureUrl("/planets/vesta.jpg"),
  pallas: textureUrl("/planets/pallas.jpg"),
  hygiea: textureUrl("/planets/hygiea.jpg"),
  juno: textureUrl("/planets/juno.jpg"),
  psyche: textureUrl("/planets/psyche.jpg"),
  jupiter: textureUrl("/planets/jupiter.jpg"),
  saturn: textureUrl("/planets/saturn.jpg"),
  rings: textureUrl("/planets/saturn-ring.png"),
  uranus: textureUrl("/planets/uranus.jpg"),
  neptune: textureUrl("/planets/neptune.jpg"),
  "sirius-a": textureUrl("/planets/sirius-a.jpg"),
  "sirius-b": textureUrl("/planets/sirius-b.jpg"),
} as const;

const DWARF_URLS = {
  pluto: textureUrl("/planets/pluto.jpg"),
  charon: textureUrl("/planets/charon.jpg"),
  haumea: textureUrl("/planets/haumea.jpg"),
  makemake: textureUrl("/planets/makemake.jpg"),
  eris: textureUrl("/planets/eris.jpg"),
  sedna: textureUrl("/planets/sedna.jpg"),
} as const;

const CENTAURI_URLS = {
  "alpha-cen-a": textureUrl("/planets/alpha-cen-a.jpg"),
  "alpha-cen-b": textureUrl("/planets/alpha-cen-b.jpg"),
  proxima: textureUrl("/planets/proxima.jpg"),
  "proxima-b": textureUrl("/planets/proxima-b.jpg"),
  "proxima-c": textureUrl("/planets/proxima-c.jpg"),
  "proxima-d": textureUrl("/planets/proxima-d.jpg"),
} as const;

export type DerivedTextures = {
  bumpMercury: THREE.Texture;
  bumpVenus: THREE.Texture;
  bumpMoon: THREE.Texture;
  bumpMars: THREE.Texture;
  bumpCeres: THREE.Texture;
  bumpVesta: THREE.Texture;
  bumpPallas: THREE.Texture;
  bumpHygiea: THREE.Texture;
  bumpJuno: THREE.Texture;
  bumpPsyche: THREE.Texture;
  bumpJupiter: THREE.Texture;
  bumpSaturn: THREE.Texture;
  bumpUranus: THREE.Texture;
  bumpNeptune: THREE.Texture;
  earthRough: THREE.Texture;
  roughCeres: THREE.Texture;
  roughVesta: THREE.Texture;
  roughPallas: THREE.Texture;
  roughHygiea: THREE.Texture;
  roughJuno: THREE.Texture;
  roughPsyche: THREE.Texture;
  metalPsyche: THREE.Texture;
};

export type DwarfTextures = {
  pluto: THREE.Texture;
  charon: THREE.Texture;
  haumea: THREE.Texture;
  makemake: THREE.Texture;
  eris: THREE.Texture;
  sedna: THREE.Texture;
  bumpPluto: THREE.Texture;
  bumpCharon: THREE.Texture;
  bumpHaumea: THREE.Texture;
  bumpMakemake: THREE.Texture;
  bumpEris: THREE.Texture;
  bumpSedna: THREE.Texture;
  roughPluto: THREE.Texture;
  roughCharon: THREE.Texture;
  roughHaumea: THREE.Texture;
  roughMakemake: THREE.Texture;
  roughEris: THREE.Texture;
  roughSedna: THREE.Texture;
};

export type CentauriTextures = {
  "alpha-cen-a": THREE.Texture;
  "alpha-cen-b": THREE.Texture;
  proxima: THREE.Texture;
  "proxima-b": THREE.Texture;
  "proxima-c": THREE.Texture;
  "proxima-d": THREE.Texture;
  bumpProximaB: THREE.Texture;
  bumpProximaC: THREE.Texture;
  bumpProximaD: THREE.Texture;
  roughProximaB: THREE.Texture;
  roughProximaC: THREE.Texture;
  roughProximaD: THREE.Texture;
};

export type PlanetTextures = Record<keyof typeof URLS, THREE.Texture> & DerivedTextures & DwarfTextures & CentauriTextures;

let scratch: HTMLCanvasElement | null = null;
let scratchCtx: CanvasRenderingContext2D | null = null;

function readImage(image: CanvasImageSource, width: number, height: number) {
  if (!scratch) {
    scratch = document.createElement("canvas");
    scratchCtx = scratch.getContext("2d", { willReadFrequently: true });
  }
  if (!scratchCtx || !scratch) throw new Error("surface map");
  if (scratch.width !== width || scratch.height !== height) {
    scratch.width = width;
    scratch.height = height;
  }
  scratchCtx.drawImage(image, 0, 0, width, height);
  const imageData = scratchCtx.getImageData(0, 0, width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("surface map");
  return { canvas, ctx, imageData };
}

function toTexture(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, imageData: ImageData) {
  ctx.putImageData(imageData, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function makeBump(image: CanvasImageSource, contrast: number, width = MAP_W, height = MAP_H) {
  const { canvas, ctx, imageData } = readImage(image, width, height);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    const luma = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
    const value = Math.max(0, Math.min(255, (luma - 128) * contrast + 128));
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
  }
  return toTexture(canvas, ctx, imageData);
}

function makeEarthRoughness(image: CanvasImageSource) {
  const { canvas, ctx, imageData } = readImage(image, MAP_W, MAP_H);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const ice = r > 196 && g > 198 && b > 200;
    const ocean = b > r * 1.04 && b > 70 && r < 150 && g < 175;
    const rough = ice ? 62 : ocean ? 16 : 228;
    data[i] = rough;
    data[i + 1] = rough;
    data[i + 2] = rough;
  }
  return toTexture(canvas, ctx, imageData);
}

function sourceOf(texture: THREE.Texture) {
  return texture.image as CanvasImageSource;
}

function makeSurfaceResponse(image: CanvasImageSource, mode: "rock" | "carbon" | "metal" | "vesta" | "ice") {
  const { canvas, ctx, imageData } = readImage(image, MAP_W, MAP_H);
  const data = imageData.data;
  const rough = new Uint8ClampedArray(data);
  const metal = mode === "metal" ? new Uint8ClampedArray(data.length) : null;
  for (let i = 0; i < data.length; i += 4) {
    const luma = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
    const t = luma / 255;
    let roughness = 214;
    let metalness = 0;
    if (mode === "vesta") roughness = 168 + (1 - t) * 50;
    else if (mode === "carbon") roughness = 228 + (1 - t) * 22;
    else if (mode === "ice") roughness = 46 + (1 - t) * 168;
    else if (mode === "rock") roughness = 176 + (1 - t) * 60;
    else {
      roughness = 70 + (1 - t) * 130;
      metalness = 90 + t * 150;
    }
    const value = Math.max(0, Math.min(255, roughness));
    rough[i] = value;
    rough[i + 1] = value;
    rough[i + 2] = value;
    rough[i + 3] = 255;
    if (metal) {
      const m = Math.max(0, Math.min(255, metalness));
      metal[i] = m;
      metal[i + 1] = m;
      metal[i + 2] = m;
      metal[i + 3] = 255;
    }
  }
  const roughImage = new ImageData(rough, MAP_W, MAP_H);
  const roughMap = toTexture(canvas, ctx, roughImage);
  if (!metal) return { rough: roughMap, metal: null };
  const metalCanvas = document.createElement("canvas");
  metalCanvas.width = MAP_W;
  metalCanvas.height = MAP_H;
  const metalCtx = metalCanvas.getContext("2d");
  if (!metalCtx) return { rough: roughMap, metal: null };
  const metalImage = new ImageData(metal, MAP_W, MAP_H);
  metalCtx.putImageData(metalImage, 0, 0);
  const metalMap = new THREE.CanvasTexture(metalCanvas);
  metalMap.colorSpace = THREE.NoColorSpace;
  metalMap.wrapS = THREE.RepeatWrapping;
  metalMap.wrapT = THREE.RepeatWrapping;
  return { rough: roughMap, metal: metalMap };
}

function buildDerived(maps: Record<keyof typeof URLS, THREE.Texture>): DerivedTextures {
  const ceres = makeSurfaceResponse(sourceOf(maps.ceres), "rock");
  const vesta = makeSurfaceResponse(sourceOf(maps.vesta), "vesta");
  const pallas = makeSurfaceResponse(sourceOf(maps.pallas), "carbon");
  const hygiea = makeSurfaceResponse(sourceOf(maps.hygiea), "carbon");
  const juno = makeSurfaceResponse(sourceOf(maps.juno), "rock");
  const psyche = makeSurfaceResponse(sourceOf(maps.psyche), "metal");
  return {
    bumpMercury: makeBump(sourceOf(maps.mercury), 1.85),
    bumpVenus: makeBump(sourceOf(maps.venus), 0.7),
    bumpMoon: makeBump(sourceOf(maps.moon), 2.05),
    bumpMars: makeBump(sourceOf(maps.mars), 1.45),
    bumpCeres: makeBump(sourceOf(maps.ceres), 1.55),
    bumpVesta: makeBump(sourceOf(maps.vesta), 1.65),
    bumpPallas: makeBump(sourceOf(maps.pallas), 1.7),
    bumpHygiea: makeBump(sourceOf(maps.hygiea), 1.35),
    bumpJuno: makeBump(sourceOf(maps.juno), 1.6),
    bumpPsyche: makeBump(sourceOf(maps.psyche), 1.85),
    bumpJupiter: makeBump(sourceOf(maps.jupiter), 0.55),
    bumpSaturn: makeBump(sourceOf(maps.saturn), 0.5),
    bumpUranus: makeBump(sourceOf(maps.uranus), 0.4),
    bumpNeptune: makeBump(sourceOf(maps.neptune), 0.45),
    earthRough: makeEarthRoughness(sourceOf(maps.earth)),
    roughCeres: ceres.rough,
    roughVesta: vesta.rough,
    roughPallas: pallas.rough,
    roughHygiea: hygiea.rough,
    roughJuno: juno.rough,
    roughPsyche: psyche.rough,
    metalPsyche: psyche.metal ?? psyche.rough,
  };
}

function dwarfNoise(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function dwarfFbm(x: number, y: number) {
  const n = (p: number, q: number) => {
    const xi = Math.floor(p);
    const yi = Math.floor(q);
    const xf = p - xi;
    const yf = q - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = dwarfNoise(xi, yi);
    const b = dwarfNoise(xi + 1, yi);
    const c = dwarfNoise(xi, yi + 1);
    const d = dwarfNoise(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return n(x, y) * 0.55 + n(x * 2.1 + 4, y * 2.1) * 0.3 + n(x * 4.2 + 9, y * 4.2) * 0.15;
}

function mixChannel(from: number, to: number, t: number) {
  return from + (to - from) * Math.max(0, Math.min(1, t));
}

type DwarfId = "pluto" | "charon" | "haumea" | "makemake" | "eris" | "sedna";

function paintDwarf(id: DwarfId) {
  const width = 256;
  const height = 128;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return canvas;
  const image = ctx.createImageData(width, height);
  const data = image.data;
  const craters = Array.from({ length: id === "eris" ? 8 : id === "haumea" ? 14 : 26 }, (_, index) => ({
    lon: ((index * 47) % 100) / 100 * Math.PI * 2,
    lat: (((index * 19) % 100) / 100 - 0.5) * 2.4,
    scale: 0.018 + ((index * 13) % 10) * 0.004,
  }));
  const shadeCrater = (lon: number, lat: number) => {
    let delta = 0;
    for (const crater of craters) {
      const dx = Math.atan2(Math.sin(lon - crater.lon), Math.cos(lon - crater.lon)) * Math.max(0.35, Math.cos(lat));
      const dy = lat - crater.lat;
      const radius = Math.hypot(dx, dy) / crater.scale;
      if (radius < 1) delta -= (1 - radius) * 0.55;
      else if (radius < 1.28) delta += (1.28 - radius) * 0.35;
    }
    return delta;
  };
  for (let y = 0; y < height; y += 1) {
    const lat = (0.5 - y / (height - 1)) * Math.PI;
    for (let x = 0; x < width; x += 1) {
      const lon = (x / width) * Math.PI * 2;
      const field = dwarfFbm(lon * 1.6, lat * 1.6);
      let r = 180;
      let g = 170;
      let b = 160;
      if (id === "pluto") {
        r = 214;
        g = 176;
        b = 148;
        const pole = Math.abs(lat) / (Math.PI / 2);
        if (pole > 0.62) {
          const k = (pole - 0.62) / 0.38;
          r = mixChannel(r, field > 0.55 ? 232 : 176, k);
          g = mixChannel(g, field > 0.55 ? 214 : 96, k);
          b = mixChannel(b, field > 0.55 ? 204 : 82, k);
        }
        const lonShift = Math.abs(((lon / (Math.PI * 2) + 0.28) % 1) - 0.5);
        const equatorial = Math.exp(-(lat * lat) / 0.09);
        if (equatorial > 0.4 && lonShift < 0.16) {
          const k = equatorial * (1 - lonShift / 0.16) * 0.9;
          r = mixChannel(r, 58, k);
          g = mixChannel(g, 36, k);
          b = mixChannel(b, 32, k);
        }
        const hx = Math.atan2(Math.sin(lon - 1.15), Math.cos(lon - 1.15)) * Math.max(0.4, Math.cos(lat));
        const hy = lat - 0.2;
        const left = (hx + 0.16) ** 2 + (hy - 0.1) ** 2 < 0.04;
        const right = (hx - 0.16) ** 2 + (hy - 0.1) ** 2 < 0.04;
        const half = 0.16 * Math.max(0, 1 - (0.05 - hy) / 0.5);
        const body = hy < 0.06 && hy > -0.4 && Math.abs(hx) < Math.max(0.03, half);
        if (left || right || body) {
          r = mixChannel(r, 236 + (field - 0.5) * 16, 0.94);
          g = mixChannel(g, 226 + (field - 0.5) * 14, 0.94);
          b = mixChannel(b, 210 + (field - 0.5) * 12, 0.94);
        }
      } else if (id === "charon") {
        r = 158;
        g = 156;
        b = 154;
        if (lat > 0.35) {
          const k = Math.min(1, (lat - 0.35) / 0.85);
          r = mixChannel(r, 112, k);
          g = mixChannel(g, 58, k);
          b = mixChannel(b, 48, k);
        }
        r += (field - 0.5) * 18;
        g += (field - 0.5) * 16;
        b += (field - 0.5) * 14;
      } else if (id === "haumea") {
        r = 214 + (field - 0.5) * 16;
        g = 226 + (field - 0.5) * 12;
        b = 230 + (field - 0.5) * 10;
        const dx = Math.atan2(Math.sin(lon - 2.2), Math.cos(lon - 2.2));
        const dy = lat - 0.15;
        if (dx * dx + dy * dy < 0.08) {
          const k = 1 - Math.hypot(dx, dy) / 0.28;
          r = mixChannel(r, 122, k);
          g = mixChannel(g, 62, k);
          b = mixChannel(b, 54, k);
        }
      } else if (id === "makemake") {
        r = 176;
        g = 86;
        b = 64;
        if (field > 0.62) {
          r = mixChannel(r, 214, 0.55);
          g = mixChannel(g, 168, 0.55);
          b = mixChannel(b, 146, 0.55);
        } else if (field < 0.36) {
          r = mixChannel(r, 112, 0.45);
          g = mixChannel(g, 48, 0.45);
          b = mixChannel(b, 40, 0.45);
        }
      } else if (id === "eris") {
        r = 230 + (field - 0.5) * 8;
        g = 234 + (field - 0.5) * 6;
        b = 236 + (field - 0.5) * 5;
      } else {
        r = 128 + (field - 0.5) * 28;
        g = 52 + (field - 0.5) * 16;
        b = 38 + (field - 0.5) * 12;
        if (field < 0.32) {
          r *= 0.82;
          g *= 0.8;
          b *= 0.78;
        }
      }
      const crater = 0;
      const index = (y * width + x) * 4;
      data[index] = Math.max(0, Math.min(255, r + crater * 70));
      data[index + 1] = Math.max(0, Math.min(255, g + crater * 62));
      data[index + 2] = Math.max(0, Math.min(255, b + crater * 58));
      data[index + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

const DWARF_IDS = ["pluto", "charon", "haumea", "makemake", "eris", "sedna"] as const;

function buildDwarfTextures(maps: Record<(typeof DWARF_IDS)[number], THREE.Texture>): DwarfTextures {
  const textures = {} as DwarfTextures;
  const bumpContrast: Record<DwarfId, number> = { pluto: 1.35, charon: 1.5, haumea: 0.7, makemake: 1.15, eris: 0.45, sedna: 1.25 };
  for (const id of DWARF_IDS) {
    const map = maps[id];
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.anisotropy = LOW_POWER ? 2 : 8;
    const key = id.charAt(0).toUpperCase() + id.slice(1);
    textures[id] = map;
    textures[`bump${key}` as keyof DwarfTextures] = makeBump(sourceOf(map), bumpContrast[id]);
    textures[`rough${key}` as keyof DwarfTextures] = makeSurfaceResponse(sourceOf(map), "ice").rough;
  }
  return textures;
}

function buildCentauriTextures(maps: Record<keyof typeof CENTAURI_URLS, THREE.Texture>): CentauriTextures {
  const bump = {
    "proxima-b": makeBump(sourceOf(maps["proxima-b"]), 1.85),
    "proxima-c": makeBump(sourceOf(maps["proxima-c"]), 0.95),
    "proxima-d": makeBump(sourceOf(maps["proxima-d"]), 2.05),
  };
  const rough = {
    "proxima-b": makeSurfaceResponse(sourceOf(maps["proxima-b"]), "rock").rough,
    "proxima-c": makeSurfaceResponse(sourceOf(maps["proxima-c"]), "ice").rough,
    "proxima-d": makeSurfaceResponse(sourceOf(maps["proxima-d"]), "rock").rough,
  };
  for (const texture of Object.values(maps)) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.anisotropy = LOW_POWER ? 2 : 8;
  }
  return {
    "alpha-cen-a": maps["alpha-cen-a"],
    "alpha-cen-b": maps["alpha-cen-b"],
    proxima: maps.proxima,
    "proxima-b": maps["proxima-b"],
    "proxima-c": maps["proxima-c"],
    "proxima-d": maps["proxima-d"],
    bumpProximaB: bump["proxima-b"],
    bumpProximaC: bump["proxima-c"],
    bumpProximaD: bump["proxima-d"],
    roughProximaB: rough["proxima-b"],
    roughProximaC: rough["proxima-c"],
    roughProximaD: rough["proxima-d"],
  };
}

export function usePlanetTextures() {
  const maps = useTexture(URLS) as Record<keyof typeof URLS, THREE.Texture>;
  const dwarfMaps = useTexture(DWARF_URLS) as Record<(typeof DWARF_IDS)[number], THREE.Texture>;
  const centauriMaps = useTexture(CENTAURI_URLS) as Record<keyof typeof CENTAURI_URLS, THREE.Texture>;
  const gl = useThree((state) => state.gl);
  const derived = useMemo(() => buildDerived(maps), [maps]);
  const dwarfs = useMemo(() => buildDwarfTextures(dwarfMaps), [dwarfMaps]);
  const centauri = useMemo(() => buildCentauriTextures(centauriMaps), [centauriMaps]);

  useLayoutEffect(() => {
    const anisotropy = Math.min(LOW_POWER ? 2 : 8, gl.capabilities.getMaxAnisotropy());
    for (const [key, texture] of Object.entries(maps) as [keyof typeof URLS, THREE.Texture][]) {
      texture.colorSpace = key === "clouds" ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      texture.anisotropy = key === "sirius-a" || key === "sirius-b" ? Math.min(LOW_POWER ? 4 : 8, gl.capabilities.getMaxAnisotropy()) : anisotropy;
      texture.generateMipmaps = !LOW_POWER;
      texture.minFilter = LOW_POWER ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
      if (key === "sirius-a" || key === "sirius-b") {
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
      }
      texture.needsUpdate = true;
    }
    for (const texture of Object.values(centauriMaps)) {
      texture.anisotropy = anisotropy;
      texture.generateMipmaps = !LOW_POWER;
      texture.minFilter = LOW_POWER ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
      texture.needsUpdate = true;
    }
    for (const texture of Object.values(derived)) texture.anisotropy = anisotropy;
    for (const texture of Object.values(dwarfs)) texture.anisotropy = anisotropy;
    for (const texture of Object.values(centauri)) texture.anisotropy = anisotropy;
  }, [gl, maps, derived, dwarfs, centauri, centauriMaps]);

  return { ...maps, ...derived, ...dwarfs, ...centauri };
}

export function makeSaturnRingGeometry(inner: number, outer: number) {
  const geometry = new THREE.RingGeometry(inner, outer, 192);
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i += 1) {
    const radius = Math.hypot(position.getX(i), position.getY(i));
    const u = (radius - inner) / (outer - inner);
    uv.setXY(i, THREE.MathUtils.clamp(u, 0, 1), 0.5);
  }
  uv.needsUpdate = true;
  return geometry;
}
