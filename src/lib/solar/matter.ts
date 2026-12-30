import * as THREE from "three";
import type { MatterKind } from "@/lib/solar/interiors";

const SIZE = 384;

function hash(ix: number, iy: number) {
  let n = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function noise(x: number, y: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0);
  const b = hash(x0 + 1, y0);
  const c = hash(x0, y0 + 1);
  const d = hash(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function sfbm(x: number, y: number, scale: number) {
  let value = 0;
  let amplitude = 0.55;
  let s = scale;
  for (let i = 0; i < 5; i += 1) {
    const a = x * Math.PI * 2;
    const b = y * Math.PI * 2;
    value += amplitude * noise(Math.cos(a) * s + Math.cos(b) * s, Math.sin(a) * s + Math.sin(b) * s);
    s *= 2;
    amplitude *= 0.5;
  }
  return value;
}

function smooth(edge0: number, edge1: number, t: number) {
  const x = Math.min(1, Math.max(0, (t - edge0) / (edge1 - edge0)));
  return x * x * (3 - 2 * x);
}

function mix(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function cell(x: number, y: number, cells: number) {
  const gx = x * cells;
  const gy = y * cells;
  const cx = Math.floor(gx);
  const cy = Math.floor(gy);
  let best = 8;
  let id = 0;
  for (let oy = -1; oy <= 1; oy += 1) {
    for (let ox = -1; ox <= 1; ox += 1) {
      const ix = cx + ox;
      const iy = cy + oy;
      const px = ((ix % cells) + cells) % cells;
      const py = ((iy % cells) + cells) % cells;
      const jx = ix + hash(px, py) * 0.85;
      const jy = iy + hash(py + 17, px + 3) * 0.85;
      const d = (gx - jx) ** 2 + (gy - jy) ** 2;
      if (d < best) {
        best = d;
        id = hash(px + 5, py + 9);
      }
    }
  }
  return { edge: Math.min(1, Math.sqrt(best) * cells * 0.72), id };
}

type RGB = [number, number, number];

function paintRock(x: number, y: number, px: number, py: number): RGB {
  const grain = sfbm(x, y, 1.6);
  const fine = sfbm(x + 0.2, y + 0.4, 3.4);
  const crack = smooth(0.015, 0.09, Math.abs(sfbm(x, y, 1.15) - 0.48));
  const speck = hash(px, py) > 0.94 ? 0.72 : 1;
  const v = (168 + grain * 70 + (fine - 0.5) * 36) * (0.62 + 0.38 * crack) * speck;
  return [v, v, v];
}

function paintMagma(x: number, y: number): RGB {
  const flow = sfbm(x, y, 1.35);
  const vein = sfbm(x + flow * 0.2, y, 2.6);
  const hot = smooth(0.4, 0.68, vein);
  const yel = smooth(0.6, 0.84, vein);
  let r = mix(78, 214, hot);
  let g = mix(22, 64, hot);
  let b = mix(12, 28, hot);
  r = mix(r, 255, yel);
  g = mix(g, 186, yel);
  b = mix(b, 96, yel);
  const crust = 0.84 + flow * 0.16;
  return [r * crust, g * crust, b * crust];
}

function paintMelt(x: number, y: number): RGB {
  const n = sfbm(x, y, 1.5);
  const streak = Math.pow(sfbm(x * 0.35, y, 2.8), 1.35);
  const r = mix(150, 255, streak) * (0.9 + n * 0.1);
  const g = mix(62, 176, streak) * (0.9 + n * 0.1);
  const b = mix(18, 78, streak);
  return [r, g, b];
}

function paintIron(x: number, y: number): RGB {
  const { edge, id } = cell(x, y, 8);
  const face = smooth(0.06, 0.22, edge);
  const shade = 0.82 + id * 0.2;
  const v = (214 + sfbm(x, y, 2.2) * 28) * shade * (0.72 + 0.28 * face);
  return [v, v * 0.9, v * 0.68];
}

function paintGas(x: number, y: number): RGB {
  const n = sfbm(x, y, 1.05);
  const wisp = sfbm(x + 0.37, y, 2.3);
  const v = 176 + n * 64 + (wisp - 0.5) * 28;
  return [v, v, v];
}

function paintMetal(x: number, y: number): RGB {
  const n = sfbm(x, y, 1.45);
  const spec = Math.pow(sfbm(x, y + 0.2, 3.6), 2.4);
  const v = 96 + n * 92 + spec * 78;
  return [v, v, v];
}

function paintIce(x: number, y: number): RGB {
  const { edge } = cell(x, y, 6);
  const crystal = smooth(0.04, 0.2, edge);
  const n = sfbm(x, y, 2.1);
  const v = (188 + n * 52) * (0.62 + 0.38 * crystal);
  return [v, v, v];
}

function paintPlasma(x: number, y: number): RGB {
  const { edge, id } = cell(x, y, 10);
  const rim = smooth(0.16, 0.5, edge);
  const shade = 0.86 + id * 0.16;
  const r = mix(196, 255, rim) * shade;
  const g = mix(78, 196, rim) * shade;
  const b = mix(24, 96, rim) * shade;
  return [r, g, b];
}

function paintEmber(x: number, y: number): RGB {
  const n = sfbm(x, y, 1.25);
  const glow = smooth(0.34, 0.72, n);
  return [mix(176, 255, glow), mix(54, 150, glow), mix(16, 62, glow)];
}

function paintCore(x: number, y: number): RGB {
  const { edge, id } = cell(x, y, 5);
  const n = sfbm(x, y, 1.8);
  const face = 0.9 + id * 0.1;
  return [255 * face, (232 + n * 18) * face, (176 + edge * 48) * face];
}

const PAINT: Record<MatterKind, (x: number, y: number, px: number, py: number) => RGB> = {
  rock: paintRock,
  magma: paintMagma,
  melt: paintMelt,
  iron: paintIron,
  gas: paintGas,
  metal: paintMetal,
  ice: paintIce,
  plasma: paintPlasma,
  ember: paintEmber,
  core: paintCore,
};

function makeTexture(kind: MatterKind) {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("matter texture");
  const image = ctx.createImageData(SIZE, SIZE);
  const data = image.data;
  const paint = PAINT[kind];
  for (let py = 0; py < SIZE; py += 1) {
    for (let px = 0; px < SIZE; px += 1) {
      const [r, g, b] = paint(px / SIZE, py / SIZE, px, py);
      const i = (py * SIZE + px) * 4;
      data[i] = Math.max(0, Math.min(255, r));
      data[i + 1] = Math.max(0, Math.min(255, g));
      data[i + 2] = Math.max(0, Math.min(255, b));
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

export type MatterMaps = Record<MatterKind, THREE.CanvasTexture>;

let cache: MatterMaps | null = null;

export function getMatterTextures() {
  if (cache) return cache;
  cache = {
    rock: makeTexture("rock"),
    magma: makeTexture("magma"),
    melt: makeTexture("melt"),
    iron: makeTexture("iron"),
    gas: makeTexture("gas"),
    metal: makeTexture("metal"),
    ice: makeTexture("ice"),
    plasma: makeTexture("plasma"),
    ember: makeTexture("ember"),
    core: makeTexture("core"),
  };
  return cache;
}

export function tintedMatter(kind: MatterKind) {
  return kind === "rock" || kind === "gas" || kind === "metal" || kind === "ice";
}

export function hotMatter(kind: MatterKind) {
  return kind === "magma" || kind === "melt" || kind === "plasma" || kind === "ember" || kind === "core";
}
