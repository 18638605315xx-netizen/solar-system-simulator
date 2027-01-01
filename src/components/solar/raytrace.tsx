import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { BODIES, BODY_BY_ID } from "@/lib/solar/bodies";
import { displayRadius } from "@/lib/solar/alpha";
import { renderOrigin } from "@/lib/solar/origin";
import { getBody } from "@/lib/solar/sim";
import { useSolar } from "@/lib/solar/store";
import { usePlanetTextures, SKY_URL, type PlanetTextures } from "@/lib/solar/textures";

// Puts the galactic core in the default overview, tilted like a ground photo.
export const SKY_ROTATION: [number, number, number] = [2.951174403196954, -0.6060160319944169, -2.925092945972002];

const MAX_SPHERES = 48;
const SKIP = new Set(["bennu", "ryugu", "eros", "didymos", "dimorphos", "apophis", "phaethon", "halley"]);
export const STRUCTURE_LAYER = 2;
/** Far plane shared with the scene camera. True Sirius is about 3.3e6 scene units. */
export const SCENE_FAR = 120_000_000;

export function isAnalyticBody(id: string) {
  return !SKIP.has(id);
}

export function StructureLayer({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    ref.current?.traverse((obj) => obj.layers.enable(STRUCTURE_LAYER));
  });
  return <group ref={ref}>{children}</group>;
}

const AIR: Record<string, { color: string; strength: number }> = {
  venus: { color: "#f0d7a4", strength: 0.55 },
  earth: { color: "#8eb6ff", strength: 0.42 },
  mars: { color: "#e7b59a", strength: 0.2 },
  jupiter: { color: "#f0d8bc", strength: 0.22 },
  saturn: { color: "#f3e2c4", strength: 0.2 },
  uranus: { color: "#c8fff2", strength: 0.34 },
  neptune: { color: "#6d92e6", strength: 0.4 },
  "proxima-b": { color: "#d7b49a", strength: 0.14 },
  "proxima-c": { color: "#9eb4cc", strength: 0.12 },
  "proxima-d": { color: "#c4b4a4", strength: 0.1 },
};

const VERT = /* glsl */ `
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;

uniform vec2 uResolution;
uniform vec3 uCameraPos;
uniform vec3 uForward;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec2 uTan;
uniform mat3 uSkyMatrix;
uniform sampler2D uSky;
uniform int uCount;
uniform int uSun;
uniform int uSiriusA;
uniform int uSiriusB;
uniform int uStarCount;
uniform int uStars[8];
uniform int uSaturn;
uniform vec2 uRing;
uniform vec4 uSphere[48];
uniform vec4 uShape[48];
uniform vec4 uAlbedo[48];
uniform vec4 uAir[48];
uniform vec4 uEmit[48];
uniform sampler2DArray uMaps;
uniform int uEarth;
uniform int uNightLayer;
uniform int uCloudLayer;
uniform int uRingLayer;
uniform float uLogFC;

const float PI = 3.14159265;

float diskOcc(float sep, float ra, float rb) {
  if (sep >= ra + rb) return 0.0;
  if (rb >= sep + ra) return 1.0;
  if (ra <= 0.00001) return 1.0;
  if (ra >= sep + rb) return clamp((rb * rb) / (ra * ra), 0.0, 1.0);
  float a2 = ra * ra;
  float b2 = rb * rb;
  float d2 = sep * sep;
  float cosA = clamp((d2 + a2 - b2) / max(0.00001, 2.0 * sep * ra), -1.0, 1.0);
  float cosB = clamp((d2 + b2 - a2) / max(0.00001, 2.0 * sep * rb), -1.0, 1.0);
  float area = a2 * acos(cosA) + b2 * acos(cosB) - 0.5 * sqrt(max(0.0, (-sep + ra + rb) * (sep + ra - rb) * (sep - ra + rb) * (sep + ra + rb)));
  return clamp(area / (PI * a2), 0.0, 1.0);
}

bool hitEllipsoid(vec3 ro, vec3 rd, vec3 center, vec3 stretch, float radius, float tilt, out float t, out vec3 n, out vec3 local) {
  float c = cos(tilt);
  float s = sin(tilt);
  vec3 oc = ro - center;
  vec3 roL = vec3(c * oc.x + s * oc.y, -s * oc.x + c * oc.y, oc.z) / stretch;
  vec3 rdL = vec3(c * rd.x + s * rd.y, -s * rd.x + c * rd.y, rd.z) / stretch;
  float a = dot(rdL, rdL);
  float b = dot(roL, rdL);
  float h = b * b - a * (dot(roL, roL) - radius * radius);
  if (h < 0.0 || a <= 0.0) return false;
  h = sqrt(h);
  float t0 = (-b - h) / a;
  float t1 = (-b + h) / a;
  t = t0 > 0.0015 ? t0 : t1;
  if (t <= 0.0015) return false;
  local = roL + rdL * t;
  vec3 nL = normalize(local / stretch);
  n = normalize(vec3(c * nL.x - s * nL.y, s * nL.x + c * nL.y, nL.z));
  return true;
}

vec3 ringPole(int id) {
  float tilt = uShape[id].w;
  return vec3(-sin(tilt), cos(tilt), 0.0);
}

bool hitRing(vec3 ro, vec3 rd, out float t, out vec3 n) {
  if (uSaturn < 0) return false;
  vec3 center = uSphere[uSaturn].xyz;
  vec3 pole = ringPole(uSaturn);
  float denom = dot(rd, pole);
  if (abs(denom) < 0.00005) return false;
  t = dot(center - ro, pole) / denom;
  if (t < 0.002) return false;
  float radial = length(ro + rd * t - center);
  if (radial < uRing.x || radial > uRing.y) return false;
  n = denom > 0.0 ? -pole : pole;
  return true;
}

// Ring UVs jump between neighboring pixels, so implicit derivatives pick a
// corrupted mip and can erase the bands. LOD 0 keeps the radial strip stable.
vec4 sampleRing(float radial) {
  float u = clamp((radial - uRing.x) / max(uRing.y - uRing.x, 0.0001), 0.0, 1.0);
  return textureLod(uMaps, vec3(u, 0.5, float(uRingLayer)), 0.0);
}

bool closest(vec3 ro, vec3 rd, int skip, out float t, out vec3 n, out int id, out vec3 local) {
  t = 1e20;
  id = -1;
  n = vec3(0.0, 1.0, 0.0);
  local = vec3(0.0);
  bool found = false;
  for (int i = 0; i < 48; i++) {
    if (i >= uCount || i == skip) continue;
    float ht;
    vec3 hn;
    vec3 hl;
    if (hitEllipsoid(ro, rd, uSphere[i].xyz, uShape[i].xyz, uSphere[i].w, uShape[i].w, ht, hn, hl) && ht < t) {
      t = ht;
      n = hn;
      id = i;
      local = hl;
      found = true;
    }
  }
  return found;
}

float ringShadow(vec3 p, vec3 L) {
  if (uSaturn < 0) return 1.0;
  vec3 center = uSphere[uSaturn].xyz;
  vec3 pole = ringPole(uSaturn);
  float denom = dot(L, pole);
  if (abs(denom) < 0.00008) return 1.0;
  float t = dot(center - p, pole) / denom;
  if (t < 0.004) return 1.0;
  float radial = length(p + L * t - center);
  if (radial < uRing.x || radial > uRing.y) return 1.0;
  float cover = sampleRing(radial).a;
  // Keep the umbra soft enough that a distant disk stays readable.
  return mix(1.0, 0.46, clamp(cover, 0.0, 1.0));
}

vec2 sphereUv(vec3 local, float radius, float spin) {
  float c = cos(spin);
  float s = sin(spin);
  vec3 g = vec3(c * local.x - s * local.z, local.y, s * local.x + c * local.z);
  float u = atan(g.z, -g.x) / (2.0 * PI);
  if (u < 0.0) u += 1.0;
  float v = acos(clamp(g.y / max(radius, 0.0001), -1.0, 1.0)) / PI;
  return vec2(u, v);
}

bool farCentauriStar(int star) {
  return star >= 0 && uSun >= 0 && star != uSun && length(uSphere[star].xyz - uSphere[uSun].xyz) > 200000.0;
}

vec3 sunRadiance(vec3 n, vec3 rd, vec3 local, float radius, float spin, int id) {
  float mu = clamp(dot(n, -rd), 0.0, 1.0);
  vec2 uv = sphereUv(local, radius, spin);
  vec3 tex = pow(texture(uMaps, vec3(uv, float(id))).rgb, vec3(2.2));
  if (id == uSiriusA) {
    float luma = dot(tex, vec3(0.30, 0.59, 0.11));
    tex = mix(vec3(luma), tex, 1.08);
    tex = clamp((tex - 0.5) * 1.14 + 0.5, 0.0, 1.0) * vec3(0.90, 0.95, 1.05);
    float limb = 0.46 + 0.54 * pow(mu, 0.5);
    vec3 color = tex * limb * 1.28;
    return color / (vec3(1.0) + color * 0.26);
  }
  if (id == uSiriusB) {
    float luma = dot(tex, vec3(0.30, 0.59, 0.11));
    tex = mix(vec3(luma), tex, 1.12);
    tex = clamp((tex - 0.5) * 1.26 + 0.5, 0.0, 1.0) * vec3(0.94, 0.96, 1.08);
    float limb = 0.48 + 0.52 * pow(mu, 0.62);
    vec3 color = tex * limb * 1.18;
    return color / (vec3(1.0) + color * 0.28);
  }
  bool far = farCentauriStar(id);
  float limb = far ? (0.22 + 0.78 * pow(mu, 0.62)) : (0.42 + 0.58 * pow(mu, 0.5));
  float grain = far ? (0.92 + 0.16 * fract(sin(dot(uv * vec2(180.0, 90.0), vec2(12.9898, 78.233))) * 43758.5453)) : 1.0;
  return tex * limb * grain * (far ? 2.08 : 2.6);
}

vec3 lightFromStar(vec3 p, vec3 n, int self, int star) {
  if (star < 0) return vec3(0.0);
  vec3 sunC = uSphere[star].xyz;
  float sunR = uSphere[star].w;
  vec3 toSun = sunC - p;
  float dist = length(toSun);
  bool farHost = star != uSun && uSun >= 0 && length(uSphere[star].xyz - uSphere[uSun].xyz) > 200000.0;
  // Distant stars only light their own nearby worlds. Applying the local-star
  // power floor across the solar system lit night sides and broke occlusion.
  if (farHost && dist > 8000.0) return vec3(0.0);
  vec3 L = toSun / max(dist, 0.0001);
  float ndl = max(dot(n, L), 0.0);
  float sunAng = sunR / max(dist, 0.0001);
  float vis = 1.0;
  for (int i = 0; i < 48; i++) {
    if (i >= uCount || i == self || i == star) continue;
    vec3 to = uSphere[i].xyz - p;
    float d = length(to);
    if (d >= dist || d < 0.0001) continue;
    float sep = acos(clamp(dot(L, to / d), -1.0, 1.0));
    float rad = uSphere[i].w * max(uShape[i].x, max(uShape[i].y, uShape[i].z));
    vis *= 1.0 - diskOcc(sep, sunAng, rad / d);
  }
  if (self != -2) vis *= ringShadow(p, L);
  float au = max(dist / 6.0, 0.36);
  float power = 1.45 / pow(au, 0.62);
  if (farHost) {
    // Inner worlds share the 0.36 AU floor, so a pale day side clips unless the cap stays low.
    // Proxima c sits farther out and needs a higher floor to keep its bands readable.
    if (au > 0.8) power = max(min(power * 2.7, 3.15), 3.05);
    else power = min(power * 2.15, 2.25);
  } else if (self != -2) {
    // Raster sunlight uses decay 0, so outer planets stay readable after distant stars are culled.
    power = max(power, 1.28);
  } else {
    // Ring ice is lit like the raster ring shader, otherwise a wide view turns the bands into dark lines.
    power = max(power, 1.15);
  }
  vec3 tint = star == uSun ? vec3(1.0, 0.96, 0.88) : vec3(1.0, 0.9, 0.78);
  return tint * (ndl * vis * power);
}

vec3 illuminate(vec3 p, vec3 n, int self) {
  vec3 sum = vec3(0.0);
  for (int s = 0; s < 8; s++) {
    if (s >= uStarCount) break;
    sum += lightFromStar(p, n, self, uStars[s]);
  }
  return sum;
}

int dominantStar(vec3 p) {
  int best = uSun;
  float bestD = 1e20;
  for (int s = 0; s < 8; s++) {
    if (s >= uStarCount) break;
    int star = uStars[s];
    if (star < 0) continue;
    float d = length(uSphere[star].xyz - p);
    if (d < bestD) {
      bestD = d;
      best = star;
    }
  }
  return best;
}

vec3 skyColor(vec3 rd) {
  vec3 local = normalize(uSkyMatrix * rd);
  float u = atan(local.z, -local.x) / (2.0 * PI);
  if (u < 0.0) u += 1.0;
  float v = 1.0 - acos(clamp(local.y, -1.0, 1.0)) / PI;
  return texture2D(uSky, vec2(u, v)).rgb;
}

vec3 shade(vec3 ro, vec3 rd, float t, vec3 n, int id, vec3 local) {
  vec3 p = ro + rd * t;
  bool ring = id < 0;
  bool sun = !ring && uEmit[id].x > 0.5;
  if (sun) return sunRadiance(n, rd, local, uSphere[id].w, uEmit[id].y, id);
  vec3 albedo = vec3(0.84, 0.8, 0.7);
  float rough = 0.72;
  if (ring) {
    vec4 ringTex = sampleRing(local.x);
    albedo = pow(max(ringTex.rgb, vec3(0.16)), vec3(2.2));
    rough = 0.7;
  } else {
    vec2 uv = sphereUv(local, uSphere[id].w, uEmit[id].y);
    albedo = pow(texture(uMaps, vec3(uv, float(id))).rgb, vec3(2.2));
    rough = uAlbedo[id].a;
    if (id == uEarth) {
      vec3 cloud = pow(texture(uMaps, vec3(sphereUv(local, uSphere[id].w, -uEmit[id].y * 0.42), float(uCloudLayer))).rgb, vec3(2.2));
      float cover = clamp(max(cloud.r, max(cloud.g, cloud.b)) * 1.35, 0.0, 1.0);
      float ocean = smoothstep(0.04, 0.2, albedo.b - max(albedo.r, albedo.g));
      rough = mix(0.92, 0.2, ocean * (1.0 - cover));
      albedo = mix(albedo, vec3(0.9, 0.92, 0.94), cover);
    }
  }
  vec3 light = illuminate(p, n, ring ? -2 : id);
  if (!ring && id == uSaturn) light *= 1.2;
  vec3 color = albedo * (light + 0.04);
  if (!ring && id == uSaturn) color = color / (vec3(1.0) + color * 0.18);
  if (ring) {
    vec3 Lring = normalize(uSphere[dominantStar(p)].xyz - p);
    float back = max(-dot(n, Lring), 0.0);
    float scatter = pow(max(dot(-rd, Lring), 0.0), 1.35);
    color += albedo * (back * 0.95 + scatter * 0.58);
    color += albedo * 0.08;
  }
  vec3 L = normalize(uSphere[dominantStar(p)].xyz - p);
  float ndl = max(dot(n, L), 0.0);
  if (!ring && rough < 0.55) {
    vec3 H = normalize(L - rd);
    float spec = pow(max(dot(n, H), 0.0), mix(24.0, 180.0, 1.0 - rough));
    color += vec3(1.0, 0.97, 0.9) * spec * max(light.r, 0.0) * (1.0 - rough) * 0.82;
  }
  if (!ring && id == uEarth) {
    vec2 uv = sphereUv(local, uSphere[id].w, uEmit[id].y);
    vec3 lights = texture(uMaps, vec3(uv, float(uNightLayer))).rgb;
    color += lights * lights * smoothstep(0.12, 0.82, 1.0 - ndl) * 1.6;
  }
  if (!ring) {
    float rim = pow(1.0 - max(dot(n, -rd), 0.0), 2.7);
    float airLit = 0.18 + 0.82 * ndl;
    float airGain = farCentauriStar(dominantStar(p)) ? 0.62 : 1.0;
    color += uAir[id].rgb * rim * uAir[id].a * airLit * 1.18 * airGain;
    color += uAir[id].rgb * pow(rim, 2.4) * uAir[id].a * 0.22 * airGain;
  }
  if (!ring && farCentauriStar(dominantStar(p))) {
    color = color / (vec3(1.0) + color * 0.58);
  }
  return color;
}

void main() {
  vec2 uv = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
  vec3 rd = normalize(uForward + uv.x * uRight * uTan.x + uv.y * uUp * uTan.y);
  float t;
  vec3 n;
  int id;
  vec3 local;
  bool hit = closest(uCameraPos, rd, -1, t, n, id, local);
  vec3 color = hit ? shade(uCameraPos, rd, t, n, id, local) : skyColor(rd);
  bool displayReferred = !hit;
  float depthT = hit ? t : 0.0;
  bool solid = hit;

  // Composite the ring over Saturn or the sky. Treating the plane as a solid
  // hit either hid the bands or stamped an opaque slab across the planet.
  float ht;
  vec3 hn;
  if (hitRing(uCameraPos, rd, ht, hn) && (!hit || ht < t - 0.0008)) {
    float radial = length(uCameraPos + rd * ht - uSphere[uSaturn].xyz);
    float cover = clamp(sampleRing(radial).a, 0.0, 1.0);
    if (cover > 0.012) {
      vec3 ringColor = shade(uCameraPos, rd, ht, hn, -2, vec3(radial, 0.0, 0.0));
      if (displayReferred) {
        vec3 ringDisplay = sRGBTransferOETF(vec4(ringColor, 1.0)).rgb;
        color = mix(color, ringDisplay, cover);
      } else {
        color = mix(color, ringColor, cover);
      }
      if (cover > 0.62) {
        depthT = ht;
        solid = true;
      }
    }
  }

  for (int s = 0; s < 8; s++) {
    if (s >= uStarCount) break;
    int star = uStars[s];
    if (star < 0) continue;
    vec3 sc = uSphere[star].xyz;
    float sr = uSphere[star].w;
    float along = dot(sc - uCameraPos, rd);
    float b = length(cross(rd, sc - uCameraPos));
    bool open = along > 0.0 && (!solid || depthT > along - sr);
    bool far = farCentauriStar(star);
    float reach = far ? 2.4 : 1.58;
    if (open && b > sr && b < sr * reach) {
      color += vec3(1.0, 0.55, 0.28) * pow(sr / b, far ? 3.4 : 5.2) * (far ? 0.22 : 0.2);
    }
  }
  for (int i = 0; i < 48; i++) {
    if (i >= uCount || uEmit[i].x < 0.5 || i == uSun) continue;
    vec3 sc = uSphere[i].xyz;
    float sr = uSphere[i].w;
    float along = dot(sc - uCameraPos, rd);
    float b = length(cross(rd, sc - uCameraPos));
    bool open = along > 0.0 && (!solid || depthT > along - sr);
    float reach = i == uSiriusA ? 3.8 : 3.2;
    if (open && b > sr && b < sr * reach) {
      vec3 glow = i == uSiriusB ? vec3(0.78, 0.74, 1.0) : vec3(0.72, 0.82, 1.0);
      color += glow * pow(sr / b, 3.0) * (i == uSiriusB ? 0.22 : 0.18);
    }
  }
  gl_FragColor = vec4(color, 1.0);
  // Planet shading is linear after the atlas decode. The sky texture is already
  // display-referred, and a ring over the sky was mixed in that space.
  if (!displayReferred) gl_FragColor = sRGBTransferOETF(gl_FragColor);
  if (solid) {
    float fragDepth = 1.0 + max(dot(rd, uForward), 0.0) * depthT;
    gl_FragDepth = log2(max(fragDepth, 1.0001)) * uLogFC * 0.5;
  } else {
    gl_FragDepth = 1.0;
  }
}
`;

const _forward = new THREE.Vector3();
const _up = new THREE.Vector3();
const _right = new THREE.Vector3();

function vec4Array() {
  return Array.from({ length: MAX_SPHERES }, () => new THREE.Vector4());
}

// A 2048×1024 array with every traced body plus mipmaps is hundreds of megabytes
// and can corrupt layers on real GPUs. 1024×512 stays within a safe texture budget.
const ATLAS_W = 1024;
const ATLAS_H = 512;

/** Copy ring RGB into transparent texels so mipmaps do not average in black gaps. */
function bleedRingColor(data: Uint8Array, layer: number) {
  const offset = layer * ATLAS_W * ATLAS_H * 4;
  const src = new Uint8Array(ATLAS_W * ATLAS_H * 4);
  src.set(data.subarray(offset, offset + src.length));
  for (let y = 0; y < ATLAS_H; y += 1) {
    for (let x = 0; x < ATLAS_W; x += 1) {
      const i = (y * ATLAS_W + x) * 4;
      if (src[i + 3] >= 12) continue;
      let best = -1;
      let bestD = 1e9;
      for (let oy = -6; oy <= 6; oy += 1) {
        const yy = y + oy;
        if (yy < 0 || yy >= ATLAS_H) continue;
        for (let ox = -6; ox <= 6; ox += 1) {
          const xx = x + ox;
          if (xx < 0 || xx >= ATLAS_W) continue;
          const j = (yy * ATLAS_W + xx) * 4;
          if (src[j + 3] < 12) continue;
          const d = ox * ox + oy * oy;
          if (d < bestD) {
            bestD = d;
            best = j;
          }
        }
      }
      if (best < 0) continue;
      const o = offset + i;
      data[o] = src[best];
      data[o + 1] = src[best + 1];
      data[o + 2] = src[best + 2];
    }
  }
}

function buildAtlas(traced: { id: string; swatch: string }[], textures: PlanetTextures) {
  const depth = traced.length + 3;
  const data = new Uint8Array(ATLAS_W * ATLAS_H * depth * 4);
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS_W;
  canvas.height = ATLAS_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("planet atlas");
  const blit = (source: CanvasImageSource | null, layer: number, fallback: string) => {
    ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);
    if (source) ctx.drawImage(source, 0, 0, ATLAS_W, ATLAS_H);
    else {
      ctx.fillStyle = fallback;
      ctx.fillRect(0, 0, ATLAS_W, ATLAS_H);
    }
    data.set(ctx.getImageData(0, 0, ATLAS_W, ATLAS_H).data, layer * ATLAS_W * ATLAS_H * 4);
  };
  traced.forEach((def, index) => {
    const map = (textures as unknown as Record<string, THREE.Texture | undefined>)[def.id];
    blit((map?.image as CanvasImageSource | undefined) ?? null, index, def.swatch);
  });
  blit((textures.earthNight.image as CanvasImageSource) ?? null, traced.length, "#000000");
  blit((textures.clouds.image as CanvasImageSource) ?? null, traced.length + 1, "#000000");
  blit((textures.rings.image as CanvasImageSource) ?? null, traced.length + 2, "#d8d0c2");
  bleedRingColor(data, traced.length + 2);
  const atlas = new THREE.DataArrayTexture(data, ATLAS_W, ATLAS_H, depth);
  atlas.format = THREE.RGBAFormat;
  atlas.type = THREE.UnsignedByteType;
  atlas.colorSpace = THREE.NoColorSpace;
  atlas.flipY = false;
  atlas.wrapS = THREE.RepeatWrapping;
  atlas.wrapT = THREE.ClampToEdgeWrapping;
  atlas.magFilter = THREE.LinearFilter;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.needsUpdate = true;
  return atlas;
}

export function RealtimeRaytrace() {
  const on = useSolar((s) => s.raytrace);
  return <RaytracePass active={on} />;
}

function RaytracePass({ active }: { active: boolean }) {
  const sky = useLoader(THREE.TextureLoader, SKY_URL);
  const textures = usePlanetTextures();
  const traced = useMemo(() => BODIES.filter((body) => !SKIP.has(body.id)), []);
  const atlas = useMemo(() => buildAtlas(traced, textures), [traced, textures]);
  const skyMatrix = useMemo(() => {
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...SKY_ROTATION));
    matrix.invert();
    return new THREE.Matrix3().setFromMatrix4(matrix);
  }, []);
  const paints = useMemo(
    () =>
      traced.map((def) => {
        const air = AIR[def.id];
        return {
          id: def.id,
          color: new THREE.Color(def.swatch),
          air: new THREE.Color(air?.color ?? "#000000"),
          airStrength: air?.strength ?? 0,
          stretch: def.stretch ?? ([1, 1, 1] as const),
          roughness: def.roughness,
          radius: displayRadius(def.id, def.radius),
          tilt: def.axialTilt,
        };
      }),
    [traced],
  );

  const { gl, camera, scene } = useThree();

  const material = useMemo(() => {
    const shader = new THREE.ShaderMaterial({
      uniforms: {
        uResolution: { value: new THREE.Vector2(1, 1) },
        uCameraPos: { value: new THREE.Vector3() },
        uForward: { value: new THREE.Vector3(0, 0, -1) },
        uRight: { value: new THREE.Vector3(1, 0, 0) },
        uUp: { value: new THREE.Vector3(0, 1, 0) },
        uTan: { value: new THREE.Vector2(0.4, 0.4) },
        uSkyMatrix: { value: skyMatrix },
        uSky: { value: sky },
        uCount: { value: traced.length },
        uSun: { value: Math.max(0, traced.findIndex((body) => body.id === "sun")) },
        uSiriusA: { value: traced.findIndex((body) => body.id === "sirius-a") },
        uSiriusB: { value: traced.findIndex((body) => body.id === "sirius-b") },
        uStarCount: { value: 0 },
        uStars: { value: [0, -1, -1, -1, -1, -1, -1, -1] },
        uSaturn: { value: traced.findIndex((body) => body.id === "saturn") },
        uRing: { value: new THREE.Vector2() },
        uSphere: { value: vec4Array() },
        uShape: { value: vec4Array() },
        uAlbedo: { value: vec4Array() },
        uAir: { value: vec4Array() },
        uEmit: { value: vec4Array() },
        uMaps: { value: atlas },
        uEarth: { value: Math.max(0, traced.findIndex((body) => body.id === "earth")) },
        uNightLayer: { value: traced.length },
        uCloudLayer: { value: traced.length + 1 },
        uRingLayer: { value: traced.length + 2 },
        uLogFC: { value: 2 / Math.log2(SCENE_FAR + 1) },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: true,
      depthWrite: true,
      depthFunc: THREE.AlwaysDepth,
      toneMapped: false,
    });
    shader.uniforms.uSkyMatrix.value = skyMatrix;
    return shader;
  }, [sky, skyMatrix, traced, atlas]);

  const pass = useMemo(() => {
    const scene = new THREE.Scene();
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    cam.position.z = 5;
    return { scene, cam, mesh };
  }, [material]);

  useEffect(() => {
    gl.compile(pass.scene, pass.cam);
    gl.initTexture(atlas);
    if (sky) gl.initTexture(sky);
  }, [gl, pass, atlas, sky]);

  useFrame(() => {
    if (!active) {
      gl.render(scene, camera);
      return;
    }
    camera.updateMatrixWorld();
    const forward = _forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const up = _up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const right = _right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const tanY = Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360);
    const tanX = tanY * (gl.domElement.width / Math.max(1, gl.domElement.height));
    material.uniforms.uForward.value.copy(forward);
    material.uniforms.uUp.value.copy(up);
    material.uniforms.uRight.value.copy(right);
    material.uniforms.uTan.value.set(tanX, tanY);
    const saturn = traced.find((body) => body.id === "saturn");
    material.uniforms.uResolution.value.set(gl.domElement.width, gl.domElement.height);
    material.uniforms.uCameraPos.value.set(0, 0, 0);
    material.uniforms.uRing.value.set(saturn ? saturn.radius * 1.22 : 0, saturn ? saturn.radius * 2.18 : 0);
    const spheres = material.uniforms.uSphere.value as THREE.Vector4[];
    const shapes = material.uniforms.uShape.value as THREE.Vector4[];
    const albedo = material.uniforms.uAlbedo.value as THREE.Vector4[];
    const airs = material.uniforms.uAir.value as THREE.Vector4[];
    const emit = material.uniforms.uEmit.value as THREE.Vector4[];
    for (let i = 0; i < paints.length; i += 1) {
      const def = paints[i];
      const rt = getBody(def.id);
      spheres[i].set(rt.position.x - renderOrigin.x, rt.position.y - renderOrigin.y, rt.position.z - renderOrigin.z, def.radius);
      shapes[i].set(def.stretch[0], def.stretch[1], def.stretch[2], def.tilt);
      albedo[i].set(def.color.r, def.color.g, def.color.b, def.roughness);
      airs[i].set(def.air.r, def.air.g, def.air.b, def.airStrength);
      const kind = BODY_BY_ID[def.id]?.kind;
      emit[i].set(kind === "恒星" || kind === "主序星" || kind === "白矮星" ? 1 : 0, def.id === "charon" ? -rt.angle : rt.spin, 0, 0);
    }
    const stars = traced.flatMap((body, index) => (body.kind === "恒星" || body.kind === "主序星" || body.kind === "白矮星" ? [index] : []));
    material.uniforms.uStarCount.value = Math.min(8, stars.length);
    const starSlots = material.uniforms.uStars.value as number[];
    for (let i = 0; i < 8; i += 1) starSlots[i] = stars[i] ?? -1;
    gl.setRenderTarget(null);
    const mask = camera.layers.mask;
    const clear = gl.autoClear;
    const background = scene.background;
    try {
      gl.autoClear = true;
      gl.render(pass.scene, pass.cam);
      scene.background = null;
      camera.layers.set(STRUCTURE_LAYER);
      gl.autoClear = false;
      gl.state.reset();
      gl.render(scene, camera);
    } finally {
      scene.background = background;
      camera.layers.mask = mask;
      gl.autoClear = clear;
    }
  }, 100);

  useEffect(
    () => () => {
      atlas.dispose();
      material.dispose();
      pass.mesh.geometry.dispose();
    },
    [atlas, material, pass],
  );

  return null;
}
